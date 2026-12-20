"""Export the plated chassis and the joint kit for the game.  Run:
   blender -b art/cyborg_chassis_v3.blend --python art/export_chassis.py -- <folder>   (writes chassis.json + chassis.bin)
Blender (cm, +z up, -y front, +x left) becomes game metres (+y up, +z front, +x left): (x, z, -y) / 100.
Vertices are welded; triangles are sorted by body region so the game can leave out the regions that stay flesh."""
import bpy, bmesh, sys, json, struct
import numpy as np

OUT = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else r'D:\Claude\gmd\public\fly\people\private'
REGIONS = ['neck', 'chest', 'waist', 'armL', 'armR', 'legL', 'legR']
KINDS = {'plate': 0, 'dark': 1, 'steel': 2, 'brass': 3, 'glow': 4}
bone_names, bone_idx = [], {}
def bi(n):
    if n not in bone_idx: bone_idx[n] = len(bone_names); bone_names.append(n)
    return bone_idx[n]

def region_of_bone(n):
    n = n.replace('CC_Base_', ''); s = 'L' if n.startswith('L_') else 'R' if n.startswith('R_') else ''
    n = n[2:] if s else n
    if n in ('Upperarm', 'Forearm', 'Hand'): return 'arm' + s
    if n in ('Thigh', 'Calf', 'Foot', 'ToeBase'): return 'leg' + s
    if n in ('Pelvis', 'Waist', 'Hip'): return 'waist'
    if n.startswith('Spine') or n.startswith('Clavicle'): return 'chest'
    return 'neck'
def region_of_point(x, y):
    if y > 1.485: return 'neck'
    if abs(x) > 0.2 and y > 1.0: return 'armL' if x > 0 else 'armR'
    if y < 0.985: return 'legL' if x > 0 else 'legR'
    return 'chest' if y > 1.22 else 'waist'

arm = [o for o in bpy.data.objects if o.type == 'ARMATURE'][0]
heads = {b.name: np.array(b.head_local) for b in arm.data.bones}
names = list(heads); H = np.array([heads[n] for n in names])

rows = []   # (pos3, nrm3, [bone,w]*4, kind, region)
def take(ob, kind_of_poly, region_fn, fixed_region=None):
    me = ob.data; me.calc_loop_triangles(); me.update()
    cn = np.array([c.vector for c in me.corner_normals]) if hasattr(me, 'corner_normals') else None
    vg = {g.index: g.name for g in ob.vertex_groups}
    wts = []
    for v in me.vertices:
        w = sorted(((g.weight, vg[g.group]) for g in v.groups if g.group in vg and g.weight > 1e-4), reverse=True)[:4]
        if not w:   # no weights: follow the nearest bone
            d = np.linalg.norm(H - np.array(v.co), axis=1); w = [(1.0, names[int(d.argmin())])]
        t = sum(a for a, _ in w); wts.append([(b, a / t) for a, b in w])
    n_bad = 0
    for lt in me.loop_triangles:
        poly = me.polygons[lt.polygon_index]; kind = kind_of_poly(ob, poly)
        pts = [np.array(me.vertices[i].co) for i in lt.vertices]
        c = sum(pts) / 3.0; gx, gy = c[0] / 100.0, c[2] / 100.0
        dom = max((w for i in lt.vertices for w in wts[i]), key=lambda t: t[1])[0]
        reg = fixed_region or region_fn(gx, gy, dom)
        for k, i in enumerate(lt.vertices):
            p = me.vertices[i].co; n = cn[lt.loops[k]] if cn is not None else me.vertices[i].normal
            rows.append(((p.x / 100.0, p.z / 100.0, -p.y / 100.0), (n[0], n[2], -n[1]), [(bi(b), a) for b, a in wts[i]], kind, REGIONS.index(reg)))

take(bpy.data.objects['CY_plates'], lambda ob, p: KINDS['plate'], lambda x, y, b: region_of_point(x, y))
# plates only: the joint hardware and boots are left out (owner, 19 Dec 2026: "remove all joins. just the plate is ok")

# weld
pos = np.array([r[0] for r in rows], dtype=np.float32); nrm = np.array([r[1] for r in rows], dtype=np.float32)
si = np.zeros((len(rows), 4), np.uint8); sw = np.zeros((len(rows), 4), np.uint8)
for i, r in enumerate(rows):
    for k, (b, a) in enumerate(r[2]): si[i, k] = b; sw[i, k] = int(round(a * 255))
    if sw[i].sum() == 0: sw[i, 0] = 255
kind = np.array([r[3] for r in rows], np.uint8); reg = np.array([r[4] for r in rows], np.uint8)
key = np.concatenate([np.round(pos * 20000).astype(np.int32), np.round(nrm * 60).astype(np.int8).astype(np.int32), si.astype(np.int32), sw.astype(np.int32), kind[:, None].astype(np.int32), reg[:, None].astype(np.int32)], axis=1)
_, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
inv = inv.reshape(-1)
pos, nrm, si, sw, kind, reg = pos[first], nrm[first], si[first], sw[first], kind[first], reg[first]
tri = inv.reshape(-1, 3).astype(np.uint32); tri_reg = reg[tri[:, 0]]
order = np.argsort(tri_reg, kind='stable'); tri = tri[order]; tri_reg = tri_reg[order]
ranges = {}
for ri, name in enumerate(REGIONS):
    idx = np.where(tri_reg == ri)[0]
    ranges[name] = [int(idx[0]) * 3, int(len(idx)) * 3] if len(idx) else [0, 0]
nrm = (nrm / np.maximum(np.linalg.norm(nrm, axis=1, keepdims=True), 1e-6)).astype(np.float32)

blob = b''; off = {}
def put(k, a):
    global blob
    pad = (-len(blob)) % 4; blob += b'\0' * pad; off[k] = len(blob); blob += a.tobytes()
put('pos', pos); put('nrm', nrm); put('si', si); put('sw', sw); put('kind', kind); put('idx', tri.reshape(-1))
meta = dict(version=1, verts=int(len(pos)), indices=int(tri.size), bones=bone_names, ranges=ranges, off=off)
open(OUT + '/chassis.bin', 'wb').write(blob); open(OUT + '/chassis.json', 'w').write(json.dumps(meta))
print('CHASSIS verts', len(pos), 'tris', len(tri), 'bytes', len(blob), 'bones', len(bone_names), 'ranges', {k: v[1] // 3 for k, v in ranges.items()})
