// src/lib/fly/worlds/render.ts
// Pure geometry/texture helpers for drawing worlds in the deep-space scene (kept free of three.js so they are unit-tested): angular-size-preserving
// placement of far bodies, equirectangular body textures from the procedural terrain, a lat/lon sphere, and the camera-centred terrain patch used near a surface.
import { type BodyId, bodyById } from './bodies';
import { heightAt, noise3 } from './terrain';
import { type V3, norm, scale } from './frames';
import { hash01 } from '../earth/future/styles';

/** Place a body at relative position `rel` (m) for rendering: exact up to `near` metres, then compressed monotonically so everything fits the depth range while its angular size is kept. */
export function placeFar(rel: V3, near = 2e8): { pos: V3; k: number } {
	const d = norm(rel); if (d <= near) return { pos: rel, k: 1 };
	const d2 = near * (1 + 0.15 * Math.log10(d / near)), k = d2 / d; return { pos: scale(rel, k), k };
}
export interface TextureJob { pixels: Uint8ClampedArray; /** work for about `budgetMs`; true when the whole texture is painted */ step(budgetMs: number): boolean; readonly done: boolean }
/**
 * Paints the w×h equirectangular texture of body `id` (longitude −180…180 left to right) a little at a time, so a scene can spread the work
 * over frames instead of freezing. Each terrain height is computed once and the relief shading is taken from the neighbouring grid cells.
 * `into` lets the caller paint over an existing buffer (for example a coarse preview).
 */
export function bodyTextureJob(id: BodyId, w: number, h: number, into?: Uint8ClampedArray): TextureJob {
	const b = bodyById(id), pixels = into ?? new Uint8ClampedArray(w * h * 4), c = [parseInt(b.colour.slice(1, 3), 16), parseInt(b.colour.slice(3, 5), 16), parseInt(b.colour.slice(5, 7), 16)];
	const lod = (360 / w) * (Math.PI / 180) * b.radiusKm * 1.5, solid = b.landable && id !== 'Earth';
	const kx = Math.max(1, Math.round(1.25 / (360 / w))), ky = Math.max(1, Math.round(1.25 / (180 / h))), mPerDeg = b.radiusKm * 1000 * (Math.PI / 180);
	const latOf = (y: number) => 90 - ((y + 0.5) / h) * 180, lonOf = (x: number) => -180 + ((x + 0.5) / w) * 360;
	const heights = solid ? new Float32Array(w * h) : null;
	let measured = 0, painted = 0;
	const measure = () => { const y = measured++, lat = latOf(y); for (let x = 0; x < w; x++) heights![y * w + x] = heightAt(id, lat, lonOf(x), lod); };
	const paint = () => {
		const y = painted++, lat = latOf(y), up = Math.max(0, y - ky), down = Math.min(h - 1, y + ky), stretch = Math.max(0.2, Math.cos(lat * Math.PI / 180));
		for (let x = 0; x < w; x++) {
			const lon = lonOf(x), o = (y * w + x) * 4; let r = c[0], g = c[1], bl = c[2];
			if (heights) {
				const dzdx = (heights[y * w + ((x + kx) % w)] - heights[y * w + ((x - kx + w) % w)]) / (2 * kx * (360 / w) * mPerDeg * stretch), dzdy = (heights[up * w + x] - heights[down * w + x]) / (((down - up) || 1) * (180 / h) * mPerDeg);
				const k = 0.45 + 0.9 * Math.min(1, Math.max(0, 0.55 + 3 * (dzdx * -0.5 + dzdy * 0.5))), el = Math.max(-1, Math.min(1, heights[y * w + x] / 6000));
				r *= k * (1 + 0.25 * el); g *= k * (1 + 0.1 * el); bl *= k * (1 - 0.15 * el);
			} else if (id === 'Earth') { const n = hash01(Math.floor(lat / 6) * 977 + Math.floor(lon / 6) * 31) * 0.5 + hash01(Math.floor(lat / 18) * 131 + Math.floor(lon / 18) * 7) * 0.5, land = n > 0.55; r = land ? 90 : 30; g = land ? 130 : 80; bl = land ? 70 : 160; if (Math.abs(lat) > 72) { r = g = bl = 235; } }
			else { const band = 0.8 + 0.2 * Math.sin(lat * 0.5) + 0.08 * Math.sin(lat * 1.9 + lon * 0.02); r *= band; g *= band; bl *= band; }
			pixels[o] = Math.min(255, r); pixels[o + 1] = Math.min(255, g); pixels[o + 2] = Math.min(255, bl); pixels[o + 3] = 255;
		}
	};
	return {
		pixels,
		get done() { return painted >= h; },
		step(budgetMs) {
			const end = performance.now() + budgetMs;
			do {
				if (painted >= h) break;
				// a row can be painted once the rows its shading reads from have been measured
				if (heights && measured < h && measured <= painted + ky) measure(); else paint();
			} while (performance.now() < end);
			return painted >= h;
		},
	};
}
/** Texture pixels (RGBA) of body `id`, w×h equirectangular, all at once. */
export function bodyTexture(id: BodyId, w: number, h: number): Uint8ClampedArray {
	const job = bodyTextureJob(id, w, h); job.step(Infinity); return job.pixels;
}
/** Nearest-neighbour stretch of a small RGBA image into a bigger buffer (a preview while the full texture is being painted). */
export function upscaleInto(src: Uint8ClampedArray, sw: number, sh: number, dst: Uint8ClampedArray, w: number, h: number): void {
	for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (Math.floor((y * sh) / h) * sw + Math.floor((x * sw) / w)) * 4; dst.set(src.subarray(i, i + 4), (y * w + x) * 4); }
}
/** Unit lat/lon sphere in body-fixed axes (z north, x through lon 0): positions, uvs, triangle indices. */
export function latLonSphere(nLon = 64, nLat = 32) {
	const pos: number[] = [], uv: number[] = [], idx: number[] = [];
	for (let j = 0; j <= nLat; j++) for (let i = 0; i <= nLon; i++) {
		const lat = Math.PI / 2 - (j / nLat) * Math.PI, lon = -Math.PI + (i / nLon) * 2 * Math.PI;
		pos.push(Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat)); uv.push(i / nLon, 1 - j / nLat);
	}
	for (let j = 0; j < nLat; j++) for (let i = 0; i < nLon; i++) { const a = j * (nLon + 1) + i, b = a + nLon + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); } /* anticlockwise seen from outside */
	return { pos: new Float32Array(pos), uv: new Float32Array(uv), idx: new Uint32Array(idx) };
}
/** How sharply a patch's spacing opens out from its centre so that neighbouring points there are `near` metres apart. */
export function patchWarp(halfM: number, n: number, near: number): number {
	const ratio = near / (2 * halfM / (n - 1)); if (!(ratio < 1)) return 0;
	let lo = 1e-3, hi = 30; for (let i = 0; i < 50; i++) { const k = (lo + hi) / 2; if (k / Math.sinh(k) > ratio) lo = k; else hi = k; }
	return lo;
}
const gridAt = (u: number, halfM: number, k: number) => (k > 0 ? (halfM * Math.sinh(k * u)) / Math.sinh(k) : halfM * u);
/** Terrain patch around (lat, lon) degrees on body `id`: an n×n grid spanning ±half metres, as vertices relative to the patch centre
 *  (body-fixed axes: x east, y north, z up at the centre). With `near` the points are that close together under the centre and open
 *  out toward the edge, so one mesh is both the ground at your feet and the ground to the horizon. `floor` is the lowest height in
 *  it (metres from the mean radius): the plain globe must be drawn below that. */
export function terrainPatch(id: BodyId, latDeg: number, lonDeg: number, halfM: number, n: number, sinkFrac = 0, near = 0) {
	const R = bodyById(id).radiusKm * 1000, rad = Math.PI / 180, la = latDeg * rad, lo = lonDeg * rad;
	const up = [Math.cos(la) * Math.cos(lo), Math.cos(la) * Math.sin(lo), Math.sin(la)], east = [-Math.sin(lo), Math.cos(lo), 0], north = [-Math.sin(la) * Math.cos(lo), -Math.sin(la) * Math.sin(lo), Math.cos(la)];
	const h0 = heightAt(id, latDeg, lonDeg), centre = [up[0] * (R + h0), up[1] * (R + h0), up[2] * (R + h0)];
	const k = near > 0 ? patchWarp(halfM, n, near) : 0, pos = new Float32Array(n * n * 3), uv = new Float32Array(n * n * 2), col = new Float32Array(n * n * 3), uv1 = new Float32Array(n * n * 2), idx: number[] = [];
	/* tiles of close-up grain, counted in metres and pinned to the ground so they do not slide when the patch is rebuilt */
	const TILE = 12, frac = (m: number) => ((m % TILE) + TILE) % TILE / TILE, ox = frac(lo * R * Math.cos(la)), oy = frac(la * R);
	const u = (i: number) => (i / (n - 1)) * 2 - 1, spacing = (i: number) => (2 / (n - 1)) * (k > 0 ? (halfM * k * Math.cosh(k * u(i))) / Math.sinh(k) : halfM);
	const dirs: number[][] = [], lats: number[] = [], lons: number[] = [], hs: number[] = []; let floor = h0;
	for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
		const x = gridAt(u(i), halfM, k), y = gridAt(u(j), halfM, k);
		const p = [up[0] * R + east[0] * x + north[0] * y, up[1] * R + east[1] * x + north[1] * y, up[2] * R + east[2] * x + north[2] * y], pn = Math.hypot(p[0]!, p[1]!, p[2]!);
		const lat = Math.asin(p[2]! / pn) / rad, lon = Math.atan2(p[1]!, p[0]!) / rad, h = heightAt(id, lat, lon, (Math.max(spacing(i), spacing(j)) / 1000) * 1.5 * (i === (n - 1) / 2 && j === (n - 1) / 2 ? 0 : 1));
		dirs.push([p[0]! / pn, p[1]! / pn, p[2]! / pn]); lats.push(lat); lons.push(lon); hs.push(h); floor = Math.min(floor, h);
	}
	const drop = Math.min(floor, 0) - sinkFrac * R;
	for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
		const v = j * n + i, d = dirs[v]!, e = Math.max(Math.abs(gridAt(u(i), halfM, k)), Math.abs(gridAt(u(j), halfM, k))) / halfM, w = sinkFrac > 0 ? Math.min(1, Math.max(0, (e - 0.8) / 0.2)) : 0;
		const h = hs[v]! + (drop - hs[v]!) * w * w; // only the far rim dips under the globe, past the horizon
		const p = [d[0]! * (R + h) - centre[0]!, d[1]! * (R + h) - centre[1]!, d[2]! * (R + h) - centre[2]!];
		uv1[v * 2] = ox + gridAt(u(i), halfM, k) / TILE; uv1[v * 2 + 1] = oy + gridAt(u(j), halfM, k) / TILE;
		uv[v * 2] = (lons[v]! + 180) / 360; uv[v * 2 + 1] = (lats[v]! + 90) / 180;
		pos[v * 3] = p[0]! * east[0]! + p[1]! * east[1]! + p[2]! * east[2]!; pos[v * 3 + 1] = p[0]! * north[0]! + p[1]! * north[1]! + p[2]! * north[2]!; pos[v * 3 + 2] = p[0]! * up[0]! + p[1]! * up[1]! + p[2]! * up[2]!;
		const m = R / 1000, grain = 0.86 + 0.28 * noise3(d[0]! * m * 40, d[1]! * m * 40, d[2]! * m * 40, 3) * (spacing(i) < 40 ? 1 : 0.5) + (spacing(i) < 40 ? 0 : 0.07);
		col[v * 3] = col[v * 3 + 1] = col[v * 3 + 2] = grain;
	}
	for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i; idx.push(a, a + 1, a + n, a + 1, a + n + 1, a + n); }
	return { pos, uv, uv1, col, idx: new Uint32Array(idx), centreHeight: h0, floor, warp: k, up: up as V3, east: east as V3, north: north as V3 };
}
/** Height of a terrain patch (metres above its centre point, up axis) at local east/north metres, interpolated on the very triangles that are drawn. */
export function patchHeight(pos: Float32Array, n: number, halfM: number, x: number, y: number, k = 0): number {
	const cell = (v: number) => {
		const c = Math.max(-halfM, Math.min(halfM, v)), g = ((k > 0 ? Math.asinh((c / halfM) * Math.sinh(k)) / k : c / halfM) + 1) / 2 * (n - 1);
		const i = Math.min(n - 2, Math.max(0, Math.floor(g))), a = gridAt((i / (n - 1)) * 2 - 1, halfM, k), b = gridAt(((i + 1) / (n - 1)) * 2 - 1, halfM, k);
		return { i, t: Math.max(0, Math.min(1, (c - a) / (b - a))) };
	};
	const { i, t: u } = cell(x), { i: j, t: v } = cell(y), at = (a: number, b: number) => pos[(b * n + a) * 3 + 2]!;
	return u + v <= 1 ? at(i, j) + u * (at(i + 1, j) - at(i, j)) + v * (at(i, j + 1) - at(i, j)) : at(i + 1, j + 1) + (1 - u) * (at(i, j + 1) - at(i + 1, j + 1)) + (1 - v) * (at(i + 1, j) - at(i + 1, j + 1));
}
/** Half-width of the terrain patch for a given height above the ground, m (a wide view from orbit, a tight one near the ground). */
export const patchHalf = (agl: number) => Math.min(600_000, Math.max(1500, agl * 5));
/** Seconds to arrive when speeding up to a mid-way flip then braking at `a` m/s²: distance d, closing speed vc (negative = receding). */
export function etaSeconds(d: number, vc: number, a: number): number {
	if (a <= 0 || d <= 0) return 0; const vp = Math.sqrt((2 * a * d + vc * vc) / 2); return (vp - vc) / a + vp / a;
}
/** Largest time-warp factor that is safe: slow near surfaces and in air, free in deep space. */
export function warpLimit(agl: number | null, thrusting: boolean): number {
	if (agl === null) return thrusting ? 1e5 : 1e6;
	/* above the air (about 100 km) a coasting ship is on a plain orbit, so it can run fast; burning engines keep it slower */
	if (agl < 2e4) return 1; if (agl < 1e5) return 5; if (agl < 5e5) return thrusting ? 5 : 100; if (agl < 2e6) return thrusting ? 50 : 1000; return thrusting ? 1e4 : 1e6;
}
export const WARPS = [1, 5, 10, 50, 100, 1e3, 1e4, 1e5, 1e6];
