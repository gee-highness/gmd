// src/lib/fly/worlds/render.ts
// Pure geometry/texture helpers for drawing worlds in the deep-space scene (kept free of three.js so they are unit-tested): angular-size-preserving
// placement of far bodies, equirectangular body textures from the procedural terrain, a lat/lon sphere, and the camera-centred terrain patch used near a surface.
import { type BodyId, bodyById } from './bodies';
import { heightAt, shade } from './terrain';
import { type V3, norm, scale } from './frames';
import { hash01 } from '../earth/future/styles';

/** Place a body at relative position `rel` (m) for rendering: exact up to `near` metres, then compressed monotonically so everything fits the depth range while its angular size is kept. */
export function placeFar(rel: V3, near = 2e8): { pos: V3; k: number } {
	const d = norm(rel); if (d <= near) return { pos: rel, k: 1 };
	const d2 = near * (1 + 0.15 * Math.log10(d / near)), k = d2 / d; return { pos: scale(rel, k), k };
}
/** Texture pixels (RGBA) of body `id`, w×h equirectangular, longitude −180…180 left to right. */
export function bodyTexture(id: BodyId, w: number, h: number): Uint8ClampedArray {
	const b = bodyById(id), out = new Uint8ClampedArray(w * h * 4), c = [parseInt(b.colour.slice(1, 3), 16), parseInt(b.colour.slice(3, 5), 16), parseInt(b.colour.slice(5, 7), 16)];
	const lod = (360 / w) * (Math.PI / 180) * b.radiusKm * 1.5, solid = b.landable && id !== 'Earth';
	for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
		const lat = 90 - ((y + 0.5) / h) * 180, lon = -180 + ((x + 0.5) / w) * 360, o = (y * w + x) * 4; let r = c[0], g = c[1], bl = c[2];
		if (solid) { const k = 0.45 + 0.9 * shade(id, lat, lon, 1.25, lod), el = Math.max(-1, Math.min(1, heightAt(id, lat, lon, lod) / 6000)); r *= k * (1 + 0.25 * el); g *= k * (1 + 0.1 * el); bl *= k * (1 - 0.15 * el); }
		else if (id === 'Earth') { const n = hash01(Math.floor(lat / 6) * 977 + Math.floor(lon / 6) * 31) * 0.5 + hash01(Math.floor(lat / 18) * 131 + Math.floor(lon / 18) * 7) * 0.5, land = n > 0.55; r = land ? 90 : 30; g = land ? 130 : 80; bl = land ? 70 : 160; if (Math.abs(lat) > 72) { r = g = bl = 235; } }
		else { const band = 0.8 + 0.2 * Math.sin(lat * 0.5) + 0.08 * Math.sin(lat * 1.9 + lon * 0.02); r *= band; g *= band; bl *= band; }
		out[o] = Math.min(255, r); out[o + 1] = Math.min(255, g); out[o + 2] = Math.min(255, bl); out[o + 3] = 255;
	}
	return out;
}
/** Unit lat/lon sphere in body-fixed axes (z north, x through lon 0): positions, uvs, triangle indices. */
export function latLonSphere(nLon = 64, nLat = 32) {
	const pos: number[] = [], uv: number[] = [], idx: number[] = [];
	for (let j = 0; j <= nLat; j++) for (let i = 0; i <= nLon; i++) {
		const lat = Math.PI / 2 - (j / nLat) * Math.PI, lon = -Math.PI + (i / nLon) * 2 * Math.PI;
		pos.push(Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat)); uv.push(i / nLon, 1 - j / nLat);
	}
	for (let j = 0; j < nLat; j++) for (let i = 0; i < nLon; i++) { const a = j * (nLon + 1) + i, b = a + nLon + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
	return { pos: new Float32Array(pos), uv: new Float32Array(uv), idx: new Uint32Array(idx) };
}
/** Terrain patch around (lat, lon) degrees on body `id`: an n×n grid spanning ±half metres, as vertices relative to the patch centre (body-fixed axes: x east, y north, z up at the centre). */
export function terrainPatch(id: BodyId, latDeg: number, lonDeg: number, halfM: number, n: number, sinkFrac = 0) {
	const R = bodyById(id).radiusKm * 1000, rad = Math.PI / 180, la = latDeg * rad, lo = lonDeg * rad;
	const up = [Math.cos(la) * Math.cos(lo), Math.cos(la) * Math.sin(lo), Math.sin(la)], east = [-Math.sin(lo), Math.cos(lo), 0], north = [-Math.sin(la) * Math.cos(lo), -Math.sin(la) * Math.sin(lo), Math.cos(la)];
	const h0 = id === 'Earth' ? 0 : heightAt(id, latDeg, lonDeg), centre = [up[0] * (R + h0), up[1] * (R + h0), up[2] * (R + h0)];
	const minKm = (2 * halfM / (n - 1)) / 1000 * 1.5, pos = new Float32Array(n * n * 3), uv = new Float32Array(n * n * 2), idx: number[] = [];
	for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
		const x = ((i / (n - 1)) * 2 - 1) * halfM, y = ((j / (n - 1)) * 2 - 1) * halfM;
		let p = [up[0] * R + east[0] * x + north[0] * y, up[1] * R + east[1] * x + north[1] * y, up[2] * R + east[2] * x + north[2] * y]; const pn = Math.hypot(p[0], p[1], p[2]);
		const lat = Math.asin(p[2] / pn) / rad, lon = Math.atan2(p[1], p[0]) / rad, h0v = id === 'Earth' ? 0 : heightAt(id, lat, lon, minKm), e = Math.max(Math.abs(x), Math.abs(y)) / halfM, w = Math.min(1, Math.max(0, (e - 0.8) / 0.2)), h = h0v * (1 - w * w) - sinkFrac * R * w * w; // the rim blends down onto the (sunk) base sphere so no cliff shows
		p = [p[0] / pn * (R + h) - centre[0], p[1] / pn * (R + h) - centre[1], p[2] / pn * (R + h) - centre[2]];
		uv[(j * n + i) * 2] = (lon + 180) / 360; uv[(j * n + i) * 2 + 1] = (lat + 90) / 180;
		const o = (j * n + i) * 3; pos[o] = p[0] * east[0] + p[1] * east[1] + p[2] * east[2]; pos[o + 1] = p[0] * north[0] + p[1] * north[1] + p[2] * north[2]; pos[o + 2] = p[0] * up[0] + p[1] * up[1] + p[2] * up[2];
	}
	for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i; idx.push(a, a + 1, a + n, a + 1, a + n + 1, a + n); }
	return { pos, uv, idx: new Uint32Array(idx), centreHeight: h0, up: up as V3, east: east as V3, north: north as V3 };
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
	if (agl < 2e4) return 1; if (agl < 2e5) return 5; if (agl < 2e6) return 50; return thrusting ? 1e4 : 1e6;
}
export const WARPS = [1, 5, 10, 50, 100, 1e3, 1e4, 1e5, 1e6];
