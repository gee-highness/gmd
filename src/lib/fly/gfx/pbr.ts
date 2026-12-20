// src/lib/fly/gfx/pbr.ts
// Procedural PBR surfaces: albedo + tangent-space normal + roughness for every material in the game, generated from tileable
// noise (no downloads, no DOM, deterministic, unit-testable). Each surface is a height field; the normal map is derived from it
// with a Sobel filter, so lighting sees real micro-relief (grooves, rivets, pits, scratches). `toTextures` wraps one for three.js.
import type * as T from 'three';

export type SurfaceKind = 'concrete' | 'brushedSteel' | 'diamondPlate' | 'hullPanel' | 'hazard' | 'asphalt' | 'rock' | 'regolith' | 'soil' | 'rubber' | 'darkMetal' | 'glassFrit' | 'plaster' | 'water';
export interface Surface { kind: SurfaceKind; size: number; albedo: Uint8Array; normal: Uint8Array; rough: Uint8Array; metal: number }
export interface SurfaceOpts { size?: number; seed?: number; /** base colour 0xRRGGBB (hullPanel, hazard) */ tint?: number }

// ---- tileable noise -----------------------------------------------------------------------------------------------------------
const hash = (x: number, y: number, s: number) => { let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const sm = (t: number) => t * t * (3 - 2 * t);
/** Value noise on a torus: period `px` x `py` cells, u and v in [0,1). */
export function vnoise(u: number, v: number, px: number, py: number, s: number): number {
	const x = u * px, y = v * py, ix = Math.floor(x), iy = Math.floor(y), fx = sm(x - ix), fy = sm(y - iy);
	const w = (i: number, p: number) => ((i % p) + p) % p, x0 = w(ix, px), x1 = w(ix + 1, px), y0 = w(iy, py), y1 = w(iy + 1, py);
	const a = hash(x0, y0, s), b = hash(x1, y0, s), c = hash(x0, y1, s), d = hash(x1, y1, s);
	return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
export function fbm(u: number, v: number, base: number, oct: number, s: number, aspect = 1): number {
	let a = 0.5, f = 1, sum = 0, norm = 0;
	for (let o = 0; o < oct; o++) { sum += a * vnoise(u, v, Math.max(1, Math.round(base * f)), Math.max(1, Math.round(base * f * aspect)), s + o * 17); norm += a; a *= 0.5; f *= 2; }
	return sum / norm;
}
const clamp = (x: number, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
type RGB = [number, number, number];
const hex = (c: number): RGB => [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255];
const lin = (c: number) => Math.pow(clamp(c), 1 / 2.2); // gentle gamma so authored values read like sRGB colours

interface Px { h: number; c: RGB; r: number }
type Shader = (u: number, v: number, s: number, tint: RGB) => Px;

// ---- material shaders: (u,v) -> height, colour (linear 0..1), roughness ----------------------------------------------------------
const SHADERS: Record<SurfaceKind, { f: Shader; metal: number; relief: number; tint?: number }> = {
	concrete: { metal: 0, relief: 3.2, f: (u, v, s) => {
		const big = fbm(u, v, 4, 5, s), mid = fbm(u, v, 24, 3, s + 3), fine = vnoise(u, v, 256, 256, s + 5), pit = fine > 0.86 ? 1 : 0;
		const crackN = Math.abs(fbm(u, v, 7, 4, s + 9) - 0.5), crack = clamp(1 - crackN * 90), stain = clamp((fbm(u, v, 3, 4, s + 11) - 0.4) * 2.2);
		const g = 0.46 + (big - 0.5) * 0.32 + (mid - 0.5) * 0.16 + (fine - 0.5) * 0.08 - pit * 0.12 - crack * 0.07 - stain * 0.06;
		return { h: 0.55 + (mid - 0.5) * 0.35 + (fine - 0.5) * 0.15 - pit * 0.2 - crack * 0.2, c: [g * 1.02, g, g * 0.95], r: clamp(0.86 + (fine - 0.5) * 0.12 - stain * 0.05) };
	} },
	brushedSteel: { metal: 1, relief: 0.8, f: (u, v, s) => {
		const brush = vnoise(u, v, 3, 220, s) * 0.5 + vnoise(u, v, 5, 440, s + 4) * 0.3 + vnoise(u, v, 2, 90, s + 8) * 0.2, patina = fbm(u, v, 5, 4, s + 2);
		const scr = vnoise(u, v, 2, 900, s + 6) > 0.93 ? 1 : 0, g = 0.58 + (brush - 0.5) * 0.16 + (patina - 0.5) * 0.1 + scr * 0.08;
		return { h: 0.5 + (brush - 0.5) * 0.25 - scr * 0.2, c: [g * 0.97, g, g * 1.04], r: clamp(0.34 + (brush - 0.5) * 0.18 + (patina - 0.5) * 0.18) };
	} },
	diamondPlate: { metal: 0.95, relief: 3, f: (u, v, s) => {
		const N = 5, cu = (u * N) % 1, cv = (v * N) % 1, alt = (Math.floor(u * N) + Math.floor(v * N)) & 1;
		const a = alt ? cu + cv - 1 : cu - cv, b = alt ? cu - cv : cu + cv - 1; // two crossed diagonal lugs per cell
		const lug = (d: number, p: number) => Math.max(0, 1 - (Math.abs(d) * 7 + Math.abs(p) * 2.2));
		const l = Math.max(lug(a, cu - 0.5 + (cv - 0.5)), lug(b, cu - 0.5 - (cv - 0.5))), brush = vnoise(u, v, 4, 300, s), wear = fbm(u, v, 6, 4, s + 3);
		const g = 0.5 + (brush - 0.5) * 0.1 + l * 0.12 - (wear > 0.62 ? 0.12 : 0) + (wear - 0.5) * 0.12;
		return { h: 0.25 + l * 0.7, c: [g, g * 1.01, g * 1.05], r: clamp(0.42 - l * 0.12 + (wear - 0.5) * 0.35) };
	} },
	hullPanel: { metal: 0.55, relief: 3.4, tint: 0xb8c4d0, f: (u, v, s, tint) => {
		const px = 4, py = 4, gu = (u * px) % 1, gv = (v * py) % 1, edge = Math.min(gu, 1 - gu, gv, 1 - gv), groove = edge < 0.012 ? 1 : edge < 0.03 ? 0.4 : 0;
		const cell = hash(Math.floor(u * px), Math.floor(v * py), s), shade = (cell - 0.5) * 0.07;
		const rv = (x: number, y: number) => { const d = Math.hypot(((u * px * 6) % 1) - x, ((v * py * 6) % 1) - y); return d < 0.12 ? 1 - d / 0.12 : 0; }; // rivet rows along panel edges
		const nearEdge = edge < 0.06 ? 1 : 0, rivet = nearEdge ? Math.max(rv(0.5, 0.5), 0) : 0;
		const dirt = clamp((fbm(u, v * 0.4, 6, 5, s + 3) - 0.45) * 2) * (0.35 + 0.65 * (1 - gv)), streak = vnoise(u, v, 40, 3, s + 7), scratch = vnoise(u, v, 700, 6, s + 13) > 0.94 ? 1 : 0;
		const wear = clamp((fbm(u, v, 18, 4, s + 5) - 0.62) * 5) * (nearEdge + groove);
		const base = tint.map((c, i) => c * (1 + shade) * (1 - dirt * 0.45 - streak * 0.06) * [1, 1, 1][i]) as RGB;
		const metalBare: RGB = [0.62, 0.63, 0.66], c = base.map((x, i) => mix(x, metalBare[i], wear * 0.8)) as RGB;
		const col = c.map((x) => clamp(x * (1 - groove * 0.55) - scratch * 0.04)) as RGB;
		return { h: 0.6 - groove * 0.5 + rivet * 0.22 - scratch * 0.1, c: col, r: clamp(0.42 + dirt * 0.3 + (1 - wear) * 0.05 - wear * 0.18 + scratch * 0.1) };
	} },
	hazard: { metal: 0.1, relief: 2.4, tint: 0xffc21a, f: (u, v, s, tint) => {
		const t = ((u + v) * 8) % 1, band = t < 0.5 ? 1 : 0, chip = clamp((fbm(u, v, 14, 5, s) - 0.7) * 6), scuff = clamp((fbm(u, v * 0.3, 6, 4, s + 4) - 0.5) * 2.4);
		const paint: RGB = band ? tint : [0.04, 0.04, 0.045], under: RGB = [0.22, 0.22, 0.24];
		const c = paint.map((x, i) => mix(mix(x, under[i], chip), 0.06, scuff * 0.55)) as RGB;
		return { h: 0.55 + (band ? 0.05 : 0) - chip * 0.25, c, r: clamp(0.58 + chip * 0.25 + scuff * 0.15) };
	} },
	asphalt: { metal: 0, relief: 3.6, f: (u, v, s) => {
		const grain = vnoise(u, v, 300, 300, s), agg = vnoise(u, v, 90, 90, s + 3), low = fbm(u, v, 5, 4, s + 6), stone = agg > 0.8 ? 1 : 0;
		const g = 0.15 + (grain - 0.5) * 0.12 + (low - 0.5) * 0.06 + stone * 0.14;
		return { h: 0.4 + grain * 0.3 + stone * 0.35, c: [g, g, g * 1.02], r: clamp(0.88 - stone * 0.1) };
	} },
	rock: { metal: 0, relief: 7, f: (u, v, s) => {
		const ridge = 1 - Math.abs(fbm(u, v, 5, 6, s) * 2 - 1), fine = fbm(u, v, 40, 4, s + 3), layer = Math.sin((v + fbm(u, v, 3, 3, s + 8) * 0.25) * 60) * 0.5 + 0.5, h = ridge * 0.65 + fine * 0.25 + layer * 0.1;
		const mineral = fbm(u, v, 14, 3, s + 20), g = 0.28 + h * 0.34, warm = (mineral - 0.5) * 0.12;
		return { h, c: [g + warm, g + warm * 0.4, g - warm * 0.6], r: clamp(0.9 - ridge * 0.1) };
	} },
	regolith: { metal: 0, relief: 4, f: (u, v, s) => {
		const dust = fbm(u, v, 12, 5, s), grit = vnoise(u, v, 220, 220, s + 2), pebble = vnoise(u, v, 40, 40, s + 5) > 0.88 ? 1 : 0, crater = clamp(1 - Math.abs(fbm(u, v, 3, 3, s + 9) - 0.5) * 9);
		const g = 0.42 + (dust - 0.5) * 0.26 + (grit - 0.5) * 0.1 + pebble * 0.1 - crater * 0.06;
		return { h: dust * 0.6 + grit * 0.15 + pebble * 0.3 - crater * 0.3, c: [g * 1.02, g, g * 0.94], r: 0.95 };
	} },
	soil: { metal: 0, relief: 4, f: (u, v, s) => {
		const clod = fbm(u, v, 10, 5, s), grit = vnoise(u, v, 200, 200, s + 2), moist = fbm(u, v, 4, 3, s + 7);
		return { h: clod * 0.7 + grit * 0.2, c: [0.3 + clod * 0.2 - moist * 0.06, 0.22 + clod * 0.14 - moist * 0.05, 0.14 + clod * 0.08], r: 0.93 };
	} },
	rubber: { metal: 0, relief: 1.6, f: (u, v, s) => {
		const g = vnoise(u, v, 160, 160, s), tread = Math.sin(u * 60 * Math.PI) > 0.2 ? 0.08 : 0, scuff = clamp((fbm(u, v, 8, 4, s + 3) - 0.6) * 4);
		return { h: 0.5 + g * 0.15 + tread, c: [0.05 + scuff * 0.06, 0.05 + scuff * 0.06, 0.055 + scuff * 0.06], r: clamp(0.82 - scuff * 0.1) };
	} },
	darkMetal: { metal: 0.9, relief: 1.2, f: (u, v, s) => {
		const brush = vnoise(u, v, 4, 260, s) * 0.6 + vnoise(u, v, 2, 120, s + 3) * 0.4, oil = fbm(u, v, 6, 4, s + 5), edge = clamp((fbm(u, v, 20, 4, s + 8) - 0.66) * 6);
		const g = 0.16 + (brush - 0.5) * 0.06 + edge * 0.08;
		return { h: 0.5 + (brush - 0.5) * 0.2, c: [g, g * 1.03, g * 1.1], r: clamp(0.5 + (oil - 0.5) * 0.3 - edge * 0.2) };
	} },
	water: { metal: 0, relief: 1.6, f: (u, v, s) => {
		// tileable ripples: crossing wave trains plus fbm chop; near-white albedo so the sea's vertex colours show through; very smooth
		const w = Math.sin((u * 9 + fbm(u, v, 4, 3, s) * 1.6) * Math.PI * 2) * 0.5 + Math.sin((v * 7 - u * 5 + fbm(u, v, 6, 3, s + 2) * 1.2) * Math.PI * 2) * 0.35 + (fbm(u, v, 24, 4, s + 4) - 0.5) * 0.7;
		const h = clamp(0.5 + w * 0.32), foam = clamp((h - 0.8) * 5); const sh = 0.72 + h * 0.28; return { h, c: [sh * (0.9 + foam * 0.1), sh * (0.94 + foam * 0.06), sh], r: 0.1 + foam * 0.5 };
	} },
	plaster: { metal: 0, relief: 0.9, f: (u, v, s) => {
		const soft = fbm(u, v, 3, 4, s), grain = vnoise(u, v, 180, 180, s + 2), trowel = fbm(u, v, 9, 3, s + 5), scuff = clamp((fbm(u, v * 0.5, 14, 4, s + 8) - 0.66) * 4);
		const g = 0.82 + (soft - 0.5) * 0.1 + (grain - 0.5) * 0.035 - scuff * 0.08;
		return { h: 0.5 + (trowel - 0.5) * 0.3 + (grain - 0.5) * 0.1, c: [g * 1.01, g, g * 0.95], r: clamp(0.88 + (grain - 0.5) * 0.08) };
	} },
	glassFrit: { metal: 0, relief: 0.2, f: (u, v, s) => { const n = fbm(u, v, 8, 3, s); return { h: 0.5, c: [0.9, 0.96, 1], r: clamp(0.05 + n * 0.08) }; } },
};

const cache = new Map<string, Surface>();
export function makeSurface(kind: SurfaceKind, o: SurfaceOpts = {}): Surface {
	const size = o.size ?? 256, seed = o.seed ?? 1, key = `${kind}:${size}:${seed}:${o.tint ?? ''}`, hit = cache.get(key); if (hit) return hit;
	const sh = SHADERS[kind], tint = hex(o.tint ?? sh.tint ?? 0x808080), n = size * size;
	const h = new Float32Array(n), albedo = new Uint8Array(n * 4), rough = new Uint8Array(n * 4);
	for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
		const p = sh.f((x + 0.5) / size, (y + 0.5) / size, seed, tint), i = y * size + x;
		h[i] = p.h; albedo[i * 4] = Math.round(lin(p.c[0]) * 255); albedo[i * 4 + 1] = Math.round(lin(p.c[1]) * 255); albedo[i * 4 + 2] = Math.round(lin(p.c[2]) * 255); albedo[i * 4 + 3] = 255;
		const r = Math.round(clamp(p.r, 0.04, 1) * 255); rough[i * 4] = 255; rough[i * 4 + 1] = r; rough[i * 4 + 2] = 0; rough[i * 4 + 3] = 255; // three reads roughness from G
	}
	const normal = new Uint8Array(n * 4), at = (x: number, y: number) => h[((y + size) % size) * size + ((x + size) % size)], k = sh.relief;
	for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
		const dx = (at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1)) - (at(x - 1, y - 1) + 2 * at(x - 1, y) + at(x - 1, y + 1));
		const dy = (at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1)) - (at(x - 1, y - 1) + 2 * at(x, y - 1) + at(x + 1, y - 1));
		let nx = -dx * k, ny = dy * k, nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l; // +Y up in the image = glTF/three convention
		const i = (y * size + x) * 4; normal[i] = Math.round((nx * 0.5 + 0.5) * 255); normal[i + 1] = Math.round((ny * 0.5 + 0.5) * 255); normal[i + 2] = Math.round((nz * 0.5 + 0.5) * 255); normal[i + 3] = 255;
	}
	const s: Surface = { kind, size, albedo, normal, rough, metal: sh.metal }; cache.set(key, s); return s;
}

export interface SurfaceTextures { map: T.DataTexture; normalMap: T.DataTexture; roughnessMap: T.DataTexture; metalness: number; dispose(): void }
/** Wrap a surface in three.js textures. `repeat` = tiles across a unit UV square; mip-mapped, anisotropic, repeating. */
export function toTextures(THREE: typeof T, s: Surface, repeat = 1, anisotropy = 8): SurfaceTextures {
	const mk = (data: Uint8Array, srgb: boolean) => {
		const t = new THREE.DataTexture(data, s.size, s.size, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat);
		t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = anisotropy; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.needsUpdate = true; return t;
	};
	const map = mk(s.albedo, true), normalMap = mk(s.normal, false), roughnessMap = mk(s.rough, false);
	return { map, normalMap, roughnessMap, metalness: s.metal, dispose() { map.dispose(); normalMap.dispose(); roughnessMap.dispose(); } };
}

const texCache = new WeakMap<object, Map<string, SurfaceTextures>>();
/** Shared (cached per THREE module + surface + repeat) textures: never dispose them from a mesh, they are reused by every material that wants the same surface. */
export function sharedTextures(THREE: typeof T, kind: SurfaceKind, o: SurfaceOpts & { repeat?: number } = {}): SurfaceTextures {
	let m = texCache.get(THREE); if (!m) { m = new Map(); texCache.set(THREE, m); }
	const key = `${kind}:${o.size ?? 256}:${o.seed ?? 1}:${o.tint ?? ''}:${o.repeat ?? 1}`; let t = m.get(key);
	if (!t) { t = toTextures(THREE, makeSurface(kind, o), o.repeat ?? 1); m.set(key, t); } return t;
}
import { deTile } from './detile';
type PbrOpts = SurfaceOpts & { repeat?: number; color?: number; normalScale?: number; envMapIntensity?: number; params?: T.MeshStandardMaterialParameters };
/** A ready MeshStandardMaterial for a surface kind (textures are shared; disposing the handle frees only the material). */
export function pbrMaterial(THREE: typeof T, kind: SurfaceKind, o: PbrOpts = {}): { material: T.MeshStandardMaterial; dispose(): void } {
	const tx = sharedTextures(THREE, kind, o);
	const material = new THREE.MeshStandardMaterial({ map: tx.map, normalMap: tx.normalMap, roughnessMap: tx.roughnessMap, roughness: 1, metalness: tx.metalness, color: o.color ?? 0xffffff, envMapIntensity: o.envMapIntensity ?? 1, ...o.params });
	material.normalScale.setScalar(o.normalScale ?? 1);
	if (!o.params?.transparent) deTile(THREE, material, { macro: kind !== 'hazard' && kind !== 'hullPanel' }); /* no visible grid: every tile is offset and flipped, and blended with its neighbours */
	return { material, dispose() { material.dispose(); } };
}

/** Scale a geometry's UVs so one texture tile covers `tileMetres` of surface (BoxGeometry, PlaneGeometry, CylinderGeometry, ShapeGeometry-like). */
export function scaleUV(g: T.BufferGeometry, tileMetres: number): T.BufferGeometry {
	g.computeBoundingBox(); const bb = g.boundingBox!, uv = g.getAttribute('uv'), pos = g.getAttribute('position'), nor = g.getAttribute('normal'); if (!uv || !pos || !nor) return g;
	// per-vertex world-aligned projection (box mapping): pick the two axes perpendicular to the dominant normal axis
	for (let i = 0; i < uv.count; i++) {
		const ax = Math.abs(nor.getX(i)), ay = Math.abs(nor.getY(i)), az = Math.abs(nor.getZ(i));
		const [a, b] = ay >= ax && ay >= az ? [pos.getX(i), pos.getZ(i)] : ax >= az ? [pos.getZ(i), pos.getY(i)] : [pos.getX(i), pos.getY(i)];
		uv.setXY(i, a / tileMetres, b / tileMetres);
	}
	void bb; uv.needsUpdate = true; return g;
}
