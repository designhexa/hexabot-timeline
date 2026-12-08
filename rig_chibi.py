"""Karakter chibi HEXA dari "Robot Hexa.obj": cat tekstur, rig, ekspor GLB + chibi-model.js.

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
bm = bmesh.new()
bm.from_mesh(low.data)
bmesh.ops.triangulate(bm, faces=bm.faces)
bm.to_mesh(low.data)
bm.free()
me = low.data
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
fseg = np.array([seg[tree.find_nearest(p.center)[2]] for p in me.polygons], np.int64)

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
CHEST = P(body_pt, [(800,516),(952,596),(952,784),(800,867),(648,784),(648,596)])
CHEST_IN = P(body_pt, [(800,573),(897,624),(897,750),(800,805),(703,750),(703,624)])
BARS = [P(body_pt, [(716,a),(884,a),(884,a+30),(716,a+30)]) for a in (628, 674, 720)]
CROSS = P(body_pt, [(722,916),(800,974),(877,916),(912,953),(843,1025),(914,1105),(878,1142),(800,1079),(722,1142),(684,1105),(757,1025),(686,953)])
ARM_EDGE_Y = [body_pt(0, y)[1] for y in (330, 450, 600, 700, 800, 950, 1150, 1400)]
ARM_EDGE_X = [body_pt(x, 0)[0] for x in (362, 345, 318, 315, 295, 285, 265, 260)]
EAR_C = (0.018, 0.672)

def to_px(p):
    return 700 + (p[:, 0] - CX) * PPU, 900 - (p[:, 2] - CZ) * PPU

def is_arm(p, s):
    """True untuk bagian lengan (termasuk bahu) pada segmen bawah."""
    px, py = to_px(p)
    mirrored = 700 - np.abs(px - 700)
    edge = np.interp(py, ARM_EDGE_Y, ARM_EDGE_X)
    upper = (s == LOWER) & (mirrored < edge) & (p[:, 2] > 0.2) & (p[:, 2] < 0.5) & (np.abs(p[:, 1]) < 0.085)
    return upper | (s == FORE)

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

    arm = is_arm(p, s)
    body = (s == LOWER) & ~arm
    # leher
    put(body & (z > 0.478) & (np.hypot(x, y - 0.01) < 0.105), BLACK)
    # sabuk
    zb = lambda yy: CZ - (body_pt(0, yy)[1] - 900) / PPU
    put(body & (z < zb(948)) & (z > zb(1100)), BLACK)
    # logo dada
    chest = body & (y < -0.07)
    put(chest & inside(px, py, CHEST), BLACK)
    put(chest & inside(px, py, CHEST_IN), RED)
    for b in BARS:
        put(chest & inside(px, py, b), WHITE)
    put(chest & inside(px, py, CROSS), WHITE)
    # lengan: strip putih dan sarung tangan
    put(arm & (py > 1188) & (py < 1218), WHITE)
    put(arm & (py > 1315), BLACK)
    # sepatu
    put((s == LOWER) & ~arm & (z < 0.074), BLACK)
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
    PIVOT.update({'arm' + s: (0.155 * k, 0.005, 0.425), 'forearm' + s: (0.2 * k, 0.005, 0.335), 'hand' + s: (0.222 * k, 0.005, 0.255),
                  'thigh' + s: (0.085 * k, 0.005, 0.205), 'shin' + s: (0.092 * k, 0.005, 0.135), 'foot' + s: (0.095 * k, 0.005, 0.058)})
    PARENT.update({'arm' + s: 'torso', 'forearm' + s: 'arm' + s, 'hand' + s: 'forearm' + s,
                   'thigh' + s: 'hips', 'shin' + s: 'thigh' + s, 'foot' + s: 'shin' + s})

# segmen per vertex (kepala menang supaya tetap kaku)
vseg = np.zeros(nv, np.int64)
for kind in (LOWER, FORE, HEAD, EAR):
    vseg[tris[fseg == kind].ravel()] = kind

x, y, z = co[:, 0], co[:, 1], co[:, 2]
left = x > 0
side = lambda n: np.where(left, ID[n + 'L'], ID[n + 'R'])
joint = np.full(nv, ID['torso'])
joint[z < 0.245] = ID['hips']
arm = is_arm(co, vseg)
joint = np.where(arm, side('arm'), joint)
joint = np.where(arm & (z < 0.335), side('forearm'), joint)
joint = np.where(arm & (z < 0.245), side('hand'), joint)
leg = ~arm & (vseg == LOWER) & (z < 0.17)
joint = np.where(leg, side('thigh'), joint)
joint = np.where(leg & (z < 0.14), side('shin'), joint)
joint = np.where(leg & (z < 0.058), side('foot'), joint)
rigid = (vseg == HEAD) | (vseg == EAR)
joint[rigid] = ID['head']
# haluskan bobot di sambungan agar tidak robek saat bergerak
W = np.zeros((nv, len(NAMES)), np.float32)
W[np.arange(nv), joint] = 1
edges = np.array([e.vertices for e in me.edges], np.int64)
deg = np.bincount(edges.ravel(), minlength=nv).astype(np.float32)[:, None]
locked = rigid
for _ in range(5):
    acc = np.zeros_like(W)
    np.add.at(acc, edges[:, 0], W[edges[:, 1]])
    np.add.at(acc, edges[:, 1], W[edges[:, 0]])
    new = 0.5 * W + 0.5 * acc / np.maximum(deg, 1)
    new[locked] = W[locked]
    W = new
top4 = np.argsort(W, 1)[:, :-4]
np.put_along_axis(W, top4, 0, 1)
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
