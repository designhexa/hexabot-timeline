"""Karakter chibi HEXA: kepala dari "Robot Hexa.obj", badan/tangan/kaki dibuat ulang
dari bentuk bulat sederhana; cat tekstur, rig, ekspor GLB + chibi-model.js.

Jalankan:
  blender -b --factory-startup -P rig_chibi.py
"""
import base64, math, os
import bpy, bmesh
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

OUT = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(OUT, 'Robot Hexa.obj')
TEX = 2048
SCALE = 5.55          # tinggi akhir ~5.6 unit, telapak di z = -0.1 (sama seperti robot lama)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.wm.obj_import(filepath=SRC)
high = [o for o in bpy.context.scene.objects if o.type == 'MESH'][0]
high.data.transform(high.matrix_world)
high.matrix_world.identity()

# ---------- pisahkan kepala / headphone / lengan bawah lewat lipatan tajam ----------
bm = bmesh.new()
bm.from_mesh(high.data)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-5)
bm.normal_update()
bm.faces.ensure_lookup_table()
seg = [-1] * len(bm.faces)
islands, seen = [], bytearray(len(bm.faces))
limit = math.radians(20)
for f in bm.faces:
    if seen[f.index]:
        continue
    seen[f.index] = 1
    stack, group = [f], []
    while stack:
        a = stack.pop()
        group.append(a)
        for e in a.edges:
            if len(e.link_faces) == 2 and e.calc_face_angle(0) > limit:
                continue
            for b in e.link_faces:
                if not seen[b.index]:
                    seen[b.index] = 1
                    stack.append(b)
    islands.append(group)

LOWER, HEAD, EAR, FORE = 0, 1, 2, 3
front = []
for g in islands:
    if len(g) < 20000:
        continue
    c = [f.calc_center_median() for f in g]
    xmin, xmax = min(p.x for p in c), max(p.x for p in c)
    zmin, zmax = min(p.z for p in c), max(p.z for p in c)
    if xmin > 0.2 or xmax < -0.2:
        kind = EAR
    elif (xmin > 0.12 or xmax < -0.12) and zmax < 0.4:
        kind = FORE
    elif zmin > 0.45:
        kind = HEAD
    else:
        kind = LOWER
    for f in g:
        seg[f.index] = kind
        front.append(f)
i = 0
while i < len(front):               # sebarkan label ke detail-detail kecil
    f = front[i]
    i += 1
    for e in f.edges:
        for b in e.link_faces:
            if seg[b.index] < 0:
                seg[b.index] = seg[f.index]
                front.append(b)
bm.to_mesh(high.data)
tree = BVHTree.FromBMesh(bm)
bm.free()

# ---------- versi ringan + UV ----------
low = high.copy()
low.data = high.data.copy()
bpy.context.scene.collection.objects.link(low)
bpy.data.objects.remove(high)
bpy.context.view_layer.objects.active = low
low.select_set(True)
dec = low.modifiers.new('dec', 'DECIMATE')
dec.ratio = 0.09
bpy.ops.object.modifier_apply(modifier=dec.name)
me = low.data
head_seg = [seg[tree.find_nearest(p.center)[2]] for p in me.polygons]

# hanya kepala + headphone yang dipakai dari OBJ
bm = bmesh.new()
bm.from_mesh(me)
bm.faces.ensure_lookup_table()
tag = bm.faces.layers.int.new('seg')
for f in bm.faces:
    f[tag] = head_seg[f.index]
bmesh.ops.delete(bm, geom=[f for f in bm.faces if f[tag] not in (HEAD, EAR)], context='FACES')

# ---------- badan, tangan, kaki: bentuk bulat sederhana, saling terpisah ----------
BODY, COLLAR, ARML, ARMR, HANDL, HANDR, LEGL, LEGR, SHOEL, SHOER = range(10, 20)
SHOULDER, WRIST = np.array((0.128, 0.008, 0.405)), np.array((0.268, 0.004, 0.305))

def add_grid(rings, kind):
    """rings: daftar cincin titik; ujung pertama dan terakhir ditutup."""
    vs = [[bm.verts.new(Vector(p)) for p in ring] for ring in rings]
    n = len(vs[0])
    made = []
    for a, b in zip(vs, vs[1:]):
        for k in range(n):
            made.append(bm.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k])))
    made.append(bm.faces.new(list(reversed(vs[0]))))
    made.append(bm.faces.new(vs[-1]))
    for f in made:
        f[tag] = kind
    bmesh.ops.recalc_face_normals(bm, faces=made)

def smooth_profile(keys, steps):
    keys = np.array(keys, float)
    pts = np.concatenate([keys[:1], keys, keys[-1:]])
    out = []
    for i in range(1, len(pts) - 2):
        p0, p1, p2, p3 = pts[i - 1:i + 3]
        for t in np.linspace(0, 1, steps, endpoint=False):
            out.append(0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t
                              + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3))
    out.append(keys[-1])
    return out

def lathe(keys, cx, cy, kind, seg_n=72, steps=6):
    a = np.linspace(0, math.tau, seg_n, endpoint=False)
    add_grid([[(cx + rx * math.cos(t), cy + ry * math.sin(t), z) for t in a]
              for z, rx, ry in smooth_profile(keys, steps)], kind)

def ellipsoid(c, r, kind, floor=None, seg_n=48, rings=24):
    out = []
    for i in range(1, rings):
        v = -math.pi / 2 + math.pi * i / rings
        ring = []
        for k in range(seg_n):
            u = math.tau * k / seg_n
            z = c[2] + r[2] * math.sin(v)
            ring.append((c[0] + r[0] * math.cos(v) * math.cos(u), c[1] + r[1] * math.cos(v) * math.sin(u),
                         z if floor is None else max(z, floor)))
        out.append(ring)
    add_grid(out, kind)

def capsule(a, b, ra, rb, kind, seg_n=40, steps=24):
    d = b - a
    L = np.linalg.norm(d)
    d /= L
    u = np.cross(d, (0, 1, 0))
    u /= np.linalg.norm(u)
    w = np.cross(d, u)
    prof = [(-ra * math.cos(t), ra * math.sin(t)) for t in np.linspace(0.12, math.pi / 2, 8)[:-1]]
    prof += [(L * t, ra + (rb - ra) * t) for t in np.linspace(0, 1, steps)]
    prof += [(L + rb * math.cos(t), rb * math.sin(t)) for t in np.linspace(math.pi / 2, 0.12, 8)[1:]]
    ang = np.linspace(0, math.tau, seg_n, endpoint=False)
    add_grid([[a + d * h + r * (math.cos(t) * u + math.sin(t) * w) for t in ang] for h, r in prof], kind)

lathe([(0.150, 0.030, 0.030), (0.158, 0.095, 0.078), (0.180, 0.140, 0.106), (0.215, 0.164, 0.122),
       (0.262, 0.166, 0.124), (0.320, 0.152, 0.117), (0.385, 0.142, 0.110), (0.432, 0.126, 0.098),
       (0.462, 0.095, 0.078), (0.482, 0.060, 0.052)], 0, 0.008, BODY, 96)
lathe([(0.447, 0.080, 0.068), (0.452, 0.108, 0.090), (0.468, 0.112, 0.094), (0.486, 0.100, 0.084),
       (0.500, 0.070, 0.060)], 0, 0.008, COLLAR)
for k, arm_id, hand_id, leg_id, shoe_id in ((1, ARML, HANDL, LEGL, SHOEL), (-1, ARMR, HANDR, LEGR, SHOER)):
    m = np.array((k, 1, 1))
    a, b = SHOULDER * m, WRIST * m
    d = (b - a) / np.linalg.norm(b - a)
    capsule(a, b, 0.054, 0.047, arm_id)
    ellipsoid(b + d * 0.040, (0.060, 0.056, 0.060), hand_id)
    ellipsoid(b + d * 0.026 + np.array((-0.026 * k, -0.018, 0.030)), (0.024, 0.024, 0.027), hand_id)
    lathe([(0.062, 0.058, 0.060), (0.085, 0.062, 0.066), (0.130, 0.068, 0.074), (0.185, 0.074, 0.082),
           (0.222, 0.060, 0.068)], 0.087 * k, 0.008, leg_id, 56)
    ellipsoid((0.099 * k, -0.014, 0.040), (0.078, 0.100, 0.052), shoe_id, floor=0.0)

bmesh.ops.triangulate(bm, faces=bm.faces)
bm.to_mesh(me)
bm.free()
for a in list(me.uv_layers):
    me.uv_layers.remove(a)
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.0015)
bpy.ops.object.mode_set(mode='OBJECT')

nf, nv = len(me.polygons), len(me.vertices)
co = np.array([v.co for v in me.vertices], np.float64)
tris = np.array([p.vertices for p in me.polygons], np.int64)
uvs = np.array([d.uv for d in me.uv_layers.active.data], np.float64).reshape(nf, 3, 2)
fseg = np.array([d.value for d in me.attributes['seg'].data], np.int64)

# =========================================================
# FUNGSI CAT: posisi 3D -> warna (palet dari panduan karakter)
# Koordinat detail diukur dari render depan 1400x1800.
# =========================================================
def rgb(h):
    return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], np.float32) / 255

RED, BLACK, WHITE, GREY, BLUE = rgb('e5231f'), rgb('0d0d0f'), rgb('f7f7f7'), rgb('6b7280'), rgb('00a8ff')
PPU, CX, CZ = 1646.6, -0.0004, 0.50609

def face_pt(x, y):
    return (x / 2 + 300, y / 2 + 150)

def body_pt(x, y):
    return (x / 2 + 300, y / 2 + 750)

def inside(px, py, poly):
    res = np.zeros(px.shape, bool)
    n = len(poly)
    for i in range(n):
        x1, y1 = poly[i]
        x2, y2 = poly[(i + 1) % n]
        if y1 == y2:
            continue
        hit = ((y1 > py) != (y2 > py)) & (px < (x2 - x1) * (py - y1) / (y2 - y1) + x1)
        res ^= hit
    return res

P = lambda f, pts: [f(*p) for p in pts]
VISOR = P(face_pt, [(200,545),(260,510),(350,485),(450,478),(540,488),(600,520),(650,570),(680,578),(920,578),(955,570),(1010,525),
    (1060,490),(1150,478),(1260,485),(1350,505),(1430,545),(1470,590),(1495,660),(1505,760),(1500,900),(1490,1000),(1470,1060),
    (1420,1090),(1300,1110),(1150,1120),(1075,1115),(1040,1095),(990,1045),(965,1028),(635,1028),(605,1045),(555,1095),(520,1118),
    (430,1120),(300,1105),(180,1085),(130,1055),(105,1000),(92,880),(98,760),(115,660),(150,580)])
HEXTOP = P(face_pt, [(800,180),(941,254),(941,405),(800,481),(657,405),(657,254)])
WINDOWS = [P(face_pt, w) for w in ([(800,232),(881,271),(800,313),(717,271)], [(702,316),(777,351),(777,406),(702,371)],
                                   [(897,316),(897,371),(821,406),(821,351)])]
def hexagon(cz, r):
    return [(r * math.cos(math.radians(90 + 60 * i)), cz + r * math.sin(math.radians(90 + 60 * i))) for i in range(6)]

def box(cz, hw, hh, ang=0.0):
    c, s = math.cos(ang), math.sin(ang)
    return [(c * x - s * z, cz + s * x + c * z) for x, z in ((-hw, -hh), (hw, -hh), (hw, hh), (-hw, hh))]

# logo dada dan gesper, dalam koordinat (x, z) tampak depan
CHEST, CHEST_IN = hexagon(0.372, 0.074), hexagon(0.372, 0.054)
BARS = [box(0.372 + d, 0.030, 0.0065) for d in (0.024, 0.0, -0.024)]
CROSS = [box(0.245, 0.047, 0.0135, a) for a in (math.radians(40), math.radians(-40))]
EAR_C = (0.018, 0.672)

def to_px(p):
    return 700 + (p[:, 0] - CX) * PPU, 900 - (p[:, 2] - CZ) * PPU

def paint(p, s):
    n = len(p)
    col = np.tile(RED, (n, 1))
    glow = np.zeros((n, 3), np.float32)
    x, y, z = p[:, 0], p[:, 1], p[:, 2]
    px, py = to_px(p)
    put = lambda m, c: col.__setitem__(m, c)

    # wajah
    face = (s == HEAD) & (y < -0.08)
    put(face & inside(px, py, VISOR), BLACK)
    logo = face & inside(px, py, HEXTOP) & (z > 0.8)
    for w in WINDOWS:
        logo &= ~inside(px, py, w)
    put(logo, BLACK)
    # headphone: cincin abu-abu, tengah merah; antena tetap merah
    side = ((s == EAR) | (s == HEAD)) & (np.abs(x) > 0.232)
    r = np.hypot(y - EAR_C[0], z - EAR_C[1])
    ay, az = 0.11 - EAR_C[0], 0.98 - EAR_C[1]
    t = np.clip(((y - EAR_C[0]) * ay + (z - EAR_C[1]) * az) / (ay * ay + az * az), 0, 1)
    antenna = (np.hypot(y - EAR_C[0] - t * ay, z - EAR_C[1] - t * az) < 0.028) & (z > 0.69) & (np.abs(x) > 0.265)
    put(side & (r > 0.047) & (r < 0.092) & ~antenna, GREY)

    put(s == COLLAR, BLACK)
    body = s == BODY
    put(body & (z > 0.238) & (z < 0.282), BLACK)                       # sabuk
    chest = body & (y < 0)
    put(chest & inside(x, z, CHEST), BLACK)
    put(chest & inside(x, z, CHEST_IN), RED)
    for b in BARS + CROSS:
        put(chest & inside(x, z, b), WHITE)
    d = WRIST - SHOULDER                                               # strip putih di lengan
    for kind, k in ((ARML, 1), (ARMR, -1)):
        t = ((p - SHOULDER * (k, 1, 1)) @ (d * (k, 1, 1))) / (d @ d)
        put((s == kind) & (t > 0.66) & (t < 0.86), WHITE)
    put(np.isin(s, (HANDL, HANDR, SHOEL, SHOER)), BLACK)
    return col, glow

# ---------- raster tekstur ----------
base = np.zeros((TEX, TEX, 3), np.float32)
emis = np.zeros((TEX, TEX, 3), np.float32)
done = np.zeros((TEX, TEX), bool)
pix_p, pix_s, pix_x, pix_y = [], [], [], []
for i in range(nf):
    t = uvs[i] * TEX - 0.5
    x0, y0 = np.floor(t.min(0) - 1).astype(int)
    x1, y1 = np.ceil(t.max(0) + 1).astype(int)
    gx, gy = np.meshgrid(np.arange(max(x0, 0), min(x1, TEX - 1) + 1), np.arange(max(y0, 0), min(y1, TEX - 1) + 1))
    gx, gy = gx.ravel(), gy.ravel()
    a, b, c = t
    den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
    if abs(den) < 1e-12:
        continue
    w0 = ((b[1] - c[1]) * (gx - c[0]) + (c[0] - b[0]) * (gy - c[1])) / den
    w1 = ((c[1] - a[1]) * (gx - c[0]) + (a[0] - c[0]) * (gy - c[1])) / den
    w = np.stack([w0, w1, 1 - w0 - w1], 1)
    m = (w > -0.04).all(1)
    if not m.any():
        continue
    pix_p.append(w[m] @ co[tris[i]])
    pix_s.append(np.full(m.sum(), fseg[i]))
    pix_x.append(gx[m])
    pix_y.append(gy[m])
pp, ps = np.concatenate(pix_p), np.concatenate(pix_s)
ix, iy = np.concatenate(pix_x), np.concatenate(pix_y)
c, g = paint(pp, ps)
base[iy, ix], emis[iy, ix], done[iy, ix] = c, g, True
for _ in range(6):                  # lebarkan tepi pulau UV
    for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
        m = ~done & np.roll(done, (dy, dx), (0, 1))
        base[m] = np.roll(base, (dy, dx), (0, 1))[m]
        emis[m] = np.roll(emis, (dy, dx), (0, 1))[m]
        done |= m

def image(name, arr):
    img = bpy.data.images.new(name, TEX, TEX, alpha=True)
    rgba = np.ones((TEX, TEX, 4), np.float32)
    rgba[..., :3] = arr
    img.pixels.foreach_set(rgba.ravel())
    img.filepath_raw = os.path.join(bpy.app.tempdir, name + '.png')
    img.file_format = 'PNG'
    img.save()
    return img

mat = bpy.data.materials.new('ChibiSkin')
mat.use_nodes = True
nt = mat.node_tree
bsdf = nt.nodes.get('Principled BSDF')
for name, arr, socket in (('chibi_color', base, 'Base Color'), ('chibi_glow', emis, 'Emission Color')):
    node = nt.nodes.new('ShaderNodeTexImage')
    node.image = image(name, arr)
    nt.links.new(node.outputs['Color'], bsdf.inputs[socket])
bsdf.inputs['Emission Strength'].default_value = 1.0
bsdf.inputs['Roughness'].default_value = 0.42
bsdf.inputs['Coat Weight'].default_value = 0.5
bsdf.inputs['Coat Roughness'].default_value = 0.15
me.materials.clear()
me.materials.append(mat)
for poly in me.polygons:
    poly.use_smooth = True
    poly.material_index = 0

# =========================================================
# RIG
# =========================================================
NAMES = ['hips', 'torso', 'head', 'eyes', 'armL', 'forearmL', 'handL', 'armR', 'forearmR', 'handR',
         'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR']
ID = {n: i for i, n in enumerate(NAMES)}
PARENT = {'torso': 'hips', 'head': 'torso', 'eyes': 'head'}
EYE_Z = CZ - (face_pt(0, 793)[1] - 900) / PPU
PIVOT = {'hips': (0, 0.01, 0.22), 'torso': (0, 0.01, 0.245), 'head': (0, 0.01, 0.495), 'eyes': (0, -0.19, EYE_Z)}
for s, k in (('L', 1), ('R', -1)):
    m = np.array((k, 1, 1))
    PIVOT.update({'arm' + s: tuple(SHOULDER * m), 'forearm' + s: tuple((SHOULDER + WRIST) / 2 * m), 'hand' + s: tuple(WRIST * m),
                  'thigh' + s: (0.087 * k, 0.008, 0.2), 'shin' + s: (0.09 * k, 0.008, 0.132), 'foot' + s: (0.095 * k, 0.008, 0.065)})
    PARENT.update({'arm' + s: 'torso', 'forearm' + s: 'arm' + s, 'hand' + s: 'forearm' + s,
                   'thigh' + s: 'hips', 'shin' + s: 'thigh' + s, 'foot' + s: 'shin' + s})

# bobot dihitung langsung per bagian
vseg = np.zeros(nv, np.int64)
vseg[tris.ravel()] = np.repeat(fseg, 3)
x, y, z = co[:, 0], co[:, 1], co[:, 2]
W = np.zeros((nv, len(NAMES)), np.float32)

def give(mask, name, w=1.0):
    W[mask, ID[name]] = w[mask] if isinstance(w, np.ndarray) else w

ramp = lambda v, a, b: np.clip((v - a) / (b - a), 0, 1)
give((vseg == HEAD) | (vseg == EAR), 'head')
give(vseg == COLLAR, 'torso')
up = ramp(z, 0.215, 0.285)
give(vseg == BODY, 'torso', up)
give(vseg == BODY, 'hips', 1 - up)
d = WRIST - SHOULDER
for S, k, arm_id, hand_id, leg_id, shoe_id in (('L', 1, ARML, HANDL, LEGL, SHOEL), ('R', -1, ARMR, HANDR, LEGR, SHOER)):
    t = ((co - SHOULDER * (k, 1, 1)) @ (d * (k, 1, 1))) / (d @ d)
    low_arm = ramp(t, 0.35, 0.65)
    give(vseg == arm_id, 'arm' + S, 1 - low_arm)
    give(vseg == arm_id, 'forearm' + S, low_arm)
    give(vseg == hand_id, 'hand' + S)
    thigh = ramp(z, 0.11, 0.155)
    foot = 1 - ramp(z, 0.062, 0.09)
    give(vseg == leg_id, 'thigh' + S, thigh)
    give(vseg == leg_id, 'foot' + S, foot)
    give(vseg == leg_id, 'shin' + S, np.clip(1 - thigh - foot, 0, 1))
    give(vseg == shoe_id, 'foot' + S)
W /= W.sum(1, keepdims=True)

# putar lengan menjadi pose T, sama seperti rig robot lama
def rot_y(pts, pivot, ang):
    c, s = np.cos(ang), np.sin(ang)
    d = pts - pivot
    out = d.copy()
    out[:, 0] = c * d[:, 0] + s * d[:, 2]
    out[:, 2] = -s * d[:, 0] + c * d[:, 2]
    return out + pivot

new_co = co.copy()
for s, k in (('L', 1), ('R', -1)):
    ids = [ID['arm' + s], ID['forearm' + s], ID['hand' + s]]
    w = W[:, ids].sum(1)
    sh = np.array(PIVOT['arm' + s])
    hand = np.array(PIVOT['hand' + s])
    ang = math.atan2(abs(hand[0] - sh[0]), sh[2] - hand[2])
    turn = -k * (math.pi / 2 - ang)
    new_co = np.where((w > 1e-4)[:, None], new_co + w[:, None] * (rot_y(new_co, sh, turn) - new_co), new_co)
    for n in ('forearm', 'hand'):
        PIVOT[n + s] = tuple(rot_y(np.array([PIVOT[n + s]], float), sh, turn)[0])

def world(p):
    return Vector((p[0] * SCALE, p[1] * SCALE, p[2] * SCALE - 0.1))

skin = BVHTree.FromPolygons([Vector(p) for p in co], tris.tolist())
for i, v in enumerate(me.vertices):
    v.co = world(new_co[i])
me.update()

arm_data = bpy.data.armatures.new('ChibiArmature')
rig = bpy.data.objects.new('ChibiRig', arm_data)
bpy.context.scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode='EDIT')
bones = {}
for n in NAMES:
    b = arm_data.edit_bones.new(n)
    b.head = world(PIVOT[n])
    b.tail = b.head + Vector((0, 0, 0.25))      # semua tegak: sumbu lokal = sumbu dunia
    b.roll = 0
    bones[n] = b
for n, p in PARENT.items():
    bones[n].parent = bones[p]
bpy.ops.object.mode_set(mode='OBJECT')

low.name = me.name = 'ChibiBody'

# ---------- mata: mesh terpisah agar kedipannya halus ----------
def flat_mat(name, color, glow):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    lin = [((v + 0.055) / 1.055) ** 2.4 if v > 0.04045 else v / 12.92 for v in color]
    b.inputs['Base Color'].default_value = (*lin, 1)
    b.inputs['Emission Color'].default_value = (*lin, 1)
    b.inputs['Emission Strength'].default_value = glow
    b.inputs['Roughness'].default_value = 0.25
    return m

eye_mats = [flat_mat('ChibiEye', BLUE.tolist(), 0.8), flat_mat('ChibiGlint', WHITE.tolist(), 0.9)]
verts, faces, fmat = [], [], []

def disc(px, py, rx, ry, lift, mi, rings=10, seg=40):
    start = len(verts)
    for r in range(rings + 1):
        for k in range(1 if r == 0 else seg):
            a = k / seg * math.tau
            x = (px + math.cos(a) * rx * r / rings - 700) / PPU + CX
            z = CZ - (py + math.sin(a) * ry * r / rings - 900) / PPU
            hit = skin.ray_cast(Vector((x, -1, z)), Vector((0, 1, 0)))[0]
            verts.append(world((x, hit.y - lift, z)))
    at = lambda r, k: start + 1 + (r - 1) * seg + k % seg
    for k in range(seg):
        faces.append((start, at(1, k), at(1, k + 1)))
        fmat.append(mi)
    for r in range(1, rings):
        for k in range(seg):
            faces.append((at(r, k), at(r + 1, k), at(r + 1, k + 1), at(r, k + 1)))
            fmat.append(mi)

for ex in (465, 1133):
    cx, cy = face_pt(ex, 793)
    disc(cx, cy, 65, 89.5, 0.0035, 0)
    disc(cx - 17, cy - 40, 17, 21, 0.006, 1, 4, 20)
eye_me = bpy.data.meshes.new('ChibiEyes')
eye_me.from_pydata(verts, [], faces)
for m in eye_mats:
    eye_me.materials.append(m)
for poly, mi in zip(eye_me.polygons, fmat):
    poly.material_index = mi
    poly.use_smooth = True
# pastikan normal menghadap depan (-Y)
if sum(p.normal.y for p in eye_me.polygons) > 0:
    eye_me.flip_normals()
eyes = bpy.data.objects.new('ChibiEyes', eye_me)
bpy.context.scene.collection.objects.link(eyes)
eyes.vertex_groups.new(name='eyes').add(range(len(verts)), 1.0, 'REPLACE')
eyes.parent = rig
eyes.modifiers.new('rig', 'ARMATURE').object = rig
groups = [low.vertex_groups.new(name=n) for n in NAMES]
for i in range(nv):
    for j in np.nonzero(W[i])[0]:
        groups[j].add([i], float(W[i, j]), 'REPLACE')
low.parent = rig
low.modifiers.new('rig', 'ARMATURE').object = rig

glb = os.path.join(OUT, 'hexabot-chibi.glb')
bpy.ops.export_scene.gltf(filepath=glb, export_format='GLB', export_animations=False, export_skins=True,
                          export_image_format='JPEG', export_jpeg_quality=90, export_yup=True)
with open(glb, 'rb') as f:
    data = base64.b64encode(f.read()).decode()
with open(os.path.join(OUT, 'chibi-model.js'), 'w') as f:
    f.write('window.HEXA_CHIBI="%s";\n' % data)

# data untuk app.js
eye_x = (face_pt(1133, 0)[0] - face_pt(465, 0)[0]) / 2 / PPU * SCALE
print('OK faces', nf, 'verts', nv, 'bytes', os.path.getsize(glb), 'eyeDX', round(eye_x, 2))
