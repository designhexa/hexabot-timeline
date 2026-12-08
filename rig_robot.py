"""Rig robot HEXA dari FBX lalu ekspor GLB + hexabot-model.js.

Jalankan:
  blender -b --factory-startup -P rig_robot.py -- "path/ke/robohexa new.fbx"
"""
import base64, os, sys
import bpy, bmesh
from mathutils import Matrix, Vector

SRC = sys.argv[-1]
OUT = os.path.dirname(os.path.abspath(__file__))

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=SRC)
bpy.context.view_layer.update()

meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']

# Logo dahi (path23) beranimasi di FBX; kembalikan ke posisi diamnya di helm.
LOGO = Matrix(((-188.442265, 0.322914, -1.066335, -0.031801),
               (0.898228, 182.803265, -20.285365, 535.858887),
               (2.256543, -45.799474, -80.974189, 79.031960),
               (0, 0, 0, 1)))
TO_BLENDER = Matrix(((0.01, 0, 0, 0), (0, 0, -0.01, 0), (0, 0.01, 0, 0), (0, 0, 0, 1)))

# satukan semua transform ke dalam geometri
world = {o: (TO_BLENDER @ LOGO if o.name == 'path23' else o.matrix_world.copy()) for o in meshes}
for o in meshes:
    o.animation_data_clear()
    o.data = o.data.copy()
    o.data.transform(world[o])
    if world[o].determinant() < 0:
        o.data.flip_normals()
    o.parent = None
    o.matrix_world = Matrix.Identity(4)
for o in list(bpy.context.scene.objects):
    if o.type != 'MESH':
        bpy.data.objects.remove(o)

# ---------- material glossy seperti render ----------
def lin(h):
    def c(v):
        v /= 255
        return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4
    return (c(int(h[0:2], 16)), c(int(h[2:4], 16)), c(int(h[4:6], 16)), 1)

def mat(name, color, rough, metal=0.0, coat=1.0, glow=None, strength=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = lin(color)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    b.inputs['Coat Weight'].default_value = coat
    b.inputs['Coat Roughness'].default_value = 0.08
    if glow:
        b.inputs['Emission Color'].default_value = lin(glow)
        b.inputs['Emission Strength'].default_value = strength
    return m

RED = mat('HexaRed', 'd80b10', 0.28, 0.15)
DARK = mat('HexaDark', '17161a', 0.34, 0.2, 0.7)
BLACK = mat('HexaBlack', '0a0a0d', 0.3, 0.1, 0.8)
VISOR = mat('HexaVisor', '040406', 0.12, 0.0, 1.0)
WHITE = mat('HexaWhite', 'eef0f4', 0.3, 0.1)
EYE = mat('HexaEye', '2438e0', 0.3, 0.0, 0.3, '3d5cff', 2.2)
LENS = mat('HexaLens', 'cfd0e8', 0.1, 0.6)
SWAP = {'Material.002': RED, 'Material.001': RED, 'Material.003': BLACK, 'Material.005': BLACK,
        'Material.004': WHITE, 'Material.007': VISOR, 'Material.008': EYE, 'Material.009': LENS,
        'светлее': DARK, 'светлее.001': DARK}
for o in meshes:
    for i, m in enumerate(o.data.materials):
        if m:
            o.data.materials[i] = SWAP.get(m.name, DARK)

# ---------- pecah per bagian lepas dan kelompokkan per sendi ----------
bpy.ops.object.select_all(action='DESELECT')
for o in meshes:
    o['src'] = o.name
    o.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.mesh.separate(type='LOOSE')
bpy.ops.object.mode_set(mode='OBJECT')

def joint_of(o):
    src = o['src']
    co = [v.co for v in o.data.vertices]
    c = Vector([(min(p[i] for p in co) + max(p[i] for p in co)) / 2 for i in range(3)])
    side = 'L' if c.x > 0 else 'R'   # kiri robot = +X (menghadap -Y)
    ax = abs(c.x)
    if src == 'nguoi.001':
        return 'eyes'
    if src == 'Cylinder.067':
        return 'torso'
    if src == 'path23' or c.z > 3.75:
        return 'head'
    if 3.0 < c.z < 3.9 and ax > 0.62:
        if ax < 1.30:
            return 'arm' + side
        if src == 'Cylinder.075' or ax < 2.2:
            return 'forearm' + side
        return 'hand' + side
    if c.z < 2.2 and ax > 0.12:
        if c.z < 0.35:
            return 'foot' + side
        if c.z < 1.24:
            return 'shin' + side
        return 'thigh' + side
    if c.z < 2.3 and src != 'Cylinder.068':
        return 'hips'
    return 'torso'

groups = {}
for o in [o for o in bpy.context.scene.objects if o.type == 'MESH']:
    groups.setdefault(joint_of(o), []).append(o)

PIVOT = {'hips': (0, .08, 2.2), 'torso': (0, .1, 2.45), 'head': (0, .1, 3.62), 'eyes': (0, -.72, 4.965)}
PARENT = {'torso': 'hips', 'head': 'torso', 'eyes': 'head'}
for s, k in (('L', 1), ('R', -1)):
    PIVOT.update({'arm' + s: (.55 * k, 0, 3.43), 'forearm' + s: (1.3 * k, 0, 3.44), 'hand' + s: (2.22 * k, 0, 3.45),
                  'thigh' + s: (.33 * k, .07, 2.03), 'shin' + s: (.46 * k, .07, 1.2), 'foot' + s: (.47 * k, .07, .36)})
    PARENT.update({'arm' + s: 'torso', 'forearm' + s: 'arm' + s, 'hand' + s: 'forearm' + s,
                   'thigh' + s: 'hips', 'shin' + s: 'thigh' + s, 'foot' + s: 'shin' + s})

joints = {}
for name, objs in groups.items():
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()
    o = objs[0]
    o.name = o.data.name = name
    del o['src']
    p = Vector(PIVOT[name])
    o.data.transform(Matrix.Translation(-p))
    o.location = p
    for poly in o.data.polygons:
        poly.use_smooth = True
    o.data.set_sharp_from_angle(angle=0.7)
    joints[name] = o

missing = set(PIVOT) - set(joints)
assert not missing, 'sendi kosong: %s' % missing

bpy.context.view_layer.update()
for name, parent in PARENT.items():
    o, p = joints[name], joints[parent]
    o.parent = p
    o.matrix_parent_inverse = Matrix.Identity(4)
    o.location = Vector(PIVOT[name]) - Vector(PIVOT[parent])

glb = os.path.join(OUT, 'hexabot.glb')
bpy.ops.export_scene.gltf(filepath=glb, export_format='GLB', export_apply=True,
                          export_animations=False, export_texcoords=False, export_extras=False)
with open(glb, 'rb') as f:
    data = base64.b64encode(f.read()).decode()
with open(os.path.join(OUT, 'hexabot-model.js'), 'w') as f:
    f.write('window.HEXA_GLB="%s";\n' % data)
print('OK', {k: len(v.data.vertices) for k, v in joints.items()}, os.path.getsize(glb))
