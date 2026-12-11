// src/lib/fly/earth/buildings.ts
// Cities as 3D boxes. OpenStreetMap building outlines (ODbL, © OpenStreetMap contributors) are extruded to their mapped or estimated height
// and placed on the real terrain. This file is pure: Overpass JSON in, typed arrays out (no network, no three.js objects), so it runs in a
// worker and is tested on fixtures. Live fetching lives in manager.ts.
//
// What it is NOT: it ignores multipolygon relations with holes (courtyards fill in), roof shapes (all roofs are flat), and building:part
// detail. Heights come from OSM `height` / `building:levels` where mapped and are ESTIMATES (by building type) elsewhere; the HUD says so.

import * as THREE from 'three';
import { type Vec3, geodeticToEcef, rad } from './geo';
import { type Solid, makeSolid } from './collision';
import { STYLES, hash01, pickStyle, wallColour } from './future/styles';

export interface Footprint {
	id: number;
	/** Ring as [lon, lat] degrees, open (first ≠ last). */
	ring: [number, number][];
	/** Metres from the base to the roof. */
	height: number;
	/** True when the height is a guess from the building type rather than mapped. */
	estimated: boolean;
	kind: string;
}

export const CELL_DEG = 0.01; // ≈ 1.1 km × 0.8 km cells
export interface Cell { ix: number; iy: number }
export const cellOf = (latDeg: number, lonDeg: number): Cell => ({ ix: Math.floor(lonDeg / CELL_DEG), iy: Math.floor(latDeg / CELL_DEG) });
export const cellKey = (c: Cell) => `${c.ix}/${c.iy}`;
export const cellBounds = (c: Cell) => ({ west: c.ix * CELL_DEG, east: (c.ix + 1) * CELL_DEG, south: c.iy * CELL_DEG, north: (c.iy + 1) * CELL_DEG });

export const OVERPASS_ENDPOINTS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];

/** Overpass QL for every building outline in a cell (ways only; geometry inline). */
export function overpassQuery(c: Cell): string {
	const b = cellBounds(c);
	return `[out:json][timeout:25];way["building"](${b.south},${b.west},${b.north},${b.east});out tags geom;`;
}

// Typical storey-based defaults (metres) when nothing is mapped. Documented estimates.
const DEFAULT_HEIGHT: Record<string, number> = {
	house: 7, detached: 7, semidetached_house: 7, terrace: 8, residential: 12, apartments: 18, dormitory: 15, hotel: 24, commercial: 16, retail: 8, office: 28,
	industrial: 9, warehouse: 8, garage: 3, garages: 3, shed: 3, hut: 3, cabin: 4, church: 18, cathedral: 38, school: 11, university: 16, hospital: 20, civic: 14,
	public: 12, train_station: 12, stadium: 30, tower: 40, roof: 4, yes: 9,
};

/** Parse an OSM height value ("12", "12.5 m", "40 ft", "40'") to metres, or null. */
export function parseHeight(v: string | undefined): number | null {
	if (!v) return null;
	const m = /^\s*(-?\d+(?:[.,]\d+)?)\s*(m|ft|feet|')?\s*$/i.exec(v);
	if (!m) return null;
	const n = parseFloat(m[1].replace(',', '.'));
	if (!Number.isFinite(n) || n <= 0) return null;
	return m[2] && /^(ft|feet|')$/i.test(m[2]) ? n * 0.3048 : n;
}

/** Deterministic ±15 % variety from the way id so estimated blocks do not look cloned. */
const jitter = (id: number) => 0.85 + 0.3 * (((Math.imul(id | 0, 2654435761) >>> 0) % 1000) / 1000);

export function buildingHeight(tags: Record<string, string>, id: number): { height: number; estimated: boolean } {
	const h = parseHeight(tags.height) ?? parseHeight(tags['building:height']);
	if (h) return { height: Math.min(h, 900), estimated: false };
	const levels = parseFloat(tags['building:levels'] ?? '');
	if (Number.isFinite(levels) && levels > 0) return { height: Math.min(levels * 3.2 + (tags['roof:levels'] ? 1.5 : 0.8), 900), estimated: false };
	const kind = tags.building ?? 'yes';
	return { height: (DEFAULT_HEIGHT[kind] ?? DEFAULT_HEIGHT.yes) * jitter(id), estimated: true };
}

interface OverpassWay { type: string; id: number; tags?: Record<string, string>; geometry?: { lat: number; lon: number }[] }

/** Overpass JSON → footprints. Skips degenerate, tiny and non-closed rings. */
export function parseOverpass(json: { elements?: OverpassWay[] }, opts: { minArea?: number; max?: number } = {}): Footprint[] {
	const out: Footprint[] = [];
	for (const el of json.elements ?? []) {
		if (el.type !== 'way' || !el.geometry || el.geometry.length < 4) continue;
		const g = el.geometry;
		const closed = g[0].lat === g[g.length - 1].lat && g[0].lon === g[g.length - 1].lon;
		if (!closed) continue;
		const ring = g.slice(0, -1).map((p) => [p.lon, p.lat] as [number, number]);
		if (ring.length < 3 || ringAreaM2(ring) < (opts.minArea ?? 8)) continue;
		const tags = el.tags ?? {};
		const { height, estimated } = buildingHeight(tags, el.id);
		out.push({ id: el.id, ring, height, estimated, kind: tags.building ?? 'yes' });
		if (out.length >= (opts.max ?? 6000)) break;
	}
	return out;
}

/** Planar area (m²) of a small lon/lat ring (equirectangular at its own latitude). */
export function ringAreaM2(ring: [number, number][]): number {
	const lat0 = ring.reduce((s, p) => s + p[1], 0) / ring.length;
	const kx = 111320 * Math.cos(rad(lat0)), ky = 110574;
	let a = 0;
	for (let i = 0; i < ring.length; i++) { const [x1, y1] = ring[i], [x2, y2] = ring[(i + 1) % ring.length]; a += x1 * kx * y2 * ky - x2 * kx * y1 * ky; }
	return Math.abs(a) / 2;
}

export interface BuildingGeometry {
	/** Absolute ECEF centre of the cell. */
	center: Vec3;
	/** Positions relative to `center`, in ECEF axes (the same convention as terrain tiles). */
	positions: Float32Array;
	normals: Float32Array;
	colors: Float32Array;
	indices: Uint32Array;
	/** Future-city extras (empty unless `future` was requested): per-vertex wall coordinates (metres along the wall, metres above the base). */
	uvs: Float32Array;
	/** Per-vertex facade data: (building seed 0..1, surface 0 wall / 1 roof / 2 glowing solid, neon amount 0..1, building height m). */
	fx: Float32Array;
	/** One collision solid per drawn prism, from the same rings and heights as the mesh (see collision.ts). */
	solids: Solid[];
	buildings: number;
	triangles: number;
	tallest: number;
}

const PALETTE: Record<string, number[][]> = {
	residential: [[0.78, 0.7, 0.62], [0.72, 0.62, 0.55], [0.82, 0.78, 0.7]],
	commercial: [[0.62, 0.66, 0.7], [0.7, 0.73, 0.76], [0.55, 0.6, 0.66]],
	industrial: [[0.58, 0.58, 0.56], [0.65, 0.64, 0.6]],
	civic: [[0.8, 0.76, 0.68], [0.72, 0.7, 0.66]],
};
const GROUP: Record<string, string> = { house: 'residential', detached: 'residential', terrace: 'residential', semidetached_house: 'residential', apartments: 'residential', residential: 'residential', dormitory: 'residential', office: 'commercial', commercial: 'commercial', retail: 'commercial', hotel: 'commercial', industrial: 'industrial', warehouse: 'industrial', garage: 'industrial', garages: 'industrial', church: 'civic', cathedral: 'civic', school: 'civic', university: 'civic', hospital: 'civic', civic: 'civic', public: 'civic' };

/**
 * Extrude footprints into box-like prisms. `ground(lat, lon)` gives terrain height in metres (degrees in); a building's base is the
 * lowest ground under its outline so slopes never leave it floating, and walls reach 2 m below that to hide the slope gap.
 */
export function extrudeBuildings(footprints: Footprint[], cell: Cell, ground: (latDeg: number, lonDeg: number) => number, opts: { future?: boolean } = {}): BuildingGeometry {
	const future = !!opts.future;
	const b = cellBounds(cell);
	const center = geodeticToEcef(rad((b.north + b.south) / 2), rad((b.east + b.west) / 2), 0);
	const pos: number[] = [], nrm: number[] = [], col: number[] = [], idx: number[] = [], uvs: number[] = [], fxs: number[] = [];
	let tallest = 0, count = 0, curId = 0;
	const solids: Solid[] = [];
	const lin = (c: number) => Math.pow(c, 2.2);
	const rel = (lat: number, lon: number, h: number) => { const p = geodeticToEcef(rad(lat), rad(lon), h); return [p[0] - center[0], p[1] - center[1], p[2] - center[2]]; };

	/** Emits one prism (walls + flat top) from a CCW ring between two heights. `surface`: 0 normal facade, 2 glowing solid. */
	const prism = (ring: [number, number][], lowZ: number, topZ: number, upC: THREE.Vector3, tint: number[], roofTint: number[], seed: number, neon: number, surface: number, buildingH: number) => {
		const n = ring.length;
		solids.push(makeSolid(curId, ring, lowZ, topZ)); // the hitbox is the prism that is about to be drawn
		const lat0 = ring.reduce((s2, p) => s2 + p[1], 0) / n;
		const kx = 111320 * Math.cos(rad(lat0)), ky = 110574;
		let run = 0;
		for (let i = 0; i < n; i++) {
			const [lon1, lat1] = ring[i], [lon2, lat2] = ring[(i + 1) % n];
			const a2 = rel(lat1, lon1, lowZ), bq = rel(lat2, lon2, lowZ), c = rel(lat2, lon2, topZ), d = rel(lat1, lon1, topZ);
			const e = new THREE.Vector3(bq[0] - a2[0], bq[1] - a2[1], bq[2] - a2[2]);
			const nn = new THREE.Vector3().crossVectors(e, upC).normalize();
			const len = Math.hypot((lon2 - lon1) * kx, (lat2 - lat1) * ky);
			const v0 = pos.length / 3;
			const corners: [number[], number, number][] = [[a2, run, 0], [bq, run + len, 0], [c, run + len, topZ - lowZ], [d, run, topZ - lowZ]];
			for (const [p, u, v] of corners) {
				pos.push(p[0], p[1], p[2]); nrm.push(nn.x, nn.y, nn.z);
				const sh = 0.92 + 0.08 * (v > 0 ? 1 : 0);
				col.push(lin(tint[0] * sh), lin(tint[1] * sh), lin(tint[2] * sh));
				if (future) { uvs.push(u, v + (lowZ === 0 ? 0 : 0)); fxs.push(seed, surface, neon, buildingH); }
			}
			idx.push(v0, v0 + 1, v0 + 2, v0, v0 + 2, v0 + 3);
			run += len;
		}
		const cLat = lat0, cLon = ring.reduce((s2, p) => s2 + p[0], 0) / n;
		const contour = ring.map(([lon, lat]) => new THREE.Vector2((lon - cLon) * kx, (lat - cLat) * ky));
		const tris = THREE.ShapeUtils.triangulateShape(contour, []);
		const roofBase = pos.length / 3;
		for (let i = 0; i < n; i++) {
			const [lon, lat] = ring[i], p = rel(lat, lon, topZ);
			pos.push(p[0], p[1], p[2]); nrm.push(upC.x, upC.y, upC.z);
			col.push(lin(roofTint[0]), lin(roofTint[1]), lin(roofTint[2]));
			if (future) { uvs.push((lon - cLon) * kx, (lat - cLat) * ky); fxs.push(seed, surface === 2 ? 2 : 1, neon, buildingH); }
		}
		for (const t of tris) idx.push(roofBase + t[0], roofBase + t[1], roofBase + t[2]);
	};
	const scaled = (ring: [number, number][], cLon: number, cLat: number, k: number): [number, number][] => ring.map(([lo, la]) => [cLon + (lo - cLon) * k, cLat + (la - cLat) * k]);
	const square = (cLon: number, cLat: number, half: number): [number, number][] => {
		const dLon = half / (111320 * Math.cos(rad(cLat))), dLat = half / 110574;
		return [[cLon - dLon, cLat - dLat], [cLon + dLon, cLat - dLat], [cLon + dLon, cLat + dLat], [cLon - dLon, cLat + dLat]];
	};

	for (const f of footprints) {
		curId = f.id;
		let ring = f.ring;
		// Make the ring counter-clockwise in (lon, lat) so the winding is known.
		let area2 = 0;
		for (let i = 0; i < ring.length; i++) { const [x1, y1] = ring[i], [x2, y2] = ring[(i + 1) % ring.length]; area2 += x1 * y2 - x2 * y1; }
		if (area2 < 0) ring = [...ring].reverse();
		const n = ring.length;
		let base = Infinity;
		for (const [lon, lat] of ring) base = Math.min(base, Math.max(0, ground(lat, lon)));
		const lowZ = base - 2, topZ = base + f.height;
		const centLat = ring.reduce((s, p) => s + p[1], 0) / n, centLon = ring.reduce((s, p) => s + p[0], 0) / n;
		const upC = new THREE.Vector3(Math.cos(rad(centLat)) * Math.cos(rad(centLon)), Math.cos(rad(centLat)) * Math.sin(rad(centLon)), Math.sin(rad(centLat)));

		if (!future) {
			const group = PALETTE[GROUP[f.kind] ?? 'commercial'] ?? PALETTE.commercial;
			const tint = group[Math.abs(f.id) % group.length];
			prism(ring, lowZ, topZ, upC, tint, [tint[0] * 0.78, tint[1] * 0.78, tint[2] * 0.78], 0, 0, 0, f.height);
		} else if (f.kind === 'tether') {
			// Orbital-lift tether anchor: a dark steel shaft with glowing bands every 150 m and a lit cap (the cable climbs from here).
			const steel = [0.2, 0.22, 0.28], glow = [0.1, 0.85, 1.0], seed = STYLES.findIndex((s) => s.id === 'koyo') + 0.5, side = Math.sqrt(ringAreaM2(ring)) / 2;
			prism(ring, lowZ, topZ, upC, steel, steel, seed, 0.3, 0, f.height);
			for (let z = 75; z < f.height; z += 150) prism(square(centLon, centLat, side * 1.04), base + z, base + z + 6, upC, glow, glow, seed, 1, 2, z + 6);
			prism(square(centLon, centLat, side * 0.7), topZ, topZ + 40, upC, glow, glow, seed, 1, 2, f.height + 40);
			tallest = Math.max(tallest, f.height + 40);
		} else if (f.kind === 'arcology') {
			// Arcology: a stepped ziggurat city-in-a-building, three set-backs, greened terraces.
			const seed = STYLES.findIndex((s) => s.id === 'helix') + 0.5, wall = [0.86, 0.9, 0.86], green = [0.18, 0.42, 0.18];
			const tiers = [1, 0.74, 0.5, 0.28];
			for (let i = 0; i < tiers.length; i++) {
				const z0 = (f.height * i) / tiers.length, z1 = (f.height * (i + 1)) / tiers.length;
				prism(scaled(ring, centLon, centLat, tiers[i]), base + z0 - (i ? 0.2 : 2), base + z1, upC, wall, green, seed, 0.8, 0, z1);
			}
		} else if (f.kind === 'dock') {
			// Launch Dock: a dark steel tower with glass bands, a wider cantilevered flat pad on top, a glowing H marker and a corner beacon mast.
			const steel = [0.16, 0.19, 0.26], cyan = [0.1, 0.85, 1.0], seed = STYLES.findIndex((s) => s.id === 'koyo') + 0.5;
			prism(ring, lowZ, topZ, upC, steel, steel, seed, 1, 0, f.height);
			const slab = scaled(ring, centLon, centLat, 1.3);
			prism(slab, topZ - 3, topZ + 0.4, upC, [0.22, 0.25, 0.32], [0.2, 0.22, 0.28], seed, 0.2, 0, f.height + 0.4);
			const sz = Math.sqrt(ringAreaM2(ring));
			prism(square(centLon, centLat, sz * 0.22), topZ + 0.3, topZ + 0.5, upC, cyan, cyan, seed, 1, 2, f.height + 0.5);
			const cx = centLon + (slab[2][0] - centLon) * 0.92, cy = centLat + (slab[2][1] - centLat) * 0.92;
			prism(square(cx, cy, 0.8), topZ + 0.3, topZ + 28, upC, cyan, cyan, seed, 1, 2, f.height + 28);
			tallest = Math.max(tallest, f.height + 28);
		} else {
			const st = pickStyle(f.id, f.kind, centLat, centLon);
			const wall = wallColour(st, f.id), seed = STYLES.indexOf(st) + 0.999 * hash01(f.id * 7 + 11);
			const roofCol = st.roof === 'garden' ? [0.18, 0.4, 0.16] : [wall[0] * 0.55, wall[1] * 0.55, wall[2] * 0.55];
			const neon = st.glass > 0.5 ? 1 : 0.6;
			const tall = f.height >= st.minTall;
			// Tiered tops step the tower in twice (a classic skyline silhouette); other kits keep the main block's top.
			let top = topZ, tierRing = ring;
			if (st.roof === 'tiered' && tall && n <= 12) {
				const h1 = Math.min(f.height * 0.18, 30);
				prism(ring, lowZ, topZ, upC, wall, wall, seed, neon, 0, f.height);
				tierRing = scaled(ring, centLon, centLat, 0.72);
				prism(tierRing, topZ - 0.2, topZ + h1, upC, wall.map((c) => Math.min(1, c * 1.06)), roofCol, seed, neon, 0, f.height + h1);
				top = topZ + h1; tallest = Math.max(tallest, f.height + h1);
			} else {
				prism(ring, lowZ, topZ, upC, wall, roofCol, seed, neon, 0, f.height);
			}
			const half = Math.min(4, Math.sqrt(ringAreaM2(ring)) * 0.18);
			if (st.roof === 'spire' && tall) {
				const hs = 10 + 18 * hash01(f.id * 3 + 5);
				prism(square(centLon, centLat, 0.9), top - 0.2, top + hs, upC, st.accent, st.accent, seed, 1, 2, f.height + hs);
				tallest = Math.max(tallest, f.height + hs);
			} else if (st.roof === 'pad' && f.height >= st.minTall && ringAreaM2(ring) > 400) {
				prism(square(centLon, centLat, Math.max(2.5, half * 1.6)), top - 0.2, top + 0.45, upC, st.accent, st.accent, seed, 1, 2, f.height + 0.45);
			} else if (st.roof === 'crown' && tall && n <= 12) {
				const rim = scaled(ring, centLon, centLat, 0.85);
				prism(rim, top - 0.2, top + 1.6, upC, [0.1, 0.12, 0.2], [0.07, 0.09, 0.14], seed, 0.4, 0, f.height + 1.6);
			}
		}
		if (future) {
			// Hologram screens: tall towers (~1 in 6) carry a projected billboard standing off one wall; docks carry a big one. A thin real prism,
			// so its hitbox is the panel you see.
			const dock = f.kind === 'dock';
			if ((dock || (f.height >= 70 && hash01(f.id * 41 + 13) < 0.16)) && n >= 4) {
				const e = Math.floor(hash01(f.id * 59 + 3) * n) % n, A = ring[e], B = ring[(e + 1) % n], mLon = 111320 * Math.cos(rad(centLat)), mLat = 110574;
				const dx = (B[0] - A[0]) * mLon, dy = (B[1] - A[1]) * mLat, len = Math.hypot(dx, dy);
				if (len > 10) {
					const ux = dx / len, uy = dy / len, nx = uy, ny = -ux, w = Math.min(dock ? 34 : 22, len * 0.8), th = 0.5, off = 0.7;
					const mx = (A[0] + B[0]) / 2, my = (A[1] + B[1]) / 2, hgt = dock ? 16 : 9 + 7 * hash01(f.id * 7 + 2), z0 = base + f.height * (dock ? 0.7 : 0.45 + 0.25 * hash01(f.id * 3 + 1));
					const P = (s: number, o: number): [number, number] => [mx + ((ux * s + nx * o) / mLon), my + ((uy * s + ny * o) / mLat)];
					const panel: [number, number][] = [P(-w / 2, off), P(w / 2, off), P(w / 2, off + th), P(-w / 2, off + th)];
					const cc = [0.1, 0.8, 0.9];
					prism(panel, z0, z0 + hgt, upC, cc, cc, STYLES.findIndex((s2) => s2.id === (dock ? 'koyo' : 'nova')) + 0.999 * hash01(f.id * 11 + 5), 1, 3, f.height);
				}
			}
		}
		tallest = Math.max(tallest, f.height); count++;
	}
	return {
		center, positions: new Float32Array(pos), normals: new Float32Array(nrm), colors: new Float32Array(col), indices: new Uint32Array(idx),
		uvs: new Float32Array(uvs), fx: new Float32Array(fxs), solids,
		buildings: count, triangles: idx.length / 3, tallest,
	};
}
