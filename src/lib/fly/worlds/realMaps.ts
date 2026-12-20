// Real surface maps of the Moon, Mars and Mercury (NASA Solar System Treks mosaics, downloaded by
// scripts/fly-data-fetch.mjs). Equirectangular: at zoom z there are 2^(z+1) × 2^z tiles of 256 px, longitude −180 on the
// left, north at the top. A world without a downloaded map keeps its painted one.
import { LOCAL_DATA, localColourUrl } from '../earth/localData';
import { setEarthMap } from './earthMap';

export const REAL_MAPS: Record<string, string> = { Moon: 'moon', Mars: 'mars', Mercury: 'mercury' };
/** The zoom the game reads: 2048 × 1024 px for a whole world. */
export const MAP_ZOOM = 2;

export interface MapTile { url: string; x: number; y: number; size: number }
/** Where every tile of a world lands on a w-pixel-wide map. */
export function mapTiles(dir: string, z: number, w: number): MapTile[] {
	const size = w / 2 ** (z + 1);
	return Array.from({ length: 2 ** z }, (_, y) => Array.from({ length: 2 ** (z + 1) }, (_, x) => ({ url: `${LOCAL_DATA}/planets/${dir}/${z}/${y}/${x}.jpg`, x: x * size, y: y * size, size }))).flat();
}

/** Web-map rows (square, ±85°) to a whole-globe map with even latitude steps, north to south; the caps repeat the edge row. */
export function mercatorToGlobe(src: Uint8Array, size: number, height = size / 2): Uint8Array {
	const out = new Uint8Array(size * height * 4);
	for (let y = 0; y < height; y++) {
		const lat = (Math.PI / 2) * (1 - (2 * (y + 0.5)) / height), v = (1 - Math.log(Math.tan(Math.PI / 4 + lat / 2)) / Math.PI) / 2;
		const row = Math.min(size - 1, Math.max(0, Math.floor(v * size)));
		out.set(src.subarray(row * size * 4, (row + 1) * size * 4), y * size * 4);
	}
	return out;
}

/** The satellite mosaic shows open sea almost black; seen through air it is blue. Lifts only dark, blue-leaning pixels. */
export function blueSeas(p: Uint8Array): Uint8Array {
	for (let i = 0; i < p.length; i += 4) if (p[i + 2] > p[i] && p[i] < 40 && p[i + 1] < 70) { p[i] += 6; p[i + 1] += 30; p[i + 2] = Math.min(255, p[i + 2] + 62); }
	return p;
}

/** Earth from the downloaded satellite imagery (NASA Blue Marble): 8×8 web-map tiles make a 2048 px square. */
type Pix = { data: Uint8Array; width: number; height: number };
let earthOnce: Promise<Pix | null> | null = null;
export const EARTH_PICTURE = `${LOCAL_DATA}/earth/bluemarble.jpg`;
/** The Earth's picture (Blue Marble, equirectangular) read once: it is the ground you see above 1 km and it drives the terrain heights (earthMap.ts). A bigger picture dropped in at the same path is used as it is. */
function loadEarth(): Promise<Pix | null> {
	earthOnce ??= (async () => {
		const m = (await loadEarthPicture()) ?? (await loadEarthTiles());
		if (m) setEarthMap(m.data, m.width, m.height);
		return m;
	})();
	return earthOnce;
}
async function loadEarthPicture(): Promise<Pix | null> {
	try {
		const res = await fetch(EARTH_PICTURE); if (!res.ok) return null;
		const bmp = await createImageBitmap(await res.blob()), k = Math.min(1, 8192 / bmp.width), w = Math.round(bmp.width * k), h = Math.round(bmp.height * k);
		const canvas = new OffscreenCanvas(w, h), ctx = canvas.getContext('2d', { willReadFrequently: true })!; ctx.drawImage(bmp, 0, 0, w, h); bmp.close();
		return { data: new Uint8Array(ctx.getImageData(0, 0, w, h).data.buffer), width: w, height: h };
	} catch { return null; }
}
async function loadEarthTiles(): Promise<Pix | null> {
	const z = 3, n = 2 ** z, size = n * 256;
	try {
		const canvas = new OffscreenCanvas(size, size), ctx = canvas.getContext('2d', { willReadFrequently: true })!;
		await Promise.all(Array.from({ length: n * n }, async (_, i) => {
			const res = await fetch(localColourUrl({ z, x: i % n, y: Math.floor(i / n) }));
			if (!res.ok) throw new Error(`HTTP ${res.status}`);
			const bmp = await createImageBitmap(await res.blob());
			ctx.drawImage(bmp, (i % n) * 256, Math.floor(i / n) * 256, 256, 256); bmp.close();
		}));
		return { data: blueSeas(mercatorToGlobe(new Uint8Array(ctx.getImageData(0, 0, size, size).data.buffer), size)), width: size, height: size / 2 };
	} catch { return null; }
}

/**
 * The Earth as seen from orbit: the downloaded Blue Marble web-map tiles at zoom 5 turned into one 8192×4096 equirectangular picture (about 5 km a
 * pixel, three times sharper than the single picture). Built a tile row at a time, so no 8192×8192 canvas is ever needed. Null when the tiles are not here.
 */
let globeOnce: Promise<Pix | null> | null = null;
export function loadEarthGlobe(): Promise<Pix | null> {
	globeOnce ??= (async () => {
		if (typeof OffscreenCanvas === 'undefined') return null;
		const z = 5, n = 2 ** z, width = n * 256, height = width / 2;
		try {
			const out = new Uint8Array(width * height * 4), strip = new OffscreenCanvas(width, 256), ctx = strip.getContext('2d', { willReadFrequently: true })!;
			// the mercator row (0…width) behind every output row
			const src = new Float64Array(height);
			for (let y = 0; y < height; y++) { const lat = (90 - ((y + 0.5) / height) * 180) * Math.PI / 180, c = Math.max(-1.4844, Math.min(1.4844, lat)); src[y] = Math.min(width - 1, Math.max(0, ((1 - Math.log(Math.tan(c) + 1 / Math.cos(c)) / Math.PI) / 2) * width)); }
			let y = 0;
			for (let ty = 0; ty < n && y < height; ty++) {
				await Promise.all(Array.from({ length: n }, async (_, tx) => {
					const res = await fetch(localColourUrl({ z, x: tx, y: ty }));
					if (!res.ok) throw new Error(`HTTP ${res.status}`);
					const bmp = await createImageBitmap(await res.blob()); ctx.drawImage(bmp, tx * 256, 0, 256, 256); bmp.close();
				}));
				const px = ctx.getImageData(0, 0, width, 256).data;
				for (; y < height && src[y] < (ty + 1) * 256; y++) out.set(px.subarray(Math.floor(src[y] - ty * 256) * width * 4, (Math.floor(src[y] - ty * 256) + 1) * width * 4), y * width * 4);
			}
			return { data: blueSeas(out), width, height };
		} catch { return null; }
	})();
	return globeOnce;
}

/** RGBA pixels of the real map of `id`, rows north to south, or null if it is not on this computer. */
export async function loadRealMap(id: string): Promise<{ data: Uint8Array; width: number; height: number } | null> {
	if (typeof OffscreenCanvas === 'undefined') return null;
	if (id === 'Earth') return loadEarth();
	const dir = REAL_MAPS[id];
	if (!dir) return null;
	const width = 256 * 2 ** (MAP_ZOOM + 1), height = width / 2;
	try {
		const canvas = new OffscreenCanvas(width, height), ctx = canvas.getContext('2d', { willReadFrequently: true })!;
		await Promise.all(mapTiles(dir, MAP_ZOOM, width).map(async (t) => {
			const res = await fetch(t.url);
			if (!res.ok) throw new Error(`HTTP ${res.status}`);
			const bmp = await createImageBitmap(await res.blob());
			ctx.drawImage(bmp, t.x, t.y, t.size, t.size); bmp.close();
		}));
		return { data: new Uint8Array(ctx.getImageData(0, 0, width, height).data.buffer), width, height };
	} catch { return null; }
}
