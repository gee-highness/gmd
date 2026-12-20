"""Robot joints for the cyborg chassis, planned like a lab build.  Run:
   blender -b art/cyborg_chassis_v1.blend --python art/build_robot.py -- <out.blend>
Every limb segment is a separate rigid shell. A boolean cuts a gap at each joint and only the joint hardware spans it:
  hinge (elbow, knee)       fork + tongue clevis, axle pin through bearing rings, crank lever driven by a linear actuator, hard stop
  ball (shoulder, hip)      cup on the body side, ball and neck on the limb, retaining ring with bolts, three actuators in a triangle
  gimbal (wrist, ankle)     outer ring on the shin/forearm, cross block, inner yoke on the foot/hand, two actuators
  spine (waist)             three discs on ball links round a centre column, four actuators
Units are centimetres in armature space (+z up, -y front)."""
import bpy, bmesh, math, sys
from mathutils import Vector, Matrix

OUT = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else r'D:\Claude\gmd\art\cyborg_chassis_v3.blend'
src = open(r'D:\Claude\gmd\art\build_joints.py', encoding='utf8').read()
exec(src[:src.index("S = {'L': 1")])      # primitives, materials ids, ext() - same helpers as the first kit
for o in list(bpy.data.objects):
    if o.name.startswith('CYK_') or o.name.startswith('CUT_'): bpy.data.objects.remove(o)
kit.clear()
for n in ('CY_joints',):      # the dark ring bands of the first chassis: removed (owner, 19 Dec 2026: 'Hide all these bands')
    if n in bpy.data.objects: bpy.data.objects.remove(bpy.data.objects[n])
V = Vector
def unit(v): return V(v).normalized()

# ------------------------------------------------------------------ boolean gaps
def cutter(name, centre, axis, thick, radius=45):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=48, radius1=radius, radius2=radius, depth=thick)
    M = Matrix.Translation(centre) @ V((0, 0, 1)).rotation_difference(unit(axis)).to_matrix().to_4x4(); bmesh.ops.transform(bm, matrix=M, verts=bm.verts)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob); return ob
J = {}      # joint name -> dict(c, p, d, bone_p, bone_d, gap)
for sd, sg in (('L', 1), ('R', -1)):
    P, E, W, Q, K, A = (H(sd + '_' + n) for n in ('Upperarm', 'Forearm', 'Hand', 'Thigh', 'Calf', 'Foot'))
    ua, fa, ta, ca = unit(E - P), unit(W - E), unit(K - Q), unit(A - K)
    J[sd + 'shoulder'] = dict(c=P + ua * 5.5, d=ua, p=-ua, bp='CC_Base_%s_Clavicle' % sd, bd='CC_Base_%s_Upperarm' % sd, gap=5.0, ax=ua, kind='ball', R=6.0)
    J[sd + 'elbow'] = dict(c=E, d=fa, p=-ua, bp='CC_Base_%s_Upperarm' % sd, bd='CC_Base_%s_Forearm' % sd, gap=4.6, kind='hinge')
    J[sd + 'wrist'] = dict(c=W - fa * 1.5, d=fa, p=-fa, bp='CC_Base_%s_Forearm' % sd, bd='CC_Base_%s_Hand' % sd, gap=3.4, kind='gimbal')
    J[sd + 'hip'] = dict(c=Q + ta * 5.0, d=ta, p=-ta, bp='CC_Base_Pelvis', bd='CC_Base_%s_Thigh' % sd, gap=5.0, kind='ball', R=8.4)
    J[sd + 'knee'] = dict(c=K, d=ca, p=-ca, bp='CC_Base_%s_Thigh' % sd, bd='CC_Base_%s_Calf' % sd, gap=5.0, kind='hinge')
    J[sd + 'ankle'] = dict(c=A + V((0, 0.3, 5.0)), d=V((0, 0, -1)), p=V((0, 0, 1)), bp='CC_Base_%s_Calf' % sd, bd='CC_Base_%s_Foot' % sd, gap=5.0, kind='gimbal')
for name, j in J.items(): j['ext'] = ext(j['c'], j['d'], V((0, -1, 0)) if j['kind'] != 'ball' else V((sg_ := (1 if name[0] == 'L' else -1), 0, 0)))

cuts = []
for name, j in J.items(): cuts.append(cutter('CUT_' + name, j['c'], j['d'], j['gap']))
cuts.append(cutter('CUT_waist', V((0, 0, 107.5)), V((0, 0, 1)), 5.0))
def apply_cuts(ob):
    mods = [m for m in ob.modifiers]; [setattr(m, 'show_viewport', False) for m in mods]
    for c in cuts:
        m = ob.modifiers.new('B', 'BOOLEAN'); m.operation = 'DIFFERENCE'; m.operand_type = 'OBJECT'; m.object = c; m.solver = 'EXACT'
    ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()); me = bpy.data.meshes.new_from_object(ev)
    for m in [m for m in ob.modifiers if m.name.startswith('B')]: ob.modifiers.remove(m)
    mats = [m for m in ob.data.materials]; ob.data = me
    for m in mats: ob.data.materials.append(m)
    for m in ob.modifiers: m.show_viewport = True
for n in ('CY_plates', 'CY_core'): apply_cuts(bpy.data.objects[n])
for c in cuts: bpy.data.objects.remove(c)

# ------------------------------------------------------------------ joint builders
def obox(bone, c, size, ex, ey, mat=STEEL, bevel=0.0):
    """a box with its x edge along ex, y edge along ey and z edge along ex cross ey"""
    ex = unit(ex); ey = unit(ey - ex * ey.dot(ex)); ez = ex.cross(ey)
    def f(bm):
        bmesh.ops.create_cube(bm, size=1.0)
        M = Matrix.Translation(c) @ Matrix(((ex.x, ey.x, ez.x, 0), (ex.y, ey.y, ez.y, 0), (ex.z, ey.z, ez.z, 0), (0, 0, 0, 1))) @ Matrix.Diagonal((size[0], size[1], size[2], 1))
        bmesh.ops.transform(bm, matrix=M, verts=bm.verts)
        if bevel: bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=1, affect='EDGES')
    add(bone, f, mat)
def frame_of(d, f):
    d = unit(d); f = unit(f - d * f.dot(d)); return d, f, d.cross(f)
def lug(bone, c, h, d, radius, thick, reach, mat=STEEL):
    """a round-ended flat plate on the hinge axis with a web running back to the segment face"""
    cyl(bone, c - h * thick / 2, c + h * thick / 2, radius, radius, 28, mat)
    web = c + d * reach
    obox(bone, (c + web) / 2, (thick, radius * 1.7, (web - c).length + radius * 0.6), h, d.cross(h), mat=mat, bevel=0.2)
def hinge(j, side):
    c, d, p, bp, bd = j['c'], j['d'], j['p'], j['bp'], j['bd']; sg = 1 if side == 'L' else -1
    f = V((0, -1, 0)); h = unit(f.cross(d)); rear = -f
    rad = j['ext'] if j.get('ext') else 5.0
    w, t, rl = 2.6, 1.1, 3.6
    g2 = j['gap'] / 2
    # proximal clevis (fork): two lugs either side, with webs into the proximal face
    for z in (-1, 1):
        lug(bp, c + h * z * (w / 2 + t / 2), h, p, rl, t, g2 + 0.3)
        torus(bp, c + h * z * (w / 2 + t + 0.3), h, 2.2, 0.35, mat=BRASS, seg=24, tseg=6)               # thrust washer
        bolts(bp, c + h * z * (w / 2 + t), h * z, 2.5, 6, r=0.26, h=0.28, phase=0.4)
    # distal tongue: a single central lug into the fork
    lug(bd, c, h, d, rl * 0.92, w * 0.96, g2 + 0.3, STEEL)
    for z in (-1, 1):
        torus(bd, c + h * z * (w / 2 + 0.05), h, 1.5, 0.3, mat=BRASS, seg=24, tseg=6)                   # bearing ring
    # axle pin through all three, with end caps and circlips
    cyl(bp, c - h * (w / 2 + t + 0.9), c + h * (w / 2 + t + 0.9), 0.95, 0.95, 18, STEEL)
    for z in (-1, 1):
        cyl(bp, c + h * z * (w / 2 + t + 0.9), c + h * z * (w / 2 + t + 1.5), 1.35, 1.35, 18, DARK)
        torus(bp, c + h * z * (w / 2 + t + 0.55), h, 1.0, 0.16, mat=BRASS, seg=18, tseg=5)
    # hard stop on the fork
    obox(bp, c + p * (rl * 0.9) + rear * (rl * 0.4), (w + 2 * t, 1.4, 1.4), h, p, mat=DARK, bevel=0.2)
    # crank lever on the tongue and the actuator that drives it (on the rear, like a robot leg)
    lever_end = c + rear * 3.6 + d * 2.4
    cyl(bd, c, lever_end, 0.9, 0.7, 12, BRASS); sphere(bd, lever_end, 1.0, STEEL, 12)
    top = c + p * 13.0 + rear * (rad + 1.6)
    # bracket from the proximal shell to the actuator trunnion
    obox(bp, c + p * 13.0 + rear * (rad + 0.6), (2.6, 2.2, 2.0), h, p, mat=STEEL, bevel=0.3)
    cyl(bp, top - h * 1.6, top + h * 1.6, 0.9, 0.9, 14, BRASS)
    piston(bp, bd, top, lever_end, r=1.05, clevis=1.1)
    # hose from the proximal shell round the joint to the distal shell, held by two clips
    tube(bp, [c + p * 8.0 + rear * (rad + 0.4) + h * 2.2, c + rear * (rad + 2.2) + h * 3.0, c + d * 8.0 + rear * (rad + 0.4) + h * 2.2], 0.55)
def ball(j, side):
    c, d, p, bp, bd, Rj = j['c'], j['d'], j['p'], j['bp'], j['bd'], j['R']
    rb = Rj * 0.74; rc = rb + 0.9
    # cup on the body side: a hemisphere open towards the limb, thickened
    def f(bm):
        bmesh.ops.create_uvsphere(bm, u_segments=36, v_segments=18, radius=rc)
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if (v.co).dot(d) > rc * 0.3], context='VERTS')
        bmesh.ops.transform(bm, matrix=Matrix.Translation(c), verts=bm.verts)
    add(bp, f, STEEL)
    torus(bp, c + d * (rc * 0.3), d, math.sqrt(rc * rc - (rc * 0.3) ** 2) + 0.1, 0.75, mat=STEEL, seg=40, tseg=10)     # retaining ring
    bolts(bp, c + d * (rc * 0.3), d, math.sqrt(rc * rc - (rc * 0.3) ** 2) + 0.1, 10, r=0.4, h=0.9)
    sphere(bd, c, rb, STEEL, 28)                                                                          # ball
    torus(bd, c + d * 1.0, d, rb * 0.93, 0.28, mat=DARK, seg=36, tseg=6)
    cyl(bd, c + d * rb * 0.6, c + d * (j['gap'] / 2 + 1.0), rb * 0.55, rb * 0.62, 24, STEEL)              # neck into the limb
    cyl(bd, c + d * (j['gap'] / 2 - 0.6), c + d * (j['gap'] / 2 + 0.3), rb * 0.9, rb * 0.9, 28, DARK)     # limb-side collar
    # three actuators, triangulated: each runs from the cup ring at angle a to the limb collar at a + 60 degrees
    a_, u_, v_ = basis(d)
    for k in range(3):
        th = k * math.tau / 3 + 0.5
        r_ring = math.sqrt(rc * rc - (rc * 0.3) ** 2) + 1.4
        A = c + d * (rc * 0.3) + (u_ * math.cos(th) + v_ * math.sin(th)) * r_ring
        th2 = th + math.pi / 3; B = c + d * (j['gap'] / 2 + 3.0) + (u_ * math.cos(th2) + v_ * math.sin(th2)) * (rb * 0.95 + 1.2)
        obox(bp, A - d * 0.8, (2.2, 2.2, 1.4), u_, v_, mat=STEEL, bevel=0.3)
        piston(bp, bd, A, B, r=0.8, clevis=0.95)
    # dust boot between ring and collar
    bellows(bp, bd, c + d * (rc * 0.35), c + d * (j['gap'] / 2 + 0.4), rb * 1.0, n=3, r=0.45)
def gimbal(j, side):
    c, d, p, bp, bd = j['c'], j['d'], j['p'], j['bp'], j['bd']; sg = 1 if side == 'L' else -1
    a, u, v = basis(d); fr = V((0, -1, 0)); h1 = unit(fr.cross(d)) if abs(fr.dot(d)) < 0.95 else u; h2 = unit(d.cross(h1))
    Rr = 4.2
    # outer ring on the proximal side, pinned on axis h1 to the cross block
    torus(bp, c + p * 0.4, d, Rr, 0.9, mat=STEEL, seg=40, tseg=10)
    for s in (-1, 1):
        cyl(bp, c + h1 * s * (Rr - 1.0), c + h1 * s * (Rr + 1.0), 1.0, 1.0, 16, BRASS)
        bolts(bp, c + h1 * s * (Rr + 1.0), h1 * s, 0.0, 1, r=0.5, h=0.3, mat=DARK)
    # cross block between the two axes
    obox(bd, c, (2.4, 2.4, 2.4), h1, h2, mat=DARK, bevel=0.3)
    cyl(bp, c - h1 * 3.8, c + h1 * 3.8, 0.7, 0.7, 12, STEEL)
    cyl(bd, c - h2 * 3.6, c + h2 * 3.6, 0.7, 0.7, 12, STEEL)
    # inner yoke on the distal side
    torus(bd, c + d * 0.4, d, Rr * 0.72, 0.7, mat=STEEL, seg=36, tseg=8)
    for s in (-1, 1):
        cyl(bd, c + h2 * s * (Rr * 0.72 - 0.6), c + h2 * s * (Rr * 0.72 + 0.9), 0.9, 0.9, 14, BRASS)
    cyl(bd, c + d * 0.4, c + d * (j['gap'] / 2 + 0.7), Rr * 0.7, Rr * 0.74, 24, STEEL)
    # two actuators on the rear and the inner side
    for k, off in enumerate((fr * -1, h2 * sg)):
        top = c + p * 11.0 + unit(off) * (j.get('ext', 5.0) + 1.0 if k == 0 else 5.4); bot = c + d * 3.5 + unit(off) * (Rr * 0.8)
        piston(bp, bd, top, bot, r=0.7, clevis=0.85)
def spine():
    z0 = 107.5; cx, cy, rx, ry = section(z0) if 'section' in globals() else (0, -1.5, 13, 9)
    cx, cy = 0.0, -1.8
    # centre column on ball links: a lab-grade flexible spine
    zs = (104.2, 107.5, 110.8); bns = ('CC_Base_Pelvis', 'CC_Base_Waist', 'CC_Base_Spine01')
    for z, bn in zip(zs, bns):
        for k in range(2):
            torus(bn, V((cx, cy, z)), V((0, 0, 1)), 5.0 + k * 1.2, 0.5, mat=STEEL if k else DARK, seg=36, tseg=8)
        cyl(bn, V((cx, cy, z - 0.45)), V((cx, cy, z + 0.45)), 4.8, 4.8, 36, STEEL)
        bolts(bn, V((cx, cy, z + 0.4)), V((0, 0, 1)), 5.7, 10, r=0.28, h=0.3)
    for z, bn in zip((105.85, 109.15), ('CC_Base_Waist', 'CC_Base_Spine01')):
        sphere(bn, V((cx, cy, z)), 1.7, STEEL, 16); cyl(bn, V((cx, cy, z - 1.6)), V((cx, cy, z + 1.6)), 1.0, 1.0, 14, BRASS)
    for k in range(4):
        th = k * math.pi / 2 + math.pi / 4; R = 8.5
        a = V((cx + R * math.cos(th) * 1.25, cy + R * math.sin(th), 103.2)); b = V((cx + R * math.cos(th) * 1.25, cy + R * math.sin(th), 112.0))
        piston('CC_Base_Pelvis', 'CC_Base_Spine01', a, b, r=0.75, clevis=0.9)
    for k in range(4):
        th = k * math.pi / 2 + 0.2
        tube('CC_Base_Waist', [V((cx + 3.4 * math.cos(th), cy + 3.4 * math.sin(th), 103.6)), V((cx + 4.2 * math.cos(th), cy + 4.2 * math.sin(th), 107.5)), V((cx + 3.4 * math.cos(th), cy + 3.4 * math.sin(th), 111.5))], 0.32)

for name, j in J.items():
    side = name[0]
    {'hinge': hinge, 'ball': ball, 'gimbal': gimbal}[j['kind']](j, side)
spine()

# ------------------------------------------------------------------ skinned objects
mats = []
for name, col, metal, rough in (('CYK_steel', (0.62, 0.65, 0.7, 1), 0.95, 0.28), ('CYK_dark', (0.05, 0.055, 0.06, 1), 0.7, 0.45), ('CYK_brass', (0.75, 0.55, 0.25, 1), 0.95, 0.3), ('CYK_glow', (0.2, 0.8, 1.0, 1), 0.0, 0.3)):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = col; b.inputs['Metallic'].default_value = metal; b.inputs['Roughness'].default_value = rough; mats.append(m)
tris = 0
for bone, bm in kit.items():
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); me = bpy.data.meshes.new('CYK_' + bone); bm.to_mesh(me); bm.free()
    for m in mats: me.materials.append(m)
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    ob = bpy.data.objects.new('CYK_' + bone.replace('CC_Base_', ''), me); bpy.context.scene.collection.objects.link(ob)
    g = ob.vertex_groups.new(name=bone); g.add(list(range(len(me.vertices))), 1.0, 'REPLACE')
    ob.parent = arm; ob.modifiers.new('Armature', 'ARMATURE').object = arm; tris += sum(len(q.vertices) - 2 for q in me.polygons)
print('ROBOT_KIT objects', len(kit), 'tris', tris, 'plates', sum(len(q.vertices) - 2 for q in bpy.data.objects['CY_plates'].data.polygons))
bpy.ops.wm.save_as_mainfile(filepath=OUT)
