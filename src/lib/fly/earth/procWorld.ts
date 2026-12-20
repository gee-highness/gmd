// A whole planet made from noise, for when no map data is on this computer and the network is gone. Land and sea follow rough outlines of the real
// continents, mountain ranges stand where the real ones do, deserts, forests and ice follow latitude, height and wetness, and the places that
// matter (the cities and their docks) are always on flat land. Everything is a pure function of latitude and longitude, so neighbouring tiles
// and every zoom level agree, and nothing is downloaded. It stands in for the elevation, imagery, land-cover and night-light packs.
import { earthColour, earthMapReady, setEarthSpots } from '../worlds/earthMap';
import { heightAt } from '../worlds/terrain';
import { CITIES } from './future/cities';
import { tileLat, tileLon, type TileId } from './geo';
import type { HeightTile } from './terrarium';

const D = Math.PI / 180;
const TILE = 256;

// ---- noise on the sphere (no seam at the date line, no pinching at the poles)
function hash3(x: number, y: number, z: number, seed: number): number {
	let h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1) ^ Math.imul(z, 0x85ebca6b) ^ seed;
	h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
	return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}
const fade = (t: number) => t * t * (3 - 2 * t);
function vnoise(x: number, y: number, z: number, seed: number): number {
	const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z), fx = fade(x - ix), fy = fade(y - iy), fz = fade(z - iz);
	const a = hash3(ix, iy, iz, seed), b = hash3(ix + 1, iy, iz, seed), c = hash3(ix, iy + 1, iz, seed), d = hash3(ix + 1, iy + 1, iz, seed);
	const e = hash3(ix, iy, iz + 1, seed), f = hash3(ix + 1, iy, iz + 1, seed), g = hash3(ix, iy + 1, iz + 1, seed), h = hash3(ix + 1, iy + 1, iz + 1, seed);
	const x00 = a + (b - a) * fx, x10 = c + (d - c) * fx, x01 = e + (f - e) * fx, x11 = g + (h - g) * fx, y0 = x00 + (x10 - x00) * fy, y1 = x01 + (x11 - x01) * fy;
	return (y0 + (y1 - y0) * fz) * 2 - 1;
}
/** Fractal noise, about -1…1. `f0` is the first frequency in cycles per radian. */
export function fbm(lat: number, lon: number, f0: number, octaves: number, seed = 1): number {
	const cl = Math.cos(lat * D);
	return fbmXYZ(cl * Math.cos(lon * D), cl * Math.sin(lon * D), Math.sin(lat * D), f0, octaves, seed);
}
function fbmXYZ(x: number, y: number, z: number, f0: number, octaves: number, seed: number): number {
	let f = f0, a = 1, sum = 0, norm = 0;
	for (let o = 0; o < octaves; o++) { sum += a * vnoise(x * f, y * f, z * f, seed + o * 101); norm += a; a *= 0.5; f *= 2.03; }
	return sum / norm;
}

// ---- the continents: rough outlines [lat, lon], made rugged by noise before they are tested
type Ring = [number, number][];
const LAND: Ring[] = [
	[[72, -165], [70, -141], [69, -125], [68, -95], [72, -82], [63, -78], [58, -68], [52, -56], [47, -53], [44, -66], [41, -70], [35, -75], [30, -81], [25, -80], [27, -97], [21, -97], [18, -94], [21, -87], [16, -88], [10, -84], [8, -80], [9, -79], [15, -93], [19, -105], [23, -106], [31, -115], [34, -120], [40, -124], [48, -124], [54, -130], [58, -137], [60, -148], [57, -157], [55, -163], [60, -166], [65, -168], [68, -166]],
	[[12, -72], [10, -62], [5, -52], [0, -50], [-5, -35], [-13, -38], [-23, -41], [-29, -49], [-35, -57], [-41, -62], [-46, -67], [-52, -69], [-55, -68], [-52, -74], [-42, -73], [-30, -71], [-18, -70], [-6, -81], [-1, -80], [4, -77], [9, -76]],
	[[37, 10], [33, 22], [31, 32], [22, 37], [12, 43], [11, 51], [2, 46], [-5, 40], [-15, 40], [-25, 35], [-34, 26], [-34, 18], [-23, 14], [-12, 13], [-5, 12], [4, 9], [5, -2], [5, -8], [10, -15], [15, -17], [21, -17], [28, -13], [35, -6]],
	[[36, -6], [43, -9], [47, -2], [51, 2], [54, 8], [56, 8], [54, 14], [55, 21], [59, 24], [60, 30], [65, 25], [66, 22], [63, 18], [58, 16], [56, 12], [58, 6], [63, 5], [70, 20], [71, 30], [69, 42], [67, 55], [72, 70], [77, 105], [73, 120], [71, 140], [69, 170], [66, 180], [62, 179], [60, 165], [56, 163], [51, 156], [59, 152], [59, 143], [53, 141], [48, 140], [43, 132], [39, 128], [35, 129], [38, 125], [40, 122], [39, 118], [37, 122], [32, 121], [28, 121], [22, 114], [21, 108], [16, 108], [10, 107], [9, 105], [13, 100], [8, 100], [2, 104], [8, 98], [16, 97], [22, 91], [20, 87], [15, 80], [8, 77], [20, 72], [25, 66], [25, 57], [30, 48], [24, 52], [26, 56], [22, 59], [12, 45], [16, 40], [28, 34], [31, 34], [36, 36], [37, 28], [40, 26], [37, 23], [40, 20], [45, 13], [41, 17], [38, 16], [44, 9], [43, 4], [37, 0]],
	[[-11, 131], [-12, 136], [-17, 141], [-11, 142], [-19, 147], [-25, 153], [-33, 152], [-38, 147], [-39, 146], [-35, 138], [-32, 133], [-34, 123], [-35, 117], [-22, 114], [-17, 122], [-14, 127]],
	[[83, -35], [80, -18], [70, -22], [65, -40], [60, -44], [66, -54], [76, -70], [82, -60]],
	[[50, -5], [51, 1], [53, 2], [56, -2], [58, -3], [58, -6], [55, -6], [53, -4]],
	[[52, -10], [55, -8], [54, -6], [52, -6]],
	[[31, 131], [34, 135], [36, 140], [41, 141], [45, 142], [43, 140], [37, 137], [34, 131]],
	[[-12, 49], [-17, 50], [-25, 47], [-25, 44], [-17, 44]],
	[[5, 95], [-5, 106], [-6, 105], [2, 98]],
	[[7, 117], [1, 119], [-4, 116], [0, 109], [4, 110]],
	[[-2, 131], [-3, 141], [-9, 147], [-9, 141], [-5, 135]],
	[[-35, 173], [-41, 175], [-47, 167], [-41, 172]],
	[[66, -23], [65, -14], [63, -19]],
	[[18, 121], [10, 126], [7, 126], [12, 120]],
	[[10, -85], [8, -77], [9, -75], [18, -72], [20, -77], [23, -82], [22, -84]],
];
const WATER: Ring[] = [
	[[47, 47], [46, 53], [40, 54], [37, 54], [37, 50], [40, 49]], // Caspian
	[[46, 31], [45, 37], [42, 41], [41, 29], [43, 28]], // Black Sea
	[[63, -94], [62, -78], [55, -77], [52, -80], [55, -88], [59, -94]], // Hudson Bay
	[[44, -88], [46, -85], [48, -88], [46, -92]], // Great Lakes, roughly
];
interface Poly { ring: Ring; s: number; n: number; w: number; e: number }
const prep = (rings: Ring[]): Poly[] => rings.map((ring) => { const lats = ring.map((p) => p[0]), lons = ring.map((p) => p[1]); return { ring, s: Math.min(...lats), n: Math.max(...lats), w: Math.min(...lons), e: Math.max(...lons) }; });
const LANDP = prep(LAND), WATERP = prep(WATER);
function inside(p: Poly, lat: number, lon: number): boolean {
	if (lat < p.s || lat > p.n || lon < p.w || lon > p.e) return false;
	let c = false; const r = p.ring;
	for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i]!, b = r[j]!; if ((a[0] > lat) !== (b[0] > lat) && lon < ((b[1] - a[1]) * (lat - a[0])) / (b[0] - a[0]) + a[1]) c = !c; }
	return c;
}

// ---- the places that must always be dry and level
const SPOTS = CITIES.map((c) => ({ lat: c.lat, lon: c.lon }));
function spotWeight(lat: number, lon: number): number {
	let best = 99; const cl = Math.cos(lat * D);
	for (const s of SPOTS) { const dl = Math.abs(lat - s.lat); if (dl > 1.2) continue; let dn = Math.abs(lon - s.lon); if (dn > 180) dn = 360 - dn; const d = Math.hypot(dl, dn * cl); if (d < best) best = d; }
	return best >= 0.9 ? 0 : best <= 0.25 ? 1 : 1 - (best - 0.25) / 0.65;
}

setEarthSpots(spotWeight);
/** Is this point land? The coast is made ragged by noise; cities are always on land. */
export function isLand(lat: number, lon: number): boolean {
	if (spotWeight(lat, lon) > 0.5) return true;
	const wl = lat + 1.6 * fbm(lat, lon, 9, 3, 7), wn = lon + 1.6 * fbm(lat, lon, 9, 3, 11) / Math.max(0.2, Math.cos(lat * D));
	if (wl < -71 + 4 * fbm(lat, lon, 6, 2, 3)) return true; // Antarctica
	if (WATERP.some((p) => inside(p, wl, wn))) return false;
	return LANDP.some((p) => inside(p, wl, wn));
}

// ---- mountain ranges [lat1, lon1, lat2, lon2, peak m, half-width deg]
const RANGES: [number, number, number, number, number, number][] = [
	[28, 75, 35, 97, 5200, 3.2], [33, 80, 36, 100, 3600, 7], // Himalaya and the high plateau
	[45, 6, 47, 14, 3000, 1.6], [42, 0, 43, -2, 2400, 1.2], [44, 22, 47, 26, 1900, 1.8], // Alps, Pyrenees, Carpathians
	[10, -73, -55, -71, 4200, 2.2], // Andes
	[35, -108, 60, -125, 2700, 3.4], [58, -135, 62, -150, 3300, 2.4], // Rockies and the Alaska ranges
	[36, -80, 44, -70, 1100, 2.2], // Appalachians
	[51, 58, 68, 62, 900, 1.5], // Urals
	[31, -9, 36, 10, 2400, 1.6], // Atlas
	[5, 36, 13, 40, 2600, 3], [-4, 30, -10, 34, 1800, 3], [-27, 28, -30, 30, 2200, 1.8], // Ethiopia, the rift, Drakensberg
	[25, 44, 36, 50, 2500, 2], [35, 52, 38, 62, 2800, 2.5], [37, 68, 40, 76, 4300, 2.5], // Zagros, Elburz, Pamir
	[-37, 146, -34, 150, 1500, 1.5], [-41, 171, -45, 168, 2600, 1], // Australian Alps, Southern Alps
	[60, 6, 69, 18, 1500, 2], [50, 128, 60, 140, 1600, 3],
];
function distSeg(lat: number, lon: number, a: [number, number, number, number, number, number]): number {
	const cl = Math.cos(lat * D), ax = a[1] * cl, ay = a[0], bx = a[3] * cl, by = a[2], px = lon * cl, py = lat;
	const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
	return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}
function rangeHeight(lat: number, lon: number, rough: number): number {
	let h = 0;
	for (const r of RANGES) { const q = r[5] * (cheapNear(lat, lon, r) ? 1 : 0); if (!q) continue; const d = distSeg(lat, lon, r) / r[5]; if (d < 2.2) h = Math.max(h, r[4] * Math.exp(-d * d) * (0.55 + 0.45 * rough)); }
	return h;
}
function cheapNear(lat: number, lon: number, r: [number, number, number, number, number, number]): boolean {
	const m = r[5] * 2.4 + 1; return lat > Math.min(r[0], r[2]) - m && lat < Math.max(r[0], r[2]) + m && lon > Math.min(r[1], r[3]) - m * 2.5 && lon < Math.max(r[1], r[3]) + m * 2.5;
}

/** The large-scale shape of the ground at a point: height in metres, and how rough it is (0 flat … 1 jagged). */
export function bigShape(lat: number, lon: number): { h: number; relief: number; land: boolean } {
	const land = isLand(lat, lon), spot = spotWeight(lat, lon);
	// how far inland (0 at the coast, 1 deep): look a few degrees around
	let around = 0; const k = 2.4, cl = Math.max(0.25, Math.cos(lat * D));
	for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; if (isLandCoarse(lat + Math.sin(a) * k, lon + (Math.cos(a) * k) / cl)) around++; }
	const inland = land ? around / 8 : 1 - around / 8;
	if (!land) { const shelf = 1 - inland, depth = -150 - 4200 * (1 - shelf) ** 1.5; return { h: depth + 700 * fbm(lat, lon, 5, 3, 21) - 300, relief: 0.05, land: false }; }
	const rough = 0.5 + 0.5 * fbm(lat, lon, 14, 3, 31), plateau = 0.5 + 0.5 * fbm(lat, lon, 3.5, 2, 41);
	let h = 40 + 380 * plateau * inland + 550 * Math.max(0, fbm(lat, lon, 8, 5, 51)) ** 1.5 * inland + rangeHeight(lat, lon, rough) * (0.4 + 0.6 * inland);
	if (lat < -68) h += 1800 + 900 * fbm(lat, lon, 4, 2, 61); // the ice sheet
	else if (lat > 60 && lon < -20 && lon > -60 && lat > 62) h += 1600 * inland; // Greenland's ice
	const flat = Math.min(1, spot * 1.2);
	h = h * (1 - flat) + (45 + 25 * fbm(lat, lon, 30, 2, 71)) * flat;
	return { h, relief: Math.min(1, 0.15 + (h / 2600) * 0.8 + rough * 0.25) * (1 - flat * 0.92), land: true };
}
function isLandCoarse(lat: number, lon: number): boolean {
	if (lat > 89 || lat < -89) return lat < 0; const wl = lat, wn = ((lon + 540) % 360) - 180;
	if (wl < -71) return true; if (WATERP.some((p) => inside(p, wl, wn))) return false; return LANDP.some((p) => inside(p, wl, wn));
}

// ---- a lattice of big shapes, cached, then bilinear + fine noise per pixel (so tiles at any zoom agree and are cheap)
const lattices = new Map<number, Map<number, { h: number; relief: number }>>();
function lattice(level: number, i: number, j: number): { h: number; relief: number } {
	let m = lattices.get(level); if (!m) { m = new Map(); lattices.set(level, m); }
	const key = i * 100003 + j; let v = m.get(key);
	if (!v) { const s = 2 ** level, b = bigShape(Math.max(-89.9, Math.min(89.9, i * s)), j * s); v = { h: b.h, relief: b.relief }; if (m.size > 60000) m.clear(); m.set(key, v); }
	return v;
}
/** Height in metres at a point, at a detail suited to a lattice spacing of 2^level degrees. */
export function procHeight(lat: number, lon: number, level = -4, xyz?: [number, number, number]): number {
	if (earthMapReady()) return heightAt('Earth', lat, lon, 10 * 2 ** level); /* the picture's Earth (worlds/earthMap.ts): the same heights the ship's physics reads */
	const s = 2 ** level, fi = lat / s, fj = lon / s, i = Math.floor(fi), j = Math.floor(fj), u = fi - i, v = fj - j;
	const a = lattice(level, i, j), b = lattice(level, i, j + 1), c = lattice(level, i + 1, j), d = lattice(level, i + 1, j + 1);
	const w0 = (1 - u) * (1 - v), w1 = (1 - u) * v, w2 = u * (1 - v), w3 = u * v;
	const h = a.h * w0 + b.h * w1 + c.h * w2 + d.h * w3, relief = a.relief * w0 + b.relief * w1 + c.relief * w2 + d.relief * w3;
	const f0 = 1 / (s * D * 2), detail = xyz ? fbmXYZ(xyz[0], xyz[1], xyz[2], f0, 3, 91) : fbm(lat, lon, f0, 3, 91);
	return h + (h > 0 ? relief * 260 * detail : 4 * detail);
}

export interface ProcTile { tile: HeightTile; rgba: Uint8ClampedArray }
const cache = new Map<string, ProcTile>(), heightCache = new Map<string, HeightTile>();
const level = (z: number) => Math.max(-9, Math.min(4, Math.floor(Math.log2(360 / 2 ** z / 16))));

/** Elevation for a map tile, made up on the spot (the ground only: about 10 ms). */
export function procHeightTile(id: TileId): HeightTile {
	const key = `${id.z}/${id.x}/${id.y}`, hit = heightCache.get(key); if (hit) return hit;
	const lv = level(id.z), heights = new Float32Array(TILE * TILE), lons = new Float64Array(TILE), lats = new Float64Array(TILE);
	for (let px = 0; px < TILE; px++) lons[px] = tileLon(id.z, id.x + (px + 0.5) / TILE);
	/* every 4th pixel is worked out, the rest blended: the ground has no detail finer than that to lose, and a tile costs ~10 ms instead of ~150 */
	const S = 4, N = TILE / S + 1, coarse = new Float32Array(N * N), xyz: [number, number, number] = [0, 0, 0];
	for (let gy = 0; gy < N; gy++) {
		const py = Math.min(TILE - 1, gy * S), lat = (lats[py] = tileLat(id.z, id.y + (py + 0.5) / TILE)), cl = Math.cos(lat * D), sz = Math.sin(lat * D);
		for (let gx = 0; gx < N; gx++) { const px = Math.min(TILE - 1, gx * S), lon = lons[px]!; xyz[0] = cl * Math.cos(lon * D); xyz[1] = cl * Math.sin(lon * D); xyz[2] = sz; coarse[gy * N + gx] = procHeight(lat, lon, lv, xyz); }
	}
	for (let py = 0; py < TILE; py++) {
		if (py % S) lats[py] = tileLat(id.z, id.y + (py + 0.5) / TILE);
		const gy = Math.min(N - 2, Math.floor(py / S)), v = Math.min(1, (py - gy * S) / S);
		for (let px = 0; px < TILE; px++) { const gx = Math.min(N - 2, Math.floor(px / S)), u = Math.min(1, (px - gx * S) / S), i0 = gy * N + gx; heights[py * TILE + px] = coarse[i0]! * (1 - u) * (1 - v) + coarse[i0 + 1]! * u * (1 - v) + coarse[i0 + N]! * (1 - u) * v + coarse[i0 + N + 1]! * u * v; }
	}
	const tile: HeightTile = { id, size: TILE, heights };
	if (heightCache.size > 200) heightCache.delete(heightCache.keys().next().value as string);
	heightCache.set(key, tile); return tile;
}

/** Elevation and a matching picture (climate colours with the slope shading) for a map tile. */
export function procTile(id: TileId): ProcTile {
	const key = `${id.z}/${id.x}/${id.y}`, hit = cache.get(key); if (hit) return hit;
	const tile = procHeightTile(id), heights = tile.heights, rgba = new Uint8ClampedArray(TILE * TILE * 4), lons = new Float64Array(TILE), lats = new Float64Array(TILE);
	for (let px = 0; px < TILE; px++) lons[px] = tileLon(id.z, id.x + (px + 0.5) / TILE);
	for (let py = 0; py < TILE; py++) lats[py] = tileLat(id.z, id.y + (py + 0.5) / TILE);
	// the climate colour changes slowly: work it out every 8 pixels and blend, then shade each pixel by its own slope
	const G = TILE / 8 + 1, grid = new Float32Array(G * G * 3);
	for (let gy = 0; gy < G; gy++) for (let gx = 0; gx < G; gx++) { const py = Math.min(TILE - 1, gy * 8), px = Math.min(TILE - 1, gx * 8), c = procColour(lats[py]!, lons[px]!, heights[py * TILE + px]!); grid.set(c, (gy * G + gx) * 3); }
	const mPerPx = (40075016 * Math.cos(tileLat(id.z, id.y + 0.5) * D)) / 2 ** id.z / TILE;
	for (let py = 0; py < TILE; py++) {
		const gy = Math.floor(py / 8), v = (py - gy * 8) / 8;
		for (let px = 0; px < TILE; px++) {
			const i = py * TILE + px, gx = Math.floor(px / 8), u = (px - gx * 8) / 8, g0 = (gy * G + gx) * 3, g1 = g0 + 3, g2 = g0 + G * 3, g3 = g2 + 3;
			const hx = heights[py * TILE + Math.min(TILE - 1, px + 1)]! - heights[py * TILE + Math.max(0, px - 1)]!, hy = heights[Math.min(TILE - 1, py + 1) * TILE + px]! - heights[Math.max(0, py - 1) * TILE + px]!;
			const sea = heights[i]! <= 0, shade = sea ? 1 : Math.max(0.45, Math.min(1.4, 1 + ((hx - hy) / Math.max(1, mPerPx * 2)) * 2.2));
			for (let k = 0; k < 3; k++) rgba[i * 4 + k] = (grid[g0 + k]! * (1 - u) * (1 - v) + grid[g1 + k]! * u * (1 - v) + grid[g2 + k]! * (1 - u) * v + grid[g3 + k]! * u * v) * shade;
			rgba[i * 4 + 3] = 255;
		}
	}
	if (cache.size > 48) cache.delete(cache.keys().next().value as string);
	const out = { tile, rgba }; cache.set(key, out); return out;
}


// ---- colour: climate from latitude, height and wetness
const mix = (a: [number, number, number], b: [number, number, number], t: number): [number, number, number] => { const k = Math.max(0, Math.min(1, t)); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; };
export type Biome = 'sea' | 'ice' | 'snow' | 'tundra' | 'desert' | 'savanna' | 'grass' | 'forest' | 'jungle' | 'rock';
/** What covers the ground here: the land-cover pack, made up. */
export function biomeAt(lat: number, lon: number, h: number): Biome {
	if (h <= 0) return 'sea';
	const alat = Math.abs(lat), temp = 1 - alat / 90 - Math.max(0, h) / 9000, band = 0.5 + 0.5 * Math.cos(lat * D * 7.2), wet = Math.max(0, Math.min(1, 0.12 + 0.8 * band + 0.3 * fbm(lat, lon, 4, 3, 81)));
	if (alat > 70 || temp < 0.1 || h > 5200) return alat > 70 ? 'ice' : 'snow';
	if (h > 3600) return 'rock';
	if (temp < 0.3) return 'tundra';
	if (wet < 0.3 && temp > 0.35) return 'desert';
	if (wet < 0.45) return 'savanna';
	if (temp > 0.72 && wet > 0.62) return 'jungle';
	return wet > 0.55 ? 'forest' : 'grass';
}
const PAL: Record<Exclude<Biome, 'sea'>, [number, number, number]> = { ice: [236, 242, 248], snow: [244, 246, 250], tundra: [128, 132, 110], desert: [168, 128, 82], savanna: [138, 126, 72], grass: [84, 118, 54], forest: [40, 80, 42], jungle: [24, 70, 36], rock: [104, 98, 92] };
/** The colour of the ground from above, 0…255 per channel. */
export function procColour(lat: number, lon: number, h: number): [number, number, number] {
	const pic = earthColour(lat, lon);
	if (pic) { // the picture's colour, with procedural grain so close-up ground is not a blur: patchy value at three scales, a little of the biome's own colour on land
		const g = 0.86 + 0.28 * (0.5 * fbm(lat, lon, 900, 2, 5) + 0.3 * fbm(lat, lon, 5000, 2, 6) + 0.2 * fbm(lat, lon, 30000, 1, 8));
		let c: [number, number, number] = pic;
		if (h > 0) { const bc = PAL[biomeAt(lat, lon, h) as Exclude<Biome, 'sea'>]; c = mix(c, bc, 0.22); { const wh = Math.min(c[0], c[1], c[2]); if (h < 1800 && Math.abs(lat) < 62 && wh > 165) c = mix(c, bc, Math.min(0.9, ((wh - 165) / 45) * 0.9)); /* the picture is a winter month: lowland snow cover would show as bare white ground at Zurich, so near-white lowland is pulled back to its biome colour */ } if (h < 12) c = mix(c, [222, 206, 160], 0.3); } else { const w = 0.93 + 0.14 * fbm(lat, lon, 3000, 2, 12); c = [c[0] * w, c[1] * w, c[2] * w]; }
		return [c[0] * g, c[1] * g, c[2] * g];
	}
	if (h <= 0) { const depth = Math.min(1, -h / 3500); return mix([54, 140, 150], [8, 30, 78], Math.sqrt(depth)); }
	const b = biomeAt(lat, lon, h), t = 0.9 + 0.2 * fbm(lat, lon, 400, 2, 99);
	let c = mix(PAL[b as Exclude<Biome, 'sea'>], PAL[b === 'desert' ? 'savanna' : 'grass'], 0.15 + 0.2 * fbm(lat, lon, 60, 2, 17));
	if (h > 2600 && b !== 'snow' && b !== 'ice') c = mix(c, PAL.rock, Math.min(1, (h - 2600) / 1400));
	if (h > 4400 && b !== 'ice') c = mix(c, PAL.snow, Math.min(1, (h - 4400) / 900));
	if (h < 12) c = mix(c, [222, 206, 160], 0.6); // beaches
	return [c[0] * t, c[1] * t, c[2] * t];
}

/** City glow on the night side, 0…1 (the night-lights pack, made up from the city table). */
export function nightLights(lat: number, lon: number): number {
	let g = 0; const cl = Math.cos(lat * D);
	for (const c of CITIES) { const dl = Math.abs(lat - c.lat); if (dl > 1.5) continue; let dn = Math.abs(lon - c.lon); if (dn > 180) dn = 360 - dn; const d = Math.hypot(dl, dn * cl), r = 0.12 + 0.08 * Math.log10(1 + c.pop); if (d < r * 3) g += Math.exp(-((d / r) ** 2)) * Math.min(1, 0.4 + c.pop / 25); }
	return Math.min(1, g);
}

/** The picture for a tile, as the image loaders return it. Browser only (it makes an ImageBitmap). */
export async function procImage(id: TileId): Promise<{ image: ImageBitmap; tile: TileId }> {
	const { rgba } = procTile(id);
	return { image: await createImageBitmap(new ImageData(new Uint8ClampedArray(rgba), TILE, TILE)), tile: id };
}
