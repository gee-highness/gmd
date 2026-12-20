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


def tile(f, n): return (f * n) % 1.0
yy, xx = np.mgrid[0:N, 0:N] / N
# cotton: plain weave, fine, slightly fuzzy
th = 90; u = np.sin(2 * np.pi * xx * th) * 0.5 + 0.5; v = np.sin(2 * np.pi * yy * th) * 0.5 + 0.5; chk = (np.floor(xx * th) + np.floor(yy * th)) % 2
h = np.where(chk == 0, u, v) * 0.5 + 0.15 * noise(51, 200, 200, 0.5); fz = noise(52, 140, 140, 0.4)
save('cotton', np.stack([0.90 + 0.03 * fz] * 3, -1), h * 0.5, 3.5, 0.86 + 0.04 * fz, np.zeros((N, N)))
# denim: diagonal twill, warp threads darker than the weft, streaky fading
tw = 120; d = ((xx + yy) * tw) % 1.0; warp = np.sin(2 * np.pi * xx * tw) * 0.5 + 0.5; twill = np.sin(2 * np.pi * (xx * tw + yy * tw * 0.5)) * 0.5 + 0.5
fade = norm01(noise(53, 5, 5, 1.6)); streak = noise(54, 4, 120, 0.6)
h = 0.6 * twill + 0.25 * warp + 0.15 * noise(55, 220, 220, 0.4)
dm = 0.62 + 0.22 * twill - 0.08 * warp + 0.12 * (fade - 0.5) + 0.03 * streak
save('denim', np.stack([dm, dm * 1.01, dm * 1.04], -1), h * 0.6, 5.0, 0.8 + 0.1 * fade, np.zeros((N, N)))
# knit (jersey): columns of V stitches
cx = 70; cy = 90; fx = (xx * cx) % 1.0; fy = (yy * cy) % 1.0
vv = np.abs(fx - 0.5) * 2; leg = np.clip(1 - np.abs(vv - fy * 1.2 + 0.1) * 3.0, 0, 1); leg2 = np.clip(1 - np.abs(vv - (1 - fy) * 1.2 + 0.1) * 3.0, 0, 1)
st = np.maximum(leg, leg2) * (0.6 + 0.4 * np.sin(np.pi * fy)); h = st + 0.1 * noise(56, 160, 160, 0.4)
save('knit', np.stack([0.84 + 0.1 * st - 0.08] * 3, -1), h * 0.7, 6.0, 0.92 - 0.05 * st, np.zeros((N, N)), ao=np.clip(0.6 + 0.4 * st, 0, 1))
# rib knit: fine vertical ribs with a soft stretch sheen (the playsuit)
rb = 150; fx = (xx * rb) % 1.0; rib = np.sin(np.pi * fx) ** 1.4; fine = noise(61, 260, 260, 0.4); wl = np.sin(2 * np.pi * yy * 220) * 0.5 + 0.5
h = 0.8 * rib + 0.12 * wl * rib + 0.05 * fine
save('rib', np.stack([0.80 + 0.14 * rib - 0.05 * wl * 0.3] * 3, -1), h * 0.8, 5.5, 0.62 + 0.2 * (1 - rib) + 0.04 * fine, np.zeros((N, N)), ao=np.clip(0.55 + 0.45 * rib, 0, 1))
