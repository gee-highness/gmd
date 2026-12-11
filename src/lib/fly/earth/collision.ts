// src/lib/fly/earth/collision.ts
// Collision for the 3D city. The solids are NOT modelled separately from what is drawn: `extrudeBuildings` emits one Solid for every prism it
// draws (main block, stepped tier, spire, pad, crown), from the same ring and the same heights, so the hitboxes cannot drift from the geometry.
// A Solid is an extruded polygon (ring in lon/lat degrees, counter-clockwise; low…top in metres above the ellipsoid, the convention the sim uses).
// Pure maths, no three.js: unit-tested, and usable from a worker later.

export interface Solid {
	id: number;
	/** lon, lat pairs in degrees, counter-clockwise, open ring. */
	ring: Float64Array;
	low: number;
	top: number;
	minLon: number; maxLon: number; minLat: number; maxLat: number;
}

/** Result of a sphere test: push the sphere out along (e, n, u) by `depth` metres. `roof` is true when the contact is a top surface. */
export interface SphereHit { depth: number; e: number; n: number; u: number; roof: boolean; solid: Solid }

export function makeSolid(id: number, ring: [number, number][], low: number, top: number): Solid {
	const arr = new Float64Array(ring.length * 2);
	let minLon = Infinity, maxLon = -Infinity, minLat = Infinity, maxLat = -Infinity;
	ring.forEach(([lo, la], i) => { arr[2 * i] = lo; arr[2 * i + 1] = la; minLon = Math.min(minLon, lo); maxLon = Math.max(maxLon, lo); minLat = Math.min(minLat, la); maxLat = Math.max(maxLat, la); });
	return { id, ring: arr, low, top, minLon, maxLon, minLat, maxLat };
}

const CELL = 0.0005; // degrees ≈ 55 m north-south
const key = (ix: number, iy: number) => `${ix}/${iy}`;
const M_LAT = 110574;

export class SolidIndex {
	private cells = new Map<string, Solid[]>();
	private owners = new Map<string, Solid[]>();
	private active: Set<string> | null = null;
	private activeSig = '';
	private activeSet: Set<Solid> | null = null;
	enabled = true;

	/** Replaces the solids of `owner` (a loaded cell). */
	setOwner(owner: string, solids: Solid[]) {
		this.removeOwner(owner);
		this.owners.set(owner, solids); this.activeSig = '\u0000';
		for (const s of solids) for (let ix = Math.floor(s.minLon / CELL); ix <= Math.floor(s.maxLon / CELL); ix++) for (let iy = Math.floor(s.minLat / CELL); iy <= Math.floor(s.maxLat / CELL); iy++) {
			const k = key(ix, iy); const l = this.cells.get(k); if (l) l.push(s); else this.cells.set(k, [s]);
		}
	}
	removeOwner(owner: string) {
		const old = this.owners.get(owner); if (!old) return;
		const dead = new Set(old);
		for (const s of old) for (let ix = Math.floor(s.minLon / CELL); ix <= Math.floor(s.maxLon / CELL); ix++) for (let iy = Math.floor(s.minLat / CELL); iy <= Math.floor(s.maxLat / CELL); iy++) {
			const k = key(ix, iy), l = this.cells.get(k); if (!l) continue;
			const rest = l.filter((x) => !dead.has(x)); if (rest.length) this.cells.set(k, rest); else this.cells.delete(k);
		}
		this.owners.delete(owner); this.activeSig = '\u0000';
	}
	/** Only solids of these owners count (the cells that are actually drawn). `null` = all. */
	setActiveOwners(keys: Set<string> | null) {
		const sig = keys ? [...keys].sort().join('|') : '';
		if (sig === this.activeSig && (keys === null) === (this.active === null)) { this.active = keys; return; }
		this.active = keys; this.activeSig = sig;
		if (!keys) { this.activeSet = null; return; }
		this.activeSet = new Set(); for (const o of keys) { const l = this.owners.get(o); if (l) for (const s of l) this.activeSet.add(s); }
	}
	get size() { let n = 0; for (const o of this.owners.values()) n += o.length; return n; }

	private activeSolids(minLon: number, maxLon: number, minLat: number, maxLat: number): Solid[] {
		const out = new Set<Solid>();
		for (let ix = Math.floor(minLon / CELL); ix <= Math.floor(maxLon / CELL); ix++) for (let iy = Math.floor(minLat / CELL); iy <= Math.floor(maxLat / CELL); iy++) { const l = this.cells.get(key(ix, iy)); if (l) for (const s of l) if (!this.activeSet || this.activeSet.has(s)) out.add(s); }
		return [...out];
	}

	/** Cheap test: is any drawn solid within `rM` metres horizontally and `rM` vertically of this point? (No allocation; lets the sim skip all sphere tests in open air.) */
	near(latRad: number, lonRad: number, h: number, rM: number): boolean {
		if (!this.enabled) return false;
		const lat = (latRad * 180) / Math.PI, lon = (lonRad * 180) / Math.PI, dLon = rM / (111320 * Math.cos(latRad)), dLat = rM / M_LAT;
		for (let ix = Math.floor((lon - dLon) / CELL); ix <= Math.floor((lon + dLon) / CELL); ix++) for (let iy = Math.floor((lat - dLat) / CELL); iy <= Math.floor((lat + dLat) / CELL); iy++) {
			const l = this.cells.get(key(ix, iy)); if (!l) continue;
			for (const s of l) if (h + rM > s.low && h - rM < s.top && (!this.activeSet || this.activeSet.has(s))) return true;
		}
		return false;
	}

	/** Deepest overlap of a sphere (lat/lon in radians, h and r in metres) with any solid, or null. */
	sphere(latRad: number, lonRad: number, h: number, r: number): SphereHit | null {
		if (!this.enabled) return null;
		const lat = (latRad * 180) / Math.PI, lon = (lonRad * 180) / Math.PI;
		const kx = 111320 * Math.cos(latRad), dLon = r / kx + 1e-9, dLat = r / M_LAT + 1e-9;
		let best: SphereHit | null = null;
		for (const s of this.activeSolids(lon - dLon, lon + dLon, lat - dLat, lat + dLat)) {
			if (h + r <= s.low || h - r >= s.top) continue;
			const hit = sphereVsSolid(s, lat, lon, kx, h, r);
			if (hit && (!best || hit.depth > best.depth)) best = hit;
		}
		return best;
	}

	/** Highest roof top at a point that is at or below `hMax` (so a ship beside a tower is not lifted onto it), or null. */
	roofAt(latRad: number, lonRad: number, hMax: number): number | null {
		if (!this.enabled) return null;
		const lat = (latRad * 180) / Math.PI, lon = (lonRad * 180) / Math.PI, kx = 111320 * Math.cos(latRad);
		let top: number | null = null;
		for (const s of this.activeSolids(lon, lon, lat, lat)) {
			if (s.top > hMax || (top !== null && s.top <= top)) continue;
			if (pointInRing(s.ring, lon, lat, kx)) top = s.top;
		}
		return top;
	}
}

/** Even-odd point-in-polygon (planar metres around the point). */
export function pointInRing(ring: Float64Array, lon: number, lat: number, kx: number): boolean {
	let inside = false; const n = ring.length / 2;
	for (let i = 0, j = n - 1; i < n; j = i++) {
		const xi = (ring[2 * i] - lon) * kx, yi = (ring[2 * i + 1] - lat) * M_LAT, xj = (ring[2 * j] - lon) * kx, yj = (ring[2 * j + 1] - lat) * M_LAT;
		if ((yi > 0) !== (yj > 0) && 0 < ((xj - xi) * (0 - yi)) / (yj - yi) + xi) inside = !inside;
	}
	return inside;
}

function sphereVsSolid(s: Solid, lat: number, lon: number, kx: number, h: number, r: number): SphereHit | null {
	const ring = s.ring, n = ring.length / 2;
	// Nearest point on the outline, in planar metres with the sphere at the origin.
	let bestD2 = Infinity, cx = 0, cy = 0, ex = 0, ey = 0;
	for (let i = 0, j = n - 1; i < n; j = i++) {
		const ax = (ring[2 * j] - lon) * kx, ay = (ring[2 * j + 1] - lat) * M_LAT, bx = (ring[2 * i] - lon) * kx, by = (ring[2 * i + 1] - lat) * M_LAT;
		const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
		const t = len2 > 0 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2)) : 0;
		const px = ax + t * dx, py = ay + t * dy, d2 = px * px + py * py;
		if (d2 < bestD2) { bestD2 = d2; cx = px; cy = py; ex = dx; ey = dy; }
	}
	const inside = pointInRing(ring, lon, lat, kx);
	const dEdge = Math.sqrt(bestD2);
	if (!inside && dEdge >= r) return null;
	const penUp = s.top - (h - r); // push up onto the roof
	let wallN: [number, number], penWall: number;
	if (inside) {
		const el = Math.hypot(ex, ey) || 1; wallN = [ey / el, -ex / el]; // outward normal of a CCW ring edge
		penWall = dEdge + r;
	} else {
		wallN = dEdge > 1e-6 ? [-cx / dEdge, -cy / dEdge] : [1, 0]; // from the nearest outline point toward the sphere
		penWall = r - dEdge;
	}
	// Above the roof line (centre higher than the top) only the roof can be touched; otherwise take the shallower way out.
	if (h >= s.top || penUp <= penWall) return penUp > 0 ? { depth: penUp, e: 0, n: 0, u: 1, roof: true, solid: s } : null;
	return { depth: penWall, e: wallN[0], n: wallN[1], u: 0, roof: false, solid: s };
}
