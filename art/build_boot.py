"""One detailed boot for every character, built from the character pack's own foot and lower leg (numpy only, no Blender needed).
   python art/build_boot.py            writes public/fly/people/private/boot-<build>.json + .bin
The boot is a thick shell offset from the suit surface (flared sole, toe cap, heel counter, padded collar, cuff, stitched grooves) plus separate parts:
eyelets, criss-cross laces, two buckled straps, pull tab, rivets, a light strip along the welt and a tread pattern.  kind: 0 upper, 1 metal trim, 2 sole, 3 straps and laces, 4 light."""
import json, math, sys, os
import numpy as np

OUT = r'D:\Claude\gmd\public\fly\people\private'
YTOP = 0.36
TEX = 0.20

def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
gauss = lambda x, s: np.exp(-0.5 * (x / s) ** 2)

def load(g):
    m = json.load(open(f'{OUT}\\{g}.json')); blob = open(f'{OUT}\\{g}.bin', 'rb').read()
    p = [q for q in m['parts'] if q['id'] == 'suit'][0]; n = p['verts']
    P = np.frombuffer(blob, np.float32, n * 3, p['pos']).reshape(-1, 3).astype(np.float64)
    I = np.frombuffer(blob, np.uint16, p['indices'], p['idx']).reshape(-1, 3).astype(np.int64)
    SI = np.frombuffer(blob, np.uint8, n * 4, p['si']).reshape(-1, 4); SW = np.frombuffer(blob, np.uint8, n * 4, p['sw']).reshape(-1, 4)
    return P, I, SI, SW, [b['name'] for b in m['bones']]

def vnormals(P, I):
    fn = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]); N = np.zeros_like(P)
    for k in range(3): np.add.at(N, I[:, k], fn)
    return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)

def subdivide(P, I, N):
    mid = {}; Pn = list(P); Nn = list(N); T = []
    def m(a, b):
        k = (min(a, b), max(a, b))
        if k not in mid:
            mid[k] = len(Pn); Pn.append((P[a] + P[b]) / 2); v = N[a] + N[b]; Nn.append(v / max(np.linalg.norm(v), 1e-12))
        return mid[k]
    for a, b, c in I:
        ab, bc, ca = m(a, b), m(b, c), m(c, a); T += [(a, ab, ca), (ab, b, bc), (ca, bc, c), (ab, bc, ca)]
    return np.array(Pn), np.array(T), np.array(Nn)

def rim(z): return np.clip(0.318 - 0.72 * (np.asarray(z) + 0.012), 0.245, 0.362)

def shell(P0, I0, side):
    N0 = vnormals(P0, I0)
    keep = (P0[:, 1] < YTOP + 0.01) & (side * P0[:, 0] > 0.0)
    tris = I0[keep[I0].all(1)]
    used = np.unique(tris); remap = -np.ones(len(P0), np.int64); remap[used] = np.arange(len(used))
    P, T, N = subdivide(P0[used], remap[tris], N0[used]); src = np.concatenate([used, -np.ones(len(P) - len(used), np.int64)])
    x, y, z = P[:, 0], P[:, 1], P[:, 2]; xc = np.mean(P0[(side * P0[:, 0] > 0.02) & (P0[:, 1] < 0.2)][:, 0])
    o = np.full(len(P), 0.0045)
    sole = smooth(0.13, 0.10, y) * (z > -0.085)
    o += 0.006 * sole
    tc = smooth(0.072, 0.09, z) * smooth(0.12, 0.14, y); o += 0.0035 * tc
    hc = smooth(0.005, -0.012, z) * smooth(0.30, 0.24, y) * (y > 0.13); o += 0.003 * hc
    o -= 0.0022 * gauss(z - 0.0825, 0.0035) * (y > 0.125)
    o -= 0.0026 * gauss(y - 0.138, 0.003) * (z > -0.07)
    wt = smooth(0.035, 0.085, z) * (y < 0.2); o += 0.014 * wt
    # raised armour panels: a shin plate down the front, ankle guards on both sides, a heel cap
    front = smooth(0.2, 0.5, N[:, 2]); outerm = smooth(0.4, 0.7, side * N[:, 0])
    shin = smooth(0.0185, 0.014, np.abs(x - xc)) * front * smooth(0.18, 0.21, y) * smooth(0.0, 0.01, rim(z) - y)
    ankle = outerm * smooth(0.11, 0.135, y) * smooth(0.3, 0.26, y) * smooth(-0.035, -0.02, z) * smooth(0.055, 0.04, z)
    heel = smooth(-0.015, -0.035, z) * smooth(0.2, 0.14, y) * smooth(0.1, 0.13, y)
    mask = np.maximum.reduce([shin, ankle, heel]); o += 0.0016 * mask
    Q = P + N * o[:, None]; Q[:, 1] -= 0.017 * sole
    for _ in range(2):                                        # a little smoothing so the grooves and the flare read as moulded
        acc = np.zeros_like(Q); cnt = np.zeros(len(Q))
        for a, b in ((0, 1), (1, 2), (2, 0)): np.add.at(acc, T[:, a], Q[T[:, b]]); np.add.at(cnt, T[:, a], 1); np.add.at(acc, T[:, b], Q[T[:, a]]); np.add.at(cnt, T[:, b], 1)
        Q = Q * 0.6 + (acc / np.maximum(cnt, 1)[:, None]) * 0.4
    # the pack's foot has separate toes: from the ball of the foot forward, every vertex is projected onto one smooth toe box (a lofted super-ellipse)
    Pf = P0[(side * P0[:, 0] > 0.02) & (P0[:, 1] < 0.2) & (P0[:, 2] > 0.04)]
    zs = np.arange(0.06, 0.195, 0.004); prof = []
    for zk in zs:
        m = np.abs(Pf[:, 2] - zk) < 0.009
        prof.append([Pf[m, 0].min(), Pf[m, 0].max(), Pf[m, 1].min(), Pf[m, 1].max()] if m.sum() > 2 else prof[-1] if prof else [xc - 0.03, xc + 0.03, 0.09, 0.14])
    prof = np.array(prof)
    for _ in range(4): prof[1:-1] = (prof[:-2] + prof[1:-1] * 2 + prof[2:]) / 4
    for k in range(len(zs)): prof[k, 3] = max(prof[k, 3], prof[k, 2] + 0.03)
    def sec(zq):
        i = [np.interp(zq, zs, prof[:, c]) for c in range(4)]
        cx = (i[0] + i[1]) / 2; a = (i[1] - i[0]) / 2 + 0.0075
        ylo = i[2] - 0.0075 - 0.017 + 0.014 * smooth(0.12, 0.18, zq); yhi = i[3] + 0.010; cy = (ylo + yhi) / 2; bb = (yhi - ylo) / 2
        tip = np.sqrt(np.maximum(0.0, 1 - ((zq - 0.158) / 0.026) ** 2)) if zq > 0.158 else 1.0
        return cx, cy, a * tip, bb * tip
    w2 = smooth(0.062, 0.088, Q[:, 2])
    for v in np.where(w2 > 0)[0]:
        cx, cy, a_, b_ = sec(min(Q[v, 2], 0.19))
        if a_ < 1e-4 or b_ < 1e-4: continue
        ang = math.atan2((Q[v, 1] - cy) / b_, (Q[v, 0] - cx) / a_); c_, s_ = math.cos(ang), math.sin(ang)
        pw = 2.0 / (3.0 if s_ > 0 else 6.0)
        tx = cx + a_ * np.sign(c_) * abs(c_) ** pw; ty = cy + b_ * np.sign(s_) * abs(s_) ** pw
        Q[v, 0] = Q[v, 0] * (1 - w2[v]) + tx * w2[v]; Q[v, 1] = Q[v, 1] * (1 - w2[v]) + ty * w2[v]
    tc = smooth(0.086, 0.092, Q[:, 2]) * smooth(0.112, 0.124, Q[:, 1]); Q += vnormals(Q, T) * (0.0022 * tc)[:, None]
    # the top edge is cut exactly along a slanted plane (high at the back, low at the front), triangle by triangle
    att = np.stack([y, np.maximum(mask, tc)], 1); Qn = [tuple(q) for q in Q]; An = [tuple(a) for a in att]; Tn = []; rimpts = []
    f = [Q[i, 1] - rim(Q[i, 2]) for i in range(len(Q))]
    def cut(i, j):
        t = f[i] / (f[i] - f[j]); q = Q[i] + (Q[j] - Q[i]) * t; a = att[i] + (att[j] - att[i]) * t
        Qn.append(tuple(q)); An.append(tuple(a)); rimpts.append(q); return len(Qn) - 1
    for tri in T:
        d = [f[k] <= 0 for k in tri]
        if all(d): Tn.append(tuple(tri)); continue
        if not any(d): continue
        poly = []
        for k in range(3):
            a, b = tri[k], tri[(k + 1) % 3]
            if f[a] <= 0: poly.append(a)
            if (f[a] <= 0) != (f[b] <= 0): poly.append(cut(a, b))
        for k in range(1, len(poly) - 1): Tn.append((poly[0], poly[k], poly[k + 1]))
    Q = np.array(Qn); att = np.array(An); T = Tn; Qn = list(map(tuple, Q)); An = list(map(tuple, att))
    # the sole is split from the upper exactly along one line of the foot (original height 0.108): a straight seam, whatever the mesh does
    f2 = att[:, 0] - 0.108; soleT = []; upperT = []; seam = []
    def cut2(i, j):
        t = f2[i] / (f2[i] - f2[j]); q = Q[i] + (Q[j] - Q[i]) * t; a = att[i] + (att[j] - att[i]) * t
        Qn.append(tuple(q)); An.append(tuple(a)); seam.append(q); return len(Qn) - 1
    for tri in T:
        sgn = [f2[k] <= 0 for k in tri]
        if all(sgn): soleT.append(tuple(tri)); continue
        if not any(sgn): upperT.append(tuple(tri)); continue
        lo, up = [], []
        for k in range(3):
            a, b = tri[k], tri[(k + 1) % 3]
            (lo if f2[a] <= 0 else up).append(a)
            if (f2[a] <= 0) != (f2[b] <= 0): c = cut2(a, b); lo.append(c); up.append(c)
        for k in range(1, len(lo) - 1): soleT.append((lo[0], lo[k], lo[k + 1]))
        for k in range(1, len(up) - 1): upperT.append((up[0], up[k], up[k + 1]))
    Qn = np.array(Qn); An = np.array(An)
    # the front of the upper beyond z = 0.092 becomes an armoured toe cap (its own colour), split exactly along that plane
    f3 = Qn[:, 2] - 0.092; Qm = list(map(tuple, Qn)); rear = []; cap = []
    def cut3(i, j):
        t = f3[i] / (f3[i] - f3[j]); q = Qn[i] + (Qn[j] - Qn[i]) * t; Qm.append(tuple(q)); return len(Qm) - 1
    for tri in upperT:
        sg = [f3[k] <= 0 for k in tri]
        if all(sg): rear.append(tuple(tri)); continue
        if not any(sg): cap.append(tuple(tri)); continue
        lo, hi = [], []
        for k in range(3):
            a, b = tri[k], tri[(k + 1) % 3]
            (lo if f3[a] <= 0 else hi).append(a)
            if (f3[a] <= 0) != (f3[b] <= 0): c = cut3(a, b); lo.append(c); hi.append(c)
        for k in range(1, len(lo) - 1): rear.append((lo[0], lo[k], lo[k + 1]))
        for k in range(1, len(hi) - 1): cap.append((hi[0], hi[k], hi[k + 1]))
    return np.array(Qm), np.array(rear), np.array(cap), np.array(soleT), P, xc, rimpts, seam

class Out:
    def __init__(self): self.pos = []; self.nrm = []; self.uv = []; self.kind = []
    def tri(self, a, b, c, kind, na=None, nb=None, nc=None, flip_to=None):
        a, b, c = map(np.asarray, (a, b, c)); n = np.cross(b - a, c - a); ln = np.linalg.norm(n)
        if ln < 1e-14: return
        n = n / ln
        if flip_to is not None and n @ flip_to < 0: b, c = c, b; n = -n; nb, nc = nc, nb
        for p, nn in ((a, na), (b, nb), (c, nc)):
            nn = n if nn is None else nn
            self.pos.append(p); self.nrm.append(nn); self.kind.append(kind)
            ax = np.abs(nn).argmax(); self.uv.append((p[2] / TEX, p[1] / TEX) if ax == 0 else (p[0] / TEX, p[2] / TEX) if ax == 1 else (p[0] / TEX, p[1] / TEX))
    def box(self, c, ex, ey, ez, h, kind):             # centre, three orthonormal axes, half sizes
        c = np.asarray(c); ex, ey, ez = map(np.asarray, (ex, ey, ez)); hx, hy, hz = h
        for ax, hh, o1, o2, h1, h2 in ((ex, hx, ey, ez, hy, hz), (ey, hy, ex, ez, hx, hz), (ez, hz, ex, ey, hx, hy)):
            for s in (1, -1):
                ctr = c + ax * hh * s; q = [ctr + o1 * h1 * a + o2 * h2 * b for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
                self.tri(q[0], q[1], q[2], kind, flip_to=ax * s); self.tri(q[0], q[2], q[3], kind, flip_to=ax * s)
    def cyl(self, p0, p1, r, kind, seg=10, caps=True):
        p0, p1 = np.asarray(p0), np.asarray(p1); a = p1 - p0; L = np.linalg.norm(a)
        if L < 1e-9: return
        a = a / L; u = np.cross(a, [0.3, 1.0, 0.2]); u = u / np.linalg.norm(u); v = np.cross(a, u)
        ring = lambda p, i: p + (u * math.cos(2 * math.pi * i / seg) + v * math.sin(2 * math.pi * i / seg)) * r
        for i in range(seg):
            q = [ring(p0, i), ring(p0, i + 1), ring(p1, i + 1), ring(p1, i)]; ni = lambda k: (u * math.cos(2 * math.pi * k / seg) + v * math.sin(2 * math.pi * k / seg))
            self.tri(q[0], q[1], q[2], kind, ni(i), ni(i + 1), ni(i + 1)); self.tri(q[0], q[2], q[3], kind, ni(i), ni(i + 1), ni(i))
            if caps: self.tri(p0, ring(p0, i + 1), ring(p0, i), kind, -a, -a, -a); self.tri(p1, ring(p1, i), ring(p1, i + 1), kind, a, a, a)
    def tube(self, pts, r, kind, seg=6, closed=False):
        n = len(pts)
        for i in range(n if closed else n - 1): self.cyl(pts[i], pts[(i + 1) % n], r, kind, seg, caps=False)

def ray(Q, T, o, d):
    o, d = np.asarray(o, float), np.asarray(d, float); a, b, c = Q[T[:, 0]], Q[T[:, 1]], Q[T[:, 2]]
    e1, e2 = b - a, c - a; pv = np.cross(d, e2); det = (e1 * pv).sum(1); ok = np.abs(det) > 1e-14; inv = np.where(ok, 1 / np.where(ok, det, 1), 0)
    tv = o - a; u = (tv * pv).sum(1) * inv; qv = np.cross(tv, e1); v = (qv * d).sum(1) * inv; t = (e2 * qv).sum(1) * inv
    m = ok & (u >= 0) & (v >= 0) & (u + v <= 1) & (t > 0)
    if not m.any(): return None
    i = np.where(m)[0][t[m].argmin()]; n = np.cross(e1[i], e2[i]); n /= np.linalg.norm(n); return o + d * t[i], n

def details(out, Q, T, side, xc, soleY, y0, rimpts, seam):
    up = np.array([0, 1.0, 0])
    # the rim: a metal collar along the slanted top edge, with a thin light strip just below it
    if len(rimpts) > 12:
        ring = np.array(rimpts); c = ring.mean(0); ring = ring[np.argsort(np.arctan2(ring[:, 2] - c[2], ring[:, 0] - c[0]))]
        keepi = [0] + [i for i in range(1, len(ring)) if np.linalg.norm(ring[i] - ring[i - 1]) > 0.004]
        ring = ring[keepi]
        out.tube(list(ring + up * 0.0008), 0.0042, 1, 8, closed=True)
        out.tube(list(ring - up * 0.0075), 0.0022, 4, 6, closed=True)
    # a light line up the back of the shaft and the heel
    pts = []
    for y in np.linspace(0.128, 0.33, 14):
        if y > rim(-0.06) - 0.012: break
        h = ray(Q, T, [xc, y, -0.4], [0, 0, 1])
        if h: pts.append(h[0] + h[1] * 0.0012)
    if len(pts) > 4: out.tube(pts, 0.0024, 4, 6)
    # a light line down the front of the shin plate
    pts = []
    for y in np.linspace(0.2, rim(0.02) - 0.012, 8):
        h = ray(Q, T, [xc, y, 0.4], [0, 0, -1])
        if h: pts.append(h[0] + h[1] * 0.0008)
    if len(pts) > 3: out.tube(pts, 0.002, 4, 6)
    # armour panels laid over the boot: rounded plates draped on the surface by rays, each with a skirt
    def panel(kind, origin, direction, hu, hv, eu, ev, lift=0.0034, th=0.0035, nu=10, nv=14, round_=0.45):
        eu, ev, d0 = np.asarray(eu, float), np.asarray(ev, float), np.asarray(direction, float)
        grid = {}
        for i in range(nu + 1):
            for j in range(nv + 1):
                a = 2 * i / nu - 1; b = 2 * j / nv - 1
                da = a * math.sqrt(max(0.0, 1 - b * b / 2)); db = b * math.sqrt(max(0.0, 1 - a * a / 2))
                u = (a * (1 - round_) + da * round_) * hu; v = (b * (1 - round_) + db * round_) * hv
                h = ray(Q, T, np.asarray(origin) + eu * u + ev * v, d0)
                if h is None: return
                grid[(i, j)] = (h[0] + h[1] * lift, h[1])
        for i in range(nu):
            for j in range(nv):
                q = [grid[(i, j)], grid[(i + 1, j)], grid[(i + 1, j + 1)], grid[(i, j + 1)]]; nn = sum(x[1] for x in q)
                out.tri(q[0][0], q[1][0], q[2][0], kind, q[0][1], q[1][1], q[2][1], flip_to=nn); out.tri(q[0][0], q[2][0], q[3][0], kind, q[0][1], q[2][1], q[3][1], flip_to=nn)
        edge = [(i, 0) for i in range(nu)] + [(nu, j) for j in range(nv)] + [(i, nv) for i in range(nu, 0, -1)] + [(0, j) for j in range(nv, 0, -1)]
        for k in range(len(edge)):
            a_, b_ = grid[edge[k]], grid[edge[(k + 1) % len(edge)]]
            pa, pb = a_[0], b_[0]; da, db = pa - a_[1] * th, pb - b_[1] * th
            quad = [pa, pb, db, da]; fl = np.cross(pb - pa, da - pa); cen = (pa + pb) / 2
            out.tri(quad[0], quad[1], quad[2], kind, flip_to=cen - (a_[0] + b_[0]) / 2 + a_[1] * 0 + (cen - np.array(origin)) * 1.0)
            out.tri(quad[0], quad[2], quad[3], kind, flip_to=cen - np.array(origin))
    xs = np.array([1.0, 0, 0]); zs = np.array([0, 0, 1.0])
    ytop = float(rim(0.02)) - 0.014
    panel(1, [xc, (0.2 + ytop) / 2, 0.4], [0, 0, -1], 0.021, (ytop - 0.2) / 2, xs, up)            # shin plate
    panel(1, [xc, 0.16, -0.4], [0, 0, 1], 0.026, 0.04, xs, up)                                    # heel cap
    # tread blocks on the underside (a grid projected onto the sole along its own normal)
    bottom = Q[Q[:, 1] < soleY + 0.012]
    if len(bottom) > 20:
        c = bottom.mean(0); u, s_, vt = np.linalg.svd(bottom - c); n = vt[2]
        if n[1] > 0: n = -n
        e1 = vt[0]; e2 = np.cross(n, e1)
        for i in np.arange(-0.15, 0.15, 0.022):
            for j in np.arange(-0.07, 0.07, 0.016):
                h = ray(Q, T, c + e1 * i + e2 * j - n * 0.05, n)
                if h and abs((h[0] - c) @ n) < 0.04 and h[1] @ n > 0.6:
                    p, nn = h; out.box(p + nn * 0.0016, e1, e2, nn, (0.007, 0.0045, 0.0017), 2)

def build_side(P0, I0, side, out):
    Q, TU, TC, TS, Porig, xc, rimpts, seam = shell(P0, I0, side)
    T = np.concatenate([TU, TC, TS]); N = vnormals(Q, T); soleY = float(Q[:, 1].min())
    for kk, TT in ((0, TU), (1, TC), (2, TS)):
        for t in TT: out.tri(Q[t[0]], Q[t[1]], Q[t[2]], kk, N[t[0]], N[t[1]], N[t[2]], flip_to=(N[t[0]] + N[t[1]] + N[t[2]]))
    details(out, Q, T, side, xc, soleY, None, rimpts, seam)

def write(g):
    P0, I0, SI, SW, BN = load(g); out = Out()
    for side in (1, -1): build_side(P0, I0, side, out)
    pos = np.array(out.pos, np.float32); nrm = np.array(out.nrm, np.float32); uv = np.array(out.uv, np.float32); kind = np.array(out.kind, np.uint8)
    # weights from the nearest suit vertex
    near = np.zeros(len(pos), np.int64)
    for s in range(0, len(pos), 4000):
        d = ((pos[s:s + 4000, None, :] - P0[None, :, :]) ** 2).sum(2); near[s:s + 4000] = d.argmin(1)
    si = SI[near].copy(); sw = SW[near].copy()
    names, bidx = [], {}
    for k in range(len(pos)):
        for q in range(4):
            b = BN[si[k, q]]
            if b not in bidx: bidx[b] = len(names); names.append(b)
            si[k, q] = bidx[b]
    # weld identical corners
    key = np.concatenate([np.round(pos * 20000).astype(np.int32), np.round(nrm * 60).astype(np.int32), np.round(uv * 500).astype(np.int32), kind[:, None].astype(np.int32)], axis=1)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.reshape(-1)
    pos, nrm, uv, si, sw, kind = pos[first], nrm[first], uv[first], si[first], sw[first], kind[first]
    tri = inv.reshape(-1, 3).astype(np.uint32); tk = kind[tri[:, 0]]
    grp = np.where(np.isin(tk, [0, 2]), 0, np.where(tk == 4, 2, 1)); order = np.argsort(grp, kind='stable'); tri, grp = tri[order], grp[order]; nm = int((grp == 0).sum()); nt = int((grp == 1).sum())
    nrm = (nrm / np.maximum(np.linalg.norm(nrm, axis=1, keepdims=True), 1e-6)).astype(np.float32)
    blob = b''; off = {}
    def put(k, a):
        nonlocal blob
        blob += b'\0' * ((-len(blob)) % 4); off[k] = len(blob); blob += a.tobytes()
    put('pos', pos); put('nrm', nrm); put('si', si); put('sw', sw); put('kind', kind); put('idx', tri.reshape(-1)); put('uv', uv)
    open(f'{OUT}\\boot-{g}.bin', 'wb').write(blob)
    open(f'{OUT}\\boot-{g}.json', 'w').write(json.dumps(dict(version=1, verts=int(len(pos)), indices=int(tri.size), bones=names, ranges={'main': [0, nm * 3], 'trim': [nm * 3, nt * 3], 'glow': [(nm + nt) * 3, (len(tri) - nm - nt) * 3]}, off=off)))
    print('BOOT', g, 'verts', len(pos), 'tris', len(tri), 'main', nm, 'bytes', len(blob), flush=True)

for g in (sys.argv[1:] or ['female', 'male']): write(g)
