"""Tileable PBR maps for the cyborg plates, made offline with numpy (no downloads).  Run:  python art/make_pbr.py [out folder]
Each finish writes <name>-albedo.png (sRGB), <name>-normal.png (tangent space, +Y up) and <name>-orm.png (R ambient occlusion, G roughness, B metalness).
The maps tile (every filter is periodic), so the game can repeat them over a limb with no seams; the plate colour tints the albedo at draw time."""
import numpy as np, sys, zlib, struct, os

OUT = sys.argv[1] if len(sys.argv) > 1 else r'D:\Claude\gmd\public\fly\people\private\tex\pbr'
N = 1024
os.makedirs(OUT, exist_ok=True)

def png(path, a):
    a = np.clip(a, 0, 1); a8 = (a * 255 + 0.5).astype(np.uint8)
    if a8.ndim == 2: a8 = a8[:, :, None]
    h, w, c = a8.shape; ct = {1: 0, 3: 2, 4: 6}[c]
    raw = b''.join(b'\0' + a8[y].tobytes() for y in range(h))
    def chunk(t, d): return struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    open(path, 'wb').write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, ct, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(raw, 6)) + chunk(b'IEND', b''))

def noise(seed, fx, fy, beta=1.6):
    """periodic noise with a power-law spectrum; fx, fy stretch the cutoff per axis (anisotropy)"""
    r = np.random.default_rng(seed); w = np.fft.fft2(r.standard_normal((N, N)))
    kx = np.fft.fftfreq(N)[None, :] * N; ky = np.fft.fftfreq(N)[:, None] * N
    k = np.sqrt((kx / fx) ** 2 + (ky / fy) ** 2) + 1e-6
    f = np.real(np.fft.ifft2(w / k ** beta)); f -= f.mean(); f /= f.std() + 1e-9
    return f
def norm01(a): a = a - a.min(); return a / (a.max() + 1e-9)
def blur(a, s):
    k = np.fft.fftfreq(N)[None, :] ** 2 + np.fft.fftfreq(N)[:, None] ** 2
    return np.real(np.fft.ifft2(np.fft.fft2(a) * np.exp(-k * (2 * np.pi * s) ** 2 / 2)))
def normal(h, strength):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 0.5 * strength; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 0.5 * strength
    n = np.stack([-dx, dy, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return n * 0.5 + 0.5
def cavity(h, amt=0.5): return np.clip(1 - amt * norm01(blur(h, 3) - h), 0, 1)
yy, xx = np.mgrid[0:N, 0:N] / N

def save(name, albedo, h, nstr, rough, metal, ao=None):
    ao = cavity(h) if ao is None else ao
    png(f'{OUT}/{name}-albedo.png', albedo); png(f'{OUT}/{name}-normal.png', normal(h, nstr))
    png(f'{OUT}/{name}-orm.png', np.stack([ao, np.clip(rough, 0.04, 1), np.clip(metal, 0, 1)], -1)); print('PBR', name, flush=True)

# brushed aluminium: long fine scratches along u, a few deeper gouges
b = noise(1, 0.35, 90, 1.0); h = 0.7 * b + 0.3 * noise(2, 8, 260, 0.8)
save('brushed', np.stack([0.80 + 0.03 * b, 0.82 + 0.03 * b, 0.85 + 0.03 * b], -1), h * 0.35, 5.0, 0.30 + 0.10 * norm01(b) - 0.05 * norm01(noise(3, 20, 4, 1.4)), np.ones((N, N)))

# carbon fibre: 2x2 twill, tows with fine fibre noise under a clear coat
u = (xx * 16) % 1; v = (yy * 16) % 1; ci = np.floor(xx * 16).astype(int); cj = np.floor(yy * 16).astype(int)
over = ((ci + cj) % 4 < 2); tow = np.where(over, np.sin(np.pi * v), np.sin(np.pi * u)) ** 0.6
fibre = np.where(over, noise(4, 2, 300, 0.7), noise(5, 300, 2, 0.7)) * 0.08
h = tow * 0.5 + fibre
save('carbon', np.stack([0.025 + 0.02 * tow + 0.01 * fibre] * 3, -1), h, 4.0, 0.16 + 0.12 * (1 - tow) + 0.03 * fibre, np.zeros((N, N)), ao=np.clip(0.55 + 0.45 * tow, 0, 1))

# forged steel: hammered dents, scale and pits
d = noise(6, 14, 14, 1.2); dn = np.clip(d, -3, 3); pits = np.maximum(noise(7, 150, 150, 0.4) - 1.6, 0)
h = 0.6 * norm01(blur(dn, 0.004)) + 0.4 * norm01(noise(8, 60, 60, 1.0)) - pits * 0.3
save('forged', np.stack([0.66 + 0.06 * d, 0.67 + 0.06 * d, 0.70 + 0.06 * d], -1), h * 0.5, 7.0, 0.52 + 0.14 * norm01(d) + pits * 0.2, np.full((N, N), 0.96))

# ceramic: glossy, near-white, faint speckle and micro pits
sp = noise(9, 220, 220, 0.3); pit = np.maximum(noise(10, 180, 180, 0.3) - 2.2, 0)
save('ceramic', np.stack([0.90 + 0.015 * sp, 0.90 + 0.015 * sp, 0.88 + 0.015 * sp], -1), -pit * 0.25 + 0.03 * noise(11, 12, 12, 1.2), 3.0, 0.11 + 0.1 * norm01(noise(12, 10, 10, 1.4)) + pit * 0.6, np.zeros((N, N)))

# bead-blasted anodised alloy: isotropic fine grain, soft wear
g = noise(13, 400, 400, 0.2); w = noise(14, 6, 6, 1.6)
save('anodised', np.stack([0.66 + 0.02 * g, 0.68 + 0.02 * g, 0.72 + 0.02 * g], -1) * (0.92 + 0.08 * norm01(w))[..., None], 0.5 * g * 0.1, 6.0, 0.42 + 0.06 * g + 0.10 * norm01(w), np.full((N, N), 0.93))

# titanium: circular swirl scratches and a heat-tint wander in the albedo
rr = np.sqrt((xx - 0.5) ** 2 + (yy - 0.5) ** 2); sw = noise(15, 6, 6, 1.3)
cs = np.sin((rr * 380) + 5 * sw) * 0.5 + 0.5; sc = noise(16, 200, 200, 0.6); tint = norm01(noise(17, 3, 3, 1.8))
save('titanium', np.stack([0.80 + 0.06 * tint, 0.78 + 0.02 * tint, 0.74 - 0.05 * tint], -1) * (0.92 + 0.08 * cs)[..., None], (0.5 * cs + 0.5 * sc * 0.2) * 0.3, 4.0, 0.30 + 0.12 * cs * norm01(sc) + 0.05 * tint, np.full((N, N), 0.97))

# leather: ridged grain network with creases, satin
g1 = 1 - np.abs(noise(21, 70, 70, 0.9)) / 2.5; g2 = 1 - np.abs(noise(22, 180, 180, 0.7)) / 2.5; gr = np.clip(0.6 * g1 + 0.4 * g2, 0, 1); cr = norm01(noise(23, 5, 5, 1.6))
save('leather', np.stack([0.86 + 0.06 * (gr - 0.7) - 0.04 * cr] * 3, -1), gr * 0.5, 4.5, 0.42 + 0.22 * (1 - gr) + 0.06 * cr, np.zeros((N, N)), ao=np.clip(0.7 + 0.3 * gr, 0, 1))

# rubber: dull, fine micro-grain, slight sheen on the high points
mg = noise(24, 320, 320, 0.3); mb = noise(25, 10, 10, 1.5)
save('rubber', np.stack([0.80 + 0.03 * mg + 0.02 * mb] * 3, -1), 0.4 * mg * 0.1 + 0.02 * mb, 3.0, 0.78 + 0.08 * mg, np.zeros((N, N)))

# suede: soft nap, very rough, light and dark flecks along a drifting direction
nap = noise(26, 260, 40, 0.5); nap2 = noise(27, 40, 260, 0.5); fl = norm01(noise(28, 120, 120, 0.6))
save('suede', np.stack([0.84 + 0.08 * nap * 0.5 + 0.05 * (fl - 0.5)] * 3, -1), 0.5 * (nap + nap2) * 0.1, 2.5, 0.93 + 0.05 * fl, np.zeros((N, N)))

# skin: the same ingredients as the anatomy studio's own skin shader (art direction, not its picture): broad patches, warm blotches, speckle, a few moles,
# pores that differ in size, a crazed net of tiny creases, soft unevenness. A tileable luminance/tint map (mean about 1, so the skin colour sets the tone), a normal map and ORM.
def cellular(seed, g, jitter=1.0, edge=False):
    r = np.random.default_rng(seed); px = r.random((g, g)); py = r.random((g, g)); sz = r.random((g, g))
    ys, xs = np.mgrid[0:N, 0:N] / N * g; best = np.full((N, N), 9.0); second = np.full((N, N), 9.0); sizes = np.zeros((N, N))
    gx, gy = np.floor(xs).astype(int), np.floor(ys).astype(int)
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            cx, cy = (gx + dx) % g, (gy + dy) % g
            ex = gx + dx + 0.5 + (px[cy, cx] - 0.5) * jitter; ey = gy + dy + 0.5 + (py[cy, cx] - 0.5) * jitter
            d = np.hypot(xs - ex, ys - ey)
            upd = d < best; second = np.where(upd, best, np.minimum(second, d)); sizes = np.where(upd, sz[cy, cx], sizes); best = np.where(upd, d, best)
    return (second - best, sizes) if edge else (best, sizes)
def rmp(x, lo, hi): t = np.clip((x - lo) / (hi - lo), 0, 1); return t * t * (3 - 2 * t)
d1, s1 = cellular(31, 150); fine = rmp(d1, 0.0, 0.16 + 0.1 * s1); fine_pit = (1 - fine) * (s1 < 0.8)
d2, s2 = cellular(32, 90); big_pit = (1 - rmp(d2, 0.0, 0.2 + 0.12 * s2)) * (s2 < 0.6)
net1, _ = cellular(33, 56, 1.0, True); net2, _ = cellular(34, 120, 1.0, True)
creases = 0.55 * rmp(net1, 0, 0.12) + 0.45 * rmp(net2, 0, 0.15)
pit = np.maximum(fine_pit, 0.7 * big_pit)
soft = norm01(noise(35, 8, 8, 1.4)); soft2 = norm01(noise(36, 30, 30, 1.2))
hgt = 0.45 * creases + 0.7 * (1 - pit) * 0.5 + 0.25 * soft2 * 0.3 + 0.2 * soft
patch = norm01(noise(37, 5, 5, 1.7)); blot = norm01(noise(38, 14, 14, 1.4)); spk = norm01(noise(39, 90, 90, 0.7)); pale = norm01(noise(40, 150, 150, 0.7))
moles = (1 - rmp(cellular(41, 20)[0], 0.02, 0.07)) * (noise(42, 6, 6, 1.0) > 1.2)
lum = 1 + 0.05 * (patch - 0.5) - 0.08 * rmp(spk, 0.6, 0.85) + 0.05 * rmp(pale, 0.65, 0.9) - 0.1 * pit - 0.03 * (1 - creases) - 0.35 * moles
alb = np.stack([lum * (1 + 0.035 * (blot - 0.5)), lum * (1 - 0.02 * (blot - 0.5)), lum * (1 - 0.05 * (blot - 0.5))], -1) * 0.93
png(f'{OUT}/skin-albedo.png', np.clip(alb, 0, 1)); png(f'{OUT}/skin-normal.png', normal(hgt, 5.5))
png(f'{OUT}/skin-orm.png', np.stack([np.clip(1 - 0.5 * pit - 0.1 * (1 - creases), 0, 1), np.clip(0.46 + 0.06 * (soft - 0.5) + 0.12 * pit, 0, 1), np.zeros((N, N))], -1)); print('PBR skin', flush=True)
