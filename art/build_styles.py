"""Plate styles for the cyborg shell: every plate is a clean polygon (hexagon, diamond, scale, slat, panel, facet, band, tile, shard) laid out in unrolled
limb space (angle round the limb, distance along it), then draped on the body by casting rays from the limb axis to the pack's own `suit` surface, lifted off it,
given a thin skirt, and skinned from the nearest body vertex.  Run (needs the private character pack):
   blender -b --python art/build_styles.py -- <out folder> [style ids...]
writes chassis-<style>.json + chassis-<style>.bin (same layout as art/export_chassis.py, plus a uv section)."""
import bpy, sys, json, math, os, zlib, random
import numpy as np
from mathutils import Vector, kdtree
from mathutils.bvhtree import BVHTree

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = ARGS[0] if ARGS else r'D:\Claude\gmd\public\fly\people\private'
PACK = r'D:\Claude\gmd\public\fly\people\private\female'
REGIONS = ['neck', 'chest', 'waist', 'armL', 'armR', 'legL', 'legR']
TEX = 0.20            # metres of body per texture tile
SPACING = float(os.environ.get('SPACING', '0.013'))

# ---------------------------------------------------------------- the body surface
man = json.load(open(PACK + '.json')); blob = open(PACK + '.bin', 'rb').read()
sp = [p for p in man['parts'] if p['id'] == 'suit'][0]
P0 = np.frombuffer(blob, np.float32, sp['verts'] * 3, sp['pos']).reshape(-1, 3).astype(np.float64)
SI = np.frombuffer(blob, np.uint8, sp['verts'] * 4, sp['si']).reshape(-1, 4).copy()
SW = np.frombuffer(blob, np.uint8, sp['verts'] * 4, sp['sw']).reshape(-1, 4).copy()
IDX = np.frombuffer(blob, np.uint16, sp['indices'], sp['idx']).reshape(-1, 3).astype(np.int64)
BONES = man['bones']; BN = [b['name'] for b in BONES]
BP = {b['name']: np.array(b['world'][12:15]) for b in BONES}
KD = kdtree.KDTree(len(P0))
for i, p in enumerate(P0): KD.insert(Vector(p), i)
KD.balance()
# smooth vertex normals of the body, interpolated at every ray hit
fn = np.cross(P0[IDX[:, 1]] - P0[IDX[:, 0]], P0[IDX[:, 2]] - P0[IDX[:, 0]])
VN = np.zeros_like(P0)
for k in range(3): np.add.at(VN, IDX[:, k], fn)
VN /= np.maximum(np.linalg.norm(VN, axis=1, keepdims=True), 1e-12)
BVH = BVHTree.FromPolygons([tuple(p) for p in P0], [tuple(t) for t in IDX])

def hit(o, d):
    loc, nrm, fi, dist = BVH.ray_cast(Vector(o), Vector(d), 1.0)
    if loc is None: return None
    a, b, c = IDX[fi]; pa, pb, pc = P0[a], P0[b], P0[c]; p = np.array(loc)
    v0, v1, v2 = pb - pa, pc - pa, p - pa
    d00, d01, d11, d20, d21 = v0 @ v0, v0 @ v1, v1 @ v1, v2 @ v0, v2 @ v1
    den = d00 * d11 - d01 * d01
    if abs(den) < 1e-18: w1 = w2 = 0.0
    else: w1 = (d11 * d20 - d01 * d21) / den; w2 = (d00 * d21 - d01 * d20) / den
    n = VN[a] * (1 - w1 - w2) + VN[b] * w1 + VN[c] * w2; n /= max(np.linalg.norm(n), 1e-12)
    return p, n, dist

# ---------------------------------------------------------------- limb frames
def region_of(c):
    x, y = c[0], c[1]
    if y > 1.485: return 'neck'
    if abs(x) > 0.19 and y > 1.0: return 'armL' if x > 0 else 'armR'
    if y < 0.985: return 'legL' if x > 0 else 'legR'
    return 'chest' if y > 1.22 else 'waist'
FAMILY = {'neck': 'torso', 'chest': 'torso', 'waist': 'torso', 'armL': 'armL', 'armR': 'armR', 'legL': 'legL', 'legR': 'legR'}
def make_frame(name):
    s = 'L' if name.endswith('L') else 'R'
    if name.startswith('leg'): o, e = BP['CC_Base_%s_Thigh' % s], BP['CC_Base_%s_Foot' % s]
    elif name.startswith('arm'): o, e = BP['CC_Base_%s_Upperarm' % s], BP['CC_Base_%s_Hand' % s]
    else: o, e = np.array([0, 1.0, -0.005]), np.array([0, 1.5, -0.005])
    a = (e - o) / np.linalg.norm(e - o); L = np.linalg.norm(e - o)
    if name == 'torso': o = np.array([0, 1.0, -0.005]); a = np.array([0, 1.0, 0]); L = 0.5
    ref = np.array([0, 0, 1.0]); ref = ref - a * ref.dot(a); ref /= np.linalg.norm(ref)
    return dict(o=o, a=a, ref=ref, side=np.cross(a, ref), L=L, name=name)
FRAMES = [make_frame(n) for n in ['torso', 'armL', 'armR', 'legL', 'legR']]
GAP = 0.012            # half-width of the joint gaps (knee, elbow, waist)
def gap_ok(p):
    y, x = p[1], abs(p[0])
    if abs(y - 0.575) < GAP and y < 0.985: return False
    if abs(x - 0.371) < GAP and abs(p[0]) > 0.19 and y > 1.0: return False
    if abs(y - 1.0) < 0.008 and x < 0.2: return False
    if y < 0.10: return False
    return True

def radial(F, th): return F['ref'] * math.cos(th) + F['side'] * math.sin(th)
RCACHE = {}
def radius(F, t):
    k = (F['name'], round(t / 0.006))
    if k in RCACHE: return RCACHE[k]
    ds = []
    for i in range(12):
        h = hit(F['o'] + F['a'] * t, radial(F, i * math.pi / 6))
        if h and FAMILY.get(region_of(h[0])) == F['name']: ds.append(h[2])
    RCACHE[k] = float(np.median(ds)) if ds else 0.0
    return RCACHE[k]

# ---------------------------------------------------------------- polygon shapes in a unit cell (u across, v along)
HEX = [(0.5, 0), (1, 0.25), (1, 0.75), (0.5, 1), (0, 0.75), (0, 0.25)]
DIAMOND = [(0.5, 0), (1, 0.5), (0.5, 1), (0, 0.5)]
RECT = [(0, 0), (1, 0), (1, 1), (0, 1)]
SCALE = [(0, 0), (1, 0), (1, 0.55), (0.5, 1), (0, 0.55)]
OCT = [(0.14, 0), (0.86, 0), (1, 0.14), (1, 0.86), (0.86, 1), (0.14, 1), (0, 0.86), (0, 0.14)]
TILE = [(0.08, 0), (0.92, 0), (1, 0.08), (1, 0.92), (0.92, 1), (0.08, 1), (0, 0.92), (0, 0.08)]
TRI_A = [(0, 0), (1, 0), (0, 1)]; TRI_B = [(1, 1), (0, 1), (1, 0)]
H = lambda *k: (zlib.crc32(repr(k).encode()) & 0xffffffff) / 4294967296.0
acc0 = lambda i, j: 0
# id: w (arc width, m), Hh (cell height, m), step (row step in cell heights), off (alternate-row shift in cells), shapes, gap, th, lift, tilt, ncell(fixed round), accent, relief
S = {
    'hex':     dict(w=0.034, Hh=0.0393, step=0.75, off=0.5, shapes=[HEX], gap=0.0030, th=0.004, lift=0.003, tilt=0.0, accent=acc0),
    'lattice': dict(w=0.046, Hh=0.046, step=0.5, off=0.5, shapes=[DIAMOND], gap=0.0030, th=0.005, lift=0.004, tilt=0.0, accent=lambda i, j: 2 if (i + j) % 5 == 0 else 0),
    'scale':   dict(w=0.042, Hh=0.056, step=0.62, off=0.5, shapes=[SCALE], gap=0.0016, th=0.0035, lift=0.003, tilt=0.012, accent=acc0, point=True),
    'slats':   dict(w=0.026, Hh=0.17, step=1.0, off=0.0, shapes=[RECT], gap=0.0022, th=0.0045, lift=0.004, tilt=0.0, accent=lambda i, j: 2 if j % 4 == 0 else 0),
    'armour':  dict(w=0.11, Hh=0.115, step=1.0, off=0.5, shapes=[OCT], gap=0.0045, th=0.009, lift=0.007, tilt=0.0, accent=lambda i, j: 2 if i % 3 == 1 else 0),
    'facets':  dict(w=0.06, Hh=0.06, step=1.0, off=0.0, shapes=[TRI_A, TRI_B], gap=0.0026, th=0.005, lift=0.0045, tilt=0.0, accent=lambda i, j: 2 if (i + j) % 6 == 0 else 0),
    'lamella': dict(w=0.0, Hh=0.027, step=0.8, off=0.5, shapes=[RECT], gap=0.0014, th=0.003, lift=0.0025, tilt=0.010, accent=acc0, ncell=4),
    'weave':   dict(w=0.036, Hh=0.036, step=1.0, off=0.0, shapes=[TILE], gap=0.0018, th=0.0035, lift=0.0025, tilt=0.0, accent=lambda i, j: 2 if (i + j) % 2 else 0, relief=0.0035),
    'shard':   dict(shard=True, gap=0.0028, th=0.006, lift=0.005, tilt=0.0, accent=lambda i, j: 2 if H(i, j) < 0.18 else 0),
}
ONLY = ARGS[1:] or list(S)

def shrink(poly, g):          # poly: list of (x, y) in metres; pull every edge in by about g
    c = np.mean(poly, axis=0); out = []
    for p in poly:
        d = np.array(p) - c; r = np.linalg.norm(d)
        out.append(tuple(c + d * max(0.0, 1 - g / max(r, 1e-6))))
    return out

def clip(poly, a, b):         # keep the side of the line through a, b where (x - a) x (b - a) >= 0  (Sutherland-Hodgman, one half-plane)
    out = []
    n = len(poly)
    side = lambda p: (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])
    for i in range(n):
        p, q = poly[i], poly[(i + 1) % n]; sp_, sq = side(p), side(q)
        if sp_ >= 0: out.append(p)
        if (sp_ >= 0) != (sq >= 0):
            t = sp_ / (sp_ - sq); out.append((p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t))
    return out

def layout(F, cfg, tlo, thi):
    """Plates as lists of (key, polygon in (angle, t) with angle in radians, t in metres, shape fraction func)."""
    out = []; rnd = random.Random(F['name'] + str(cfg.get('w')))
    if cfg.get('shard'):
        t_ = tlo; seeds = []
        r0 = max(radius(F, (tlo + thi) / 2), 0.04); area = 2 * math.pi * r0 * (thi - tlo); n = int(area / 0.0030)
        for _ in range(n): seeds.append((rnd.random() * 2 * math.pi, tlo + rnd.random() * (thi - tlo)))
        S2 = [(a + k * 2 * math.pi, t) for k in (-1, 0, 1) for a, t in seeds]
        for idx, (a, t) in enumerate(seeds):
            r = max(radius(F, t), 0.03); sc = lambda aa, tt, r=r: (aa * r, tt)
            poly = [(a * r - 0.3, t - 0.3), (a * r + 0.3, t - 0.3), (a * r + 0.3, t + 0.3), (a * r - 0.3, t + 0.3)]
            me = (a * r, t)
            for (a2, t2) in S2:
                if (a2, t2) == (a, t) and True: continue
                o = (a2 * r, t2)
                if (o[0] - me[0]) ** 2 + (o[1] - me[1]) ** 2 > 0.05 ** 2: continue
                mid = ((me[0] + o[0]) / 2, (me[1] + o[1]) / 2); dx, dy = o[0] - me[0], o[1] - me[1]
                # keep the side of the bisector that contains `me`
                p1 = (mid[0] - dy, mid[1] + dx); p2 = (mid[0] + dy, mid[1] - dx)
                s1 = (p2[0] - p1[0]) * (me[1] - p1[1]) - (p2[1] - p1[1]) * (me[0] - p1[0])
                poly = clip(poly, p1, p2) if s1 >= 0 else clip(poly, p2, p1)
                if len(poly) < 3: break
            if len(poly) >= 3: out.append(((idx, 0), [(x / r, y) for x, y in poly], lambda u, v: 0))
        return out
    i = 0; t = tlo
    while t < thi:
        r = max(radius(F, t + cfg['Hh'] / 2), 0.03)
        if os.environ.get('DEBUG') and F['name'] == os.environ.get('DEBUG'): print('   row', i, round(t, 3), 'r', round(r, 3), flush=True)
        n = cfg.get('ncell') or max(3, round(2 * math.pi * r / cfg['w'])); dth = 2 * math.pi / n
        off = cfg['off'] * (i % 2)
        for j in range(n):
            for si, shape in enumerate(cfg['shapes']):
                poly = [((j + off + u) * dth, t + v * cfg['Hh']) for u, v in shape]
                out.append(((i, j * 2 + si), poly, None))
        t += cfg['Hh'] * cfg['step']; i += 1
    return out

def tess(poly3, k):        # fan from the centroid, every triangle split k times; returns [(u,v) triples] in polygon-local fractions: list of triangles of (x,y)
    c = np.mean(poly3, axis=0); tris = []
    for i in range(len(poly3)):
        a, b = np.array(poly3[i]), np.array(poly3[(i + 1) % len(poly3)])
        for p in range(k):
            for q in range(k - p):
                f = lambda x, y: c + (a - c) * (x / k) + (b - c) * (y / k)
                tris.append((f(p, q), f(p + 1, q), f(p, q + 1)))
                if q < k - p - 1: tris.append((f(p + 1, q), f(p + 1, q + 1), f(p, q + 1)))
    return tris

def drape(F, th, t):
    return hit(F['o'] + F['a'] * t, radial(F, th))

DROP = {}
ACC = {}
def build(style):
    cfg = S[style]; rows = []; ncell = 0; import time; t0 = time.time()
    for F in FRAMES:
        if F['name'] == 'torso': tlo, thi = -0.2, 0.55
        elif F['name'].startswith('arm'): tlo, thi = 0.0, F['L'] - 0.03
        else: tlo, thi = -0.02, F['L'] - 0.02
        torso = F['name'] == 'torso'
        for key, poly, _ in layout(F, cfg, tlo, thi):
            cen = np.mean(poly, axis=0); r = max(radius(F, cen[1]), 0.03)
            met = [(a * r, t) for a, t in poly]
            met = shrink(met, cfg['gap'])
            if len(met) < 3: continue
            xs = [m[0] for m in met]; ys = [m[1] for m in met]
            k = max(1, int(math.ceil(max(max(xs) - min(xs), max(ys) - min(ys)) / (SPACING * (1.8 if style in ('armour', 'slats', 'shard') else 1.0)))))
            tris = tess(met, k)
            hits = {}; ok = True; vs = []
            fam = None
            for tri in tris:
                tv = []
                for (xm, tm) in tri:
                    kk = (round(xm / 0.0008), round(tm / 0.0008))
                    if kk not in hits:
                        h = drape(F, xm / r, tm)
                        hits[kk] = h
                    h = hits[kk]
                    if h is None: ok = False; DROP['none'] = DROP.get('none', 0) + 1; break
                    if FAMILY.get(region_of(h[0])) != F['name']: ok = False; DROP['fam' + F['name'] + region_of(h[0])] = DROP.get('fam' + F['name'] + region_of(h[0]), 0) + 1; break
                    if not gap_ok(h[0]): ok = False; DROP['gap'] = DROP.get('gap', 0) + 1; break
                    tv.append((kk, xm, tm))
                if not ok: break
                vs.append(tv)
            if not ok: continue
            cen3 = np.mean([hits[kk][0] for tv in vs for kk, _, _ in tv], axis=0)
            reg = REGIONS.index(region_of(cen3)); ou, ov = H(*key, 1), H(*key, 2)
            tmin, tmax = min(ys), max(ys); span = max(tmax - tmin, 1e-4)
            kind = cfg['accent'](*key); relief = cfg.get('relief', 0.0) * (1 if (key[0] + key[1]) % 2 else 0)
            def lifted(kk, tm):
                p, n, _ = hits[kk]; fr = (tm - tmin) / span; fr = (1 - fr) if (torso or cfg.get('point') is None and False) else fr
                if cfg.get('point') and not torso: fr = 1 - fr
                return p + n * (cfg['lift'] + cfg['tilt'] * fr + relief), n
            def emit(p, n, kk, xm, tm):
                _, i, dist = KD.find(Vector(p)); ws = [(SI[i][q], SW[i][q]) for q in range(4) if SW[i][q]]
                rows.append((tuple(p), tuple(n), (xm / TEX + ou, tm / TEX + ov), [(BN[b], w / 255.0) for b, w in ws], kind, reg, dist))
            for tv in vs:                                    # top face
                pts = [lifted(kk, tm) for kk, xm, tm in tv]
                e1 = pts[1][0] - pts[0][0]; e2 = pts[2][0] - pts[0][0]; fnorm = np.cross(e1, e2)
                order = [0, 1, 2] if fnorm @ pts[0][1] >= 0 else [0, 2, 1]
                for q in order: emit(pts[q][0], pts[q][1], tv[q][0], tv[q][1], tv[q][2])
            # skirt: boundary edges of the polygon (edges used once), dropped by the plate thickness
            edges = {}
            for tv in vs:
                for a, b in ((0, 1), (1, 2), (2, 0)):
                    ka, kb = tv[a][0], tv[b][0]; e = (min(ka, kb), max(ka, kb)); edges.setdefault(e, []).append((tv[a], tv[b]))
            for e, lst in edges.items():
                if len(lst) != 1: continue
                (ka, xa, ta), (kb, xb, tb) = lst[0]
                pa, na = lifted(ka, ta); pb, nb = lifted(kb, tb); da = pa - na * cfg['th']; db = pb - nb * cfg['th']
                out_ = ((pa + pb) / 2 - cen3); fq = np.cross(pb - pa, da - pa)
                quad = [(pa, na, ka, xa, ta), (pb, nb, kb, xb, tb), (db, nb, kb, xb, tb), (da, na, ka, xa, ta)]
                if fq @ out_ < 0: quad = quad[::-1]
                fl = np.cross(quad[1][0] - quad[0][0], quad[2][0] - quad[0][0]); fl = fl / max(np.linalg.norm(fl), 1e-12)
                for tri in ((0, 1, 2), (0, 2, 3)):
                    for q in tri:
                        p, n, kk, xm, tm = quad[q]; emit(p, fl, kk, xm, tm)
            ncell += 1
            if os.environ.get('DEBUG') == F['name']: ACC[key[0]] = ACC.get(key[0], 0) + 1
        print('  acc', sorted(ACC.items()) if os.environ.get('DEBUG') else '', flush=True) if F['name']==os.environ.get('DEBUG') else None; print('  drops', DROP, flush=True); print('  frame', F['name'], 'cells', ncell, round(time.time() - t0, 1), flush=True)
    return rows, ncell

def write(style, rows):
    names, bidx = [], {}
    def bi(n):
        if n not in bidx: bidx[n] = len(names); names.append(n)
        return bidx[n]
    N = len(rows)
    pos = np.array([r[0] for r in rows], np.float32); nrm = np.array([r[1] for r in rows], np.float32); uv = np.array([r[2] for r in rows], np.float32)
    si = np.zeros((N, 4), np.uint8); sw = np.zeros((N, 4), np.uint8)
    for i, r in enumerate(rows):
        for k, (b, w) in enumerate(r[3][:4]): si[i, k] = bi(b); sw[i, k] = int(round(w * 255))
        if sw[i].sum() == 0: sw[i, 0] = 255
    kind = np.array([r[4] for r in rows], np.uint8); reg = np.array([r[5] for r in rows], np.uint8); dist = np.array([r[6] for r in rows], np.float32)
    key = np.concatenate([np.round(pos * 20000).astype(np.int32), np.round(nrm * 60).astype(np.int32), np.round(uv * 500).astype(np.int32), np.round(dist * 2000).astype(np.int32)[:, None], si.astype(np.int32), sw.astype(np.int32), kind[:, None].astype(np.int32), reg[:, None].astype(np.int32)], axis=1)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.reshape(-1)
    pos, nrm, uv, si, sw, kind, reg, dist = pos[first], nrm[first], uv[first], si[first], sw[first], kind[first], reg[first], dist[first]
    tri = inv.reshape(-1, 3).astype(np.uint32)
    e = np.maximum.reduce([np.linalg.norm(pos[tri[:, 0]] - pos[tri[:, 1]], axis=1), np.linalg.norm(pos[tri[:, 1]] - pos[tri[:, 2]], axis=1), np.linalg.norm(pos[tri[:, 2]] - pos[tri[:, 0]], axis=1)])
    far = np.maximum.reduce([dist[tri[:, 0]], dist[tri[:, 1]], dist[tri[:, 2]]])
    tri = tri[(e < 0.12) & (far < 0.05)]     # nothing sits more than 5 cm off the body: that is a spike
    #     # spikes and webs between legs: no plate triangle is longer than 12 cm
    tr = reg[tri[:, 0]]; order = np.argsort(tr, kind='stable'); tri, tr = tri[order], tr[order]
    ranges = {}
    for ri, name in enumerate(REGIONS):
        idx = np.where(tr == ri)[0]; ranges[name] = [int(idx[0]) * 3, int(len(idx)) * 3] if len(idx) else [0, 0]
    nrm = (nrm / np.maximum(np.linalg.norm(nrm, axis=1, keepdims=True), 1e-6)).astype(np.float32)
    out = b''; off = {}
    def put(k, a):
        nonlocal out
        out += b'\0' * ((-len(out)) % 4); off[k] = len(out); out += a.tobytes()
    put('pos', pos); put('nrm', nrm); put('si', si); put('sw', sw); put('kind', kind); put('idx', tri.reshape(-1)); put('uv', uv)
    open('%s/chassis-%s.bin' % (OUT, style), 'wb').write(out)
    open('%s/chassis-%s.json' % (OUT, style), 'w').write(json.dumps(dict(version=1, verts=int(len(pos)), indices=int(tri.size), bones=names, ranges=ranges, off=off)))
    return len(pos), len(tri), len(out)

for st in ONLY:
    rows, n = build(st); v, t, b = write(st, rows)
    print('STYLE', st, 'cells', n, 'verts', v, 'tris', t, 'bytes', b, flush=True)
