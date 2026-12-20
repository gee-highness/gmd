"""Joint hardware for the cyborg chassis. Run:  blender -b art/cyborg_chassis_v1.blend --python art/build_joints.py
Everything is measured from the rig (centimetres, armature space, +z up, -y front) and weighted to the bone it rides on,
so sleeves and rods slide on each other when the limbs move. Parts are grouped per bone into objects named CYK_<bone>."""
import bpy, bmesh, math, sys
from mathutils import Vector, Matrix

OUT = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else r'D:\Claude\gmd\art\cyborg_chassis_v2.blend'
arm = bpy.data.objects['Camila']; B = arm.data.bones
H = lambda n: B['CC_Base_' + n].head_local.copy()
T = lambda n: B['CC_Base_' + n].tail_local.copy()
for o in list(bpy.data.objects):
    if o.name.startswith('CYK_'): bpy.data.objects.remove(o)
STEEL, DARK, BRASS, GLOW = 0, 1, 2, 3
kit = {}   # bone -> bmesh

def mesh_for(bone):
    if bone not in kit: kit[bone] = bmesh.new(); kit[bone].verts.layers.int.new('m')
    return kit[bone]
def add(bone, build, mat):
    """build(bm) creates geometry in a fresh bmesh; merge it and tag its faces with the material"""
    tmp = bmesh.new(); build(tmp)
    me = bpy.data.meshes.new('t'); tmp.to_mesh(me); tmp.free(); dst = mesh_for(bone); n = len(dst.faces)
    dst.from_mesh(me); bpy.data.meshes.remove(me); dst.faces.ensure_lookup_table()
    for f in dst.faces[n:]: f.material_index = mat

def basis(axis):
    a = axis.normalized(); ref = Vector((0, 1, 0)) if abs(a.y) < 0.9 else Vector((1, 0, 0))
    u = (ref - a * ref.dot(a)).normalized(); return a, u, a.cross(u)
def cyl(bone, a, b, r1, r2=None, seg=20, mat=STEEL, caps=True):
    a = Vector(a); b = Vector(b); r2 = r1 if r2 is None else r2
    def f(bm):
        d = b - a; L = d.length
        if L < 1e-4: return
        bmesh.ops.create_cone(bm, cap_ends=caps, cap_tris=False, segments=seg, radius1=r1, radius2=r2, depth=L)
        M = Matrix.Translation((a + b) / 2) @ Vector((0, 0, 1)).rotation_difference(d.normalized()).to_matrix().to_4x4()
        bmesh.ops.transform(bm, matrix=M, verts=bm.verts)
    add(bone, f, mat)
def sphere(bone, c, r, mat=STEEL, seg=20, sx=1.0, sy=1.0, sz=1.0):
    def f(bm):
        bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=max(8, seg // 2), radius=r)
        bmesh.ops.transform(bm, matrix=Matrix.Translation(c) @ Matrix.Diagonal((sx, sy, sz, 1)), verts=bm.verts)
    add(bone, f, mat)
def torus(bone, c, axis, R, r, mat=STEEL, seg=36, tseg=10, sq=1.0):
    a, u, v = basis(axis)
    def f(bm):
        rows = []
        for i in range(seg):
            th = i / seg * math.tau; d = u * math.cos(th) + v * math.sin(th); row = []
            for j in range(tseg):
                ph = j / tseg * math.tau
                row.append(bm.verts.new(Vector(c) + d * (R + r * math.cos(ph)) + a * (r * sq * math.sin(ph))))
            rows.append(row)
        for i in range(seg):
            for j in range(tseg):
                bm.faces.new((rows[i][j], rows[(i + 1) % seg][j], rows[(i + 1) % seg][(j + 1) % tseg], rows[i][(j + 1) % tseg]))
    add(bone, f, mat)
def box(bone, c, size, axis=Vector((0, 0, 1)), up=None, mat=STEEL, bevel=0.0):
    def f(bm):
        bmesh.ops.create_cube(bm, size=1.0)
        a, u, v = basis(axis)
        M = Matrix.Translation(c) @ Matrix((u, v, a)).transposed().to_4x4() @ Matrix.Diagonal((size[0], size[1], size[2], 1))
        bmesh.ops.transform(bm, matrix=M, verts=bm.verts)
        if bevel: bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=1, affect='EDGES')
    add(bone, f, mat)
def bolts(bone, c, axis, R, n, r=0.42, h=0.5, mat=BRASS, phase=0.0):
    a, u, v = basis(axis)
    for i in range(n):
        th = phase + i / n * math.tau; p = Vector(c) + (u * math.cos(th) + v * math.sin(th)) * R
        cyl(bone, p, p + a * h, r, r * 0.9, seg=8, mat=mat)
        cyl(bone, p + a * h, p + a * (h + 0.12), r * 0.55, r * 0.5, seg=6, mat=DARK)   # hex recess
def tube(bone, pts, r, mat=DARK, seg=8):
    """a cable or hose through the points (Catmull-Rom smoothed)"""
    P = [Vector(p) for p in pts]
    def cr(p0, p1, p2, p3, t): return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3)
    path = []
    for i in range(len(P) - 1):
        p0 = P[max(0, i - 1)]; p1 = P[i]; p2 = P[i + 1]; p3 = P[min(len(P) - 1, i + 2)]
        for k in range(8): path.append(cr(p0, p1, p2, p3, k / 8))
    path.append(P[-1])
    def f(bm):
        rows = []
        for i, p in enumerate(path):
            d = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized(); a, u, v = basis(d)
            rows.append([bm.verts.new(p + (u * math.cos(k / seg * math.tau) + v * math.sin(k / seg * math.tau)) * r) for k in range(seg)])
        for i in range(len(rows) - 1):
            for k in range(seg): bm.faces.new((rows[i][k], rows[i][(k + 1) % seg], rows[i + 1][(k + 1) % seg], rows[i + 1][k]))
    add(bone, f, mat)
def bellows(bone_a, bone_b, a, b, R, n=6, r=None, mat=DARK):
    """a stack of rings between two points; the first half rides one bone, the second half the other"""
    a = Vector(a); b = Vector(b); d = b - a; r = r or R * 0.28
    for i in range(n):
        t = (i + 0.5) / n; c = a + d * t
        torus(bone_a if t < 0.5 else bone_b, c, d, R * (1 + 0.08 * math.sin(i * 2.1)), r, mat=mat, seg=28, tseg=8)
def piston(bone_a, bone_b, a, b, r=0.95, clevis=1.15):
    """sleeve on bone_a, rod on bone_b, ball ends; they overlap in the middle so the stroke can change"""
    a = Vector(a); b = Vector(b); m = a + (b - a) * 0.58; m2 = a + (b - a) * 0.42; d = (b - a).normalized()
    cyl(bone_a, a + d * 0.6, m, r, r, seg=16, mat=STEEL)
    cyl(bone_a, a + d * 2.2, a + d * 2.9, r * 1.18, r * 1.18, seg=16, mat=DARK)      # collar band
    cyl(bone_b, m2, b - d * 0.6, r * 0.55, r * 0.55, seg=12, mat=BRASS)
    cyl(bone_a, m - d * 0.4, m + d * 0.5, r * 1.12, r * 1.12, seg=16, mat=DARK)      # gland where the rod enters
    sphere(bone_a, a, clevis, STEEL, 14); sphere(bone_b, b, clevis, STEEL, 14)
    bolts(bone_a, a - d * 0.1, d, clevis * 0.9, 4, r=0.18, h=0.18)
def ribs(bone, a, b, R, n, r=0.32, mat=DARK):
    a = Vector(a); b = Vector(b)
    for i in range(n): torus(bone, a + (b - a) * (i + 0.5) / n, b - a, R, r, mat=mat, seg=28, tseg=6)

PV = [v.co.copy() for v in bpy.data.objects['CY_plates'].data.vertices]
def ext(c, axis, d, thick=1.6):
    """how far the plate shell reaches from the axis through c in direction d, in the slab around c"""
    a = Vector(axis).normalized(); d = (Vector(d) - a * Vector(d).dot(a)).normalized(); c = Vector(c); best = 0.0
    for v in PV:
        r = v - c
        if abs(r.dot(a)) < thick:
            q = r - a * r.dot(a); l = q.length
            if l > best and q.dot(d) > 0.85 * l: best = l
    return best
Z = Vector((0, 0, 1))
S = {'L': 1, 'R': -1}
for side, sg in S.items():
    U, F, Hd, Th, Ca, Ft, Cl = (side + '_' + n for n in ('Upperarm', 'Forearm', 'Hand', 'Thigh', 'Calf', 'Foot', 'Clavicle'))
    bU, bF, bH, bT, bC, bFt, bCl = ('CC_Base_' + x for x in (U, F, Hd, Th, Ca, Ft, Cl))
    P, E, W = H(U), H(F), H(Hd); ua = (E - P).normalized(); fa = (W - E).normalized(); out = Vector((sg, 0, 0))
    fwd = Vector((0, -1, 0))
    # ---------- shoulder: ball in a cup, collar with bolts, two hydraulic pistons ----------
    sphere(bU, P + Vector((0, 0, 0.3)), 5.3, STEEL, 24)
    torus(bU, P, ua, 5.4, 0.35, mat=DARK, seg=36)                       # groove round the ball
    cyl(bU, P + ua * 1.2, P + ua * 5.0, 5.0, 5.2, 28, STEEL)             # sleeve over the upper arm
    ribs(bU, P + ua * 1.5, P + ua * 5.0, 5.12, 4)
    cup = (P - H(Cl)).normalized()
    torus(bCl, P - cup * 0.3 + Vector((0, 0, 0.4)), cup, 6.1, 1.05, mat=STEEL, seg=40, tseg=12)
    bolts(bCl, P - cup * 0.3 + Vector((0, 0, 0.4)), cup, 6.1, 10, r=0.45, h=0.9, phase=0.2)
    torus(bCl, P + Vector((0, 0, 0.4)) + cup * 0.2, cup, 6.9, 0.45, mat=DARK, seg=40, tseg=8)
    for k, dz in enumerate((-1, 1)):
        a = P + Vector((-sg * 5.8, dz * 3.6, 7.2)); b = P + ua * 8.0 + Vector((0, dz * 4.4, 3.0))
        piston(bCl, bU, a, b, r=0.85)
    tube(bCl, [P + Vector((-sg * 3.0, 4.6, 6.8)), P + Vector((0, 6.6, 3.2)), P + ua * 6.5 + Vector((0, 6.0, 1.0))], 0.38)
    # ---------- elbow: hinge knuckle between bearing discs, bellows on the inside, two rods ----------
    hinge = fwd.cross(ua).normalized()
    cyl(bF, E - hinge * 3.6, E + hinge * 3.6, 3.7, 3.7, 28, STEEL)
    for z in (-1, 1):
        c = E + hinge * z * 3.9
        cyl(bU, c - hinge * z * 0.35, c + hinge * z * 0.5, 4.3, 4.3, 32, STEEL)
        torus(bU, c + hinge * z * 0.45, hinge, 4.3, 0.3, mat=DARK, seg=36, tseg=6)
        cyl(bU, c + hinge * z * 0.5, c + hinge * z * 0.8, 2.3, 2.3, 24, BRASS)
        bolts(bU, c + hinge * z * 0.5, hinge * z, 3.3, 6, r=0.34, h=0.5, phase=0.3 * z)
    bellows(bU, bF, E - ua * 4.6, E + fa * 4.6 + ua * 0.0, 3.4, n=6, r=0.62)
    for k, dz in enumerate((-1, 1)):
        off = hinge * dz * 2.1 + fwd * (ext(E, ua, fwd) + 1.0)
        piston(bU, bF, E + off - ua * 9.0, E + off + fa * 8.0, r=0.7, clevis=0.9)
    # ---------- wrist: two ribbed cuffs with a cable loop between them ----------
    cyl(bF, W - fa * 4.6, W - fa * 0.8, 3.15, 3.4, 28, STEEL); ribs(bF, W - fa * 4.4, W - fa * 1.2, 3.3, 3)
    torus(bF, W - fa * 0.8, fa, 3.4, 0.4, mat=DARK, seg=32, tseg=8)
    cyl(bH, W - fa * 0.3, W + fa * 3.0, 3.25, 3.0, 28, STEEL); torus(bH, W + fa * 2.9, fa, 3.0, 0.3, mat=BRASS, seg=32, tseg=8)
    bolts(bF, W - fa * 3.2, fa, 3.4, 8, r=0.3, h=0.4)
    for k in range(3):
        th = k * 2.1; a1, u1, v1 = basis(fa); off = (u1 * math.cos(th) + v1 * math.sin(th)) * 3.2
        tube(bF, [W - fa * 1.0 + off, W + off * 1.12 + fa * 0.4, W + fa * 1.4 + off], 0.3)
    # ---------- hip: ball in a cup like the shoulder ----------
    Q = H(Th); ta = (H(Ca) - Q).normalized(); pel = Vector((sg * 0.6, 0, 0.35)).normalized()
    sphere(bT, Q + Vector((0, 0, 0.5)), 7.1, STEEL, 26); torus(bT, Q, ta, 7.2, 0.4, mat=DARK, seg=40)
    cyl(bT, Q + ta * 1.5, Q + ta * 6.5, 6.8, 7.0, 30, STEEL); ribs(bT, Q + ta * 1.8, Q + ta * 6.4, 6.9, 4)
    ring_c = Q + Vector((0, 0, 3.0))
    torus('CC_Base_Pelvis', ring_c, Vector((sg * 0.5, 0, 1.0)), 8.0, 1.2, mat=STEEL, seg=44, tseg=12)
    bolts('CC_Base_Pelvis', ring_c + Vector((sg * 0.0, 0, 0.1)), Vector((sg * 0.5, 0, 1.0)), 8.0, 12, r=0.5, h=1.0, phase=0.1)
    for k, dy in enumerate((-1, 1)):
        ex = ext(Q + ta * 8.0, ta, Vector((sg, 0, 0))) + 1.0; a = Q + Vector((sg * (ex - 6.0), dy * 3.6, 8.5)); b = Q + ta * 9.0 + Vector((sg * (ex - 6.0), dy * 3.6, 0))
        piston('CC_Base_Pelvis', bT, a, b, r=1.05, clevis=1.3)
    # ---------- knee: big hinge, kneecap shield, rear bellows, two long pistons ----------
    K = H(Ca); kh = Vector((1, 0, 0))
    cyl(bC, K - kh * 5.4, K + kh * 5.4, 5.3, 5.3, 32, STEEL)
    for z in (-1, 1):
        c = K + kh * z * 5.7
        cyl(bT, c - kh * z * 0.4, c + kh * z * 0.6, 6.0, 6.0, 36, STEEL); torus(bT, c + kh * z * 0.5, kh, 6.0, 0.35, mat=DARK, seg=40, tseg=6)
        cyl(bT, c + kh * z * 0.6, c + kh * z * 1.0, 3.2, 3.2, 28, BRASS); bolts(bT, c + kh * z * 0.6, kh * z, 4.6, 8, r=0.4, h=0.6)
    kf = ext(K + Vector((0, 0, 3.0)), Z, (0, -1, 0)); kf2 = ext(K + Vector((0, 0, -4.0)), Z, (0, -1, 0)); kb = ext(K, Z, (0, 1, 0)); kb2 = ext(K + Vector((0, 0, 14)), Z, (0, 1, 0)); kb3 = ext(K + Vector((0, 0, -11)), Z, (0, 1, 0))
    box(bT, K + Vector((0, -(kf + 1.3), 3.0)), (10.0, 3.2, 9.0), Vector((0, -0.3, 1)), mat=STEEL, bevel=0.6)           # kneecap shield
    box(bC, K + Vector((0, -(kf2 + 1.2), -4.2)), (8.6, 2.8, 7.0), Vector((0, -0.2, 1)), mat=STEEL, bevel=0.6)          # shin guard cap
    bellows(bT, bC, K + Vector((0, kb + 0.8, 6.0)), K + Vector((0, kb + 0.8, -6.0)), 3.2, n=6, r=0.75)
    for dx in (-1, 1):
        piston(bT, bC, K + Vector((dx * 4.6, kb2 + 1.4, 15.0)), K + Vector((dx * 4.0, kb3 + 1.4, -11.0)), r=0.85, clevis=1.0)
    tube(bT, [K + Vector((0, kb2 + 2.4, 13.0)), K + Vector((0, kb + 2.4, 2.0)), K + Vector((0, kb3 + 2.4, -9.0))], 0.45)
    # ---------- ankle: ring, ball, front bellows, heel piston, cables ----------
    A = H(Ft); fb = Vector((0, -0.2, 1))
    sphere(bFt, A + Vector((0, 0, 0.3)), 4.2, STEEL, 22)
    torus(bC, A + Vector((0, 0.3, 1.2)), fb, 5.3, 0.9, mat=STEEL, seg=36, tseg=10); bolts(bC, A + Vector((0, 0.3, 1.2)), fb, 5.3, 8, r=0.38, h=0.7)
    cyl(bC, A + Vector((0, 0.3, 2.0)), A + Vector((0, 0.5, 7.0)), 4.8, 4.9, 28, STEEL); ribs(bC, A + Vector((0, 0.3, 2.4)), A + Vector((0, 0.5, 6.8)), 4.9, 3)
    af = ext(A + Vector((0, 0, 5.0)), Z, (0, -1, 0)); ab = ext(A + Vector((0, 0, 6.0)), Z, (0, 1, 0)); ab2 = ext(A + Vector((0, 0, 12.0)), Z, (0, 1, 0))
    bellows(bC, bFt, A + Vector((0, -(af + 0.8), 6.5)), A + Vector((0, -(af + 1.6), 1.5)), 2.4, n=4, r=0.55)
    piston(bC, bFt, A + Vector((0, ab2 + 1.3, 12.0)), A + Vector((0, ab + 1.5, 1.5)), r=0.9, clevis=1.05)
    tube(bC, [A + Vector((sg * 2.0, ab2 + 2.2, 12.0)), A + Vector((sg * 3.0, ab + 2.6, 5.0)), A + Vector((sg * 2.6, ab + 1.8, 0.5))], 0.4)

# ---------- torso: waist rings and neck column, fitted to the plate shell ----------
pl = bpy.data.objects['CY_plates']; vs = [v.co for v in pl.data.vertices if abs(v.co.x) < 22]
def section(z, dz=1.2):
    pts = [v for v in vs if abs(v.z - z) < dz]
    xs = [p.x for p in pts]; ys = [p.y for p in pts]
    return ((min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2, (max(xs) - min(xs)) / 2, (max(ys) - min(ys)) / 2)
def ering(bone, z, grow, r, mat=STEEL, tilt=0.0, n=48, tn=8):
    cx, cy, rx, ry = section(z); rx += grow; ry += grow
    def f(bm):
        rows = []
        for i in range(n):
            th = i / n * math.tau; row = []
            for j in range(tn):
                ph = j / tn * math.tau; rr = r * math.cos(ph)
                row.append(bm.verts.new(Vector((cx + (rx + rr) * math.cos(th), cy + (ry + rr) * math.sin(th), z + r * math.sin(ph) + tilt * (cy + ry * math.sin(th) - cy)))))
            rows.append(row)
        for i in range(n):
            for j in range(tn): bm.faces.new((rows[i][j], rows[(i + 1) % n][j], rows[(i + 1) % n][(j + 1) % tn], rows[i][(j + 1) % tn]))
    add(bone, f, mat); return cx, cy, rx, ry
WA, S1, S2 = 'CC_Base_Waist', 'CC_Base_Spine01', 'CC_Base_Spine02'
for z, bn, grow, r in ((104.0, 'CC_Base_Pelvis', 0.5, 1.1), (107.5, WA, 0.4, 0.7), (111.0, S1, 0.4, 1.1), (115.0, S1, 0.3, 0.6), (119.0, S1, 0.4, 0.9)):
    c = ering(bn, z, grow, r)
    for k in range(14):
        th = k / 14 * math.tau + 0.1; add(bn, lambda bm, th=th, c=c: bmesh.ops.create_cone(bm, cap_ends=True, segments=8, radius1=0.5, radius2=0.45, depth=0.5, matrix=Matrix.Translation(Vector((c[0] + (c[2] + r + 0.3) * math.cos(th), c[1] + (c[3] + r + 0.3) * math.sin(th), z)))), BRASS)
for z in (105.8, 109.3, 113.0, 117.0):
    c = section(z); bn = S1 if z > 110 else WA
    for k, th in enumerate((0.0, math.pi)):
        pass
    cx, cy, rx, ry = c
    for sx in (-1, 1):   # side ribs: tiny bellows rings between the big rings, visible as a dark band
        ering(bn, z, 0.2, 0.55, mat=DARK, n=48, tn=6)
        break
# a hose and cable loom down the front-centre and the back
for xoff in (-3.0, 3.0):
    cx, cy, rx, ry = section(110)
    tube(WA, [(xoff, cy - ry - 0.8, 118), (xoff * 1.3, cy - ry - 1.4, 111), (xoff, cy - ry - 0.9, 104)], 0.5)
    cx, cy, rx, ry = section(112)
    tube(S1, [(xoff * 0.6, cy + ry + 0.6, 122), (xoff, cy + ry + 1.2, 112), (xoff * 0.6, cy + ry + 0.6, 103)], 0.45)
# neck: ribbed column with two cables to the spine
N0, N1 = H('NeckTwist01'), H('Head')
cyl('CC_Base_NeckTwist01', N0 + Vector((0, 0, -0.5)), N0 + Vector((0, -0.6, 5.0)), 3.0, 2.8, 28, STEEL)
ribs('CC_Base_NeckTwist01', N0 + Vector((0, 0, -0.2)), N0 + Vector((0, -0.6, 4.8)), 3.0, 5)
torus('CC_Base_NeckTwist01', N0 + Vector((0, -0.4, 4.9)), Vector((0, 0, 1)), 3.1, 0.5, seg=32)
torus('CC_Base_Spine02', N0 + Vector((0, 0.4, -1.0)), Vector((0, 0, 1)), 5.6, 1.0, seg=40)
for sx in (-1, 1):
    tube('CC_Base_NeckTwist01', [N0 + Vector((sx * 2.2, 1.6, 4.5)), N0 + Vector((sx * 3.6, 3.4, 1.5)), N0 + Vector((sx * 4.4, 2.6, -2.0))], 0.4)

# ---------- turn the bmeshes into skinned objects ----------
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
    ob.parent = arm; ob.modifiers.new('Armature', 'ARMATURE').object = arm; tris += sum(len(p.vertices) - 2 for p in me.polygons)
print('JOINT_KIT objects', len(kit), 'tris', tris)
bpy.ops.wm.save_as_mainfile(filepath=OUT)
