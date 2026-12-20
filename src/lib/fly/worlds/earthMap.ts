// src/lib/fly/worlds/earthMap.ts - the Earth's look and shape from one picture (NASA Blue Marble Next Generation, equirectangular, north at
// the top, longitude -180 on the left). From the colours it works out where the land is, how dry and how rugged it looks, and gives the
// terrain a base height; the procedural detail (terrain.ts) goes on top of that, so the same picture later in 21,600 px just sharpens it.
// Nothing is read until setEarthMap() is called; before that the Earth is flat at sea level, as it used to be.

export interface EarthSample { /** 0 sea … 1 land, smooth across the coast */ land: number; /** metres, before the fine detail */ base: number; /** 0 plain … 1 mountains */ rough: number }
interface Grid { w: number; h: number; land: Float32Array; base: Float32Array; rough: Float32Array; rgb: Uint8Array }
let grid: Grid | null = null;
let source: { rgba: Uint8Array | Uint8ClampedArray; width: number; height: number } | null = null;
/** The picture the grids were made from, so a worker can build the identical Earth (earth/procClient.ts). */
export const earthMapSource = () => source;
export const earthMapReady = () => grid !== null;
/** Cities, docks and pads stand on flat ground: a weight 0…1 supplied by earth/procWorld.ts (the city table), registered when that module loads. */
let spotFn: ((lat: number, lon: number) => number) | null = null;
export const setEarthSpots = (f: (lat: number, lon: number) => number) => { spotFn = f; };
export const earthSpot = (lat: number, lon: number) => (spotFn ? spotFn(lat, lon) : 0);
export const clearEarthMap = () => { grid = null; };

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (a: number, b: number, x: number) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const MAX_GRID_W = 4096;

/** Sea, land, snow and the rest from one pixel: Blue Marble seas are blue-dominant and darker than ~140; snow and ice are light and never blue-dominant by much. */
export function classify(r: number, g: number, b: number): { land: number; snow: number; dry: number } {
	const mn = Math.min(r, g, b), sea = b - r > 14 && mn < 150 && b >= g * 0.93 ? 1 : 0, snow = mn > 150 && Math.abs(b - r) < 40 ? 1 : 0;
	return { land: sea ? 0 : 1, snow, dry: clamp01((r - b) / 90) };
}

/** Builds the land / height / ruggedness grids from RGBA pixels (rows north to south). Images wider than MAX_GRID_W are read at a stride. */
export function setEarthMap(rgba: Uint8Array | Uint8ClampedArray, width: number, height: number): void {
	source = { rgba, width, height };
	const st = Math.max(1, Math.ceil(width / MAX_GRID_W)), w = Math.floor(width / st), h = Math.floor(height / st);
	const rgb = new Uint8Array(w * h * 3), land = new Float32Array(w * h), base = new Float32Array(w * h), rough = new Float32Array(w * h), lum = new Float32Array(w * h), snow = new Float32Array(w * h), dry = new Float32Array(w * h);
	for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
		const i = ((y * st) * width + x * st) * 4, c = classify(rgba[i]!, rgba[i + 1]!, rgba[i + 2]!), k = y * w + x;
		rgb[k * 3] = rgba[i]!; rgb[k * 3 + 1] = rgba[i + 1]!; rgb[k * 3 + 2] = rgba[i + 2]!; land[k] = c.land; snow[k] = c.snow; dry[k] = c.dry; lum[k] = 0.3 * rgba[i]! + 0.59 * rgba[i + 1]! + 0.11 * rgba[i + 2]!;
	}
	for (let y = 0; y < h; y++) {
		const lat = 90 - ((y + 0.5) / h) * 180;
		for (let x = 0; x < w; x++) {
			const k = y * w + x; if (!land[k]) continue;
			// ruggedness: how mottled the colour is over a few pixels (mountains are patchy, plains smooth)
			let s = 0, s2 = 0, n = 0;
			for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const yy = Math.min(h - 1, Math.max(0, y + dy)), xx = (x + dx + w) % w, v = lum[yy * w + xx]!; s += v; s2 += v * v; n++; }
			const sd = Math.sqrt(Math.max(0, s2 / n - (s / n) ** 2)), dark = clamp01((125 - lum[k]!) / 70) * (1 - snow[k]!);
			rough[k] = clamp01(sd / 22 + 0.35 * dark);
			const ice = snow[k]! && Math.abs(lat) > 62 ? 1 : 0;
			base[k] = ice ? 1700 : 90 + 420 * dry[k]! + 1100 * rough[k]!;
		}
	}
	grid = { w, h, land, base, rough, rgb };
}

/** The picture's colour at (lat, lon), 0…255 per channel, or null before a map is set. */
export function earthColour(lat: number, lon: number): [number, number, number] | null {
	if (!grid) return null;
	const { w, h, rgb } = grid, fx = ((lon + 180) / 360) * w - 0.5, fy = ((90 - lat) / 180) * h - 0.5, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0, out: [number, number, number] = [0, 0, 0];
	const at = (x: number, y: number, c: number) => rgb[(Math.min(h - 1, Math.max(0, y)) * w + (((x % w) + w) % w)) * 3 + c]!;
	for (let c = 0; c < 3; c++) out[c] = (at(x0, y0, c) * (1 - tx) + at(x0 + 1, y0, c) * tx) * (1 - ty) + (at(x0, y0 + 1, c) * (1 - tx) + at(x0 + 1, y0 + 1, c) * tx) * ty;
	return out;
}

function bil(a: Float32Array, w: number, h: number, lat: number, lon: number): number {
	const fx = ((lon + 180) / 360) * w - 0.5, fy = ((90 - lat) / 180) * h - 0.5, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
	const at = (x: number, y: number) => a[Math.min(h - 1, Math.max(0, y)) * w + (((x % w) + w) % w)]!;
	return (at(x0, y0) * (1 - tx) + at(x0 + 1, y0) * tx) * (1 - ty) + (at(x0, y0 + 1) * (1 - tx) + at(x0 + 1, y0 + 1) * tx) * ty;
}

/** The picture's answer at (lat, lon) degrees, or null before a map is set. */
export function earthSample(lat: number, lon: number): EarthSample | null {
	if (!grid) return null;
	return { land: bil(grid.land, grid.w, grid.h, lat, lon), base: bil(grid.base, grid.w, grid.h, lat, lon), rough: bil(grid.rough, grid.w, grid.h, lat, lon) };
}
export { smooth as earthSmooth };
