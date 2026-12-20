// src/lib/fly/earth/buildingsLayer.ts
// Streams the 3D cities: when the ship is low, the 1 km cells around it are fetched from Overpass (OpenStreetMap outlines, ODbL), extruded into
// boxes on the real terrain and shown. One request at a time with back-off and a second endpoint, bounded cache, everything released through
// the tracker. If the service is unreachable the world simply has no buildings (flagged, never a crash).

import { timed } from '../perf/trace';
import * as THREE from 'three';
import { LOCAL_DATA } from './localData';
import { type Cell, CELL_DEG, OVERPASS_ENDPOINTS, cellKey, cellOf, extrudeBuildings, overpassQuery, parseOverpass } from './buildings';
import type { LocalFrame } from './frame';
import { ResourceTracker, geometryBytes } from '../stream';
import { proceduralFootprints } from './future/procCity';
import { SolidIndex } from './collision';
import { applyFacade, makeFacadeUniforms } from './future/facade';

export interface BuildingStats { cells: number; buildings: number; loading: boolean; failed: number; estimatedShare: number }

interface CellRec { cell: Cell; key: string; state: 'idle' | 'loading' | 'ready' | 'failed'; mesh?: THREE.Mesh; center?: [number, number, number]; far?: boolean; retryAt: number; lastUsed: number; buildings: number; estimated: number; abort?: AbortController }

export interface BuildingsDeps {
	/** Returns Overpass JSON for the query. */
	fetchJson(query: string, signal: AbortSignal): Promise<{ elements?: unknown[] }>;
}

export const overpassFetch: BuildingsDeps['fetchJson'] = async (query, signal) => {
	let last: unknown;
	for (const url of OVERPASS_ENDPOINTS) {
		try {
			const res = await fetch(url, { method: 'POST', body: 'data=' + encodeURIComponent(query), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, signal });
			if (!res.ok) throw new Error(`Overpass HTTP ${res.status}`);
			return await res.json();
		} catch (e) { last = e; if (signal.aborted) throw e; }
	}
	throw last instanceof Error ? last : new Error('Overpass unreachable');
};

/** Half the height, in degrees, of the box of real buildings downloaded round each home city. */
export const CITY_BOX_DEG = 0.006;

interface Outlines { elements?: unknown[] }
/**
 * The downloaded buildings first: a cell whose middle lies in a home city's box is answered from this computer, anything
 * else (or a city not downloaded) goes to `next`.
 */
export function localBuildings(next: BuildingsDeps['fetchJson'], hubs: { id: string; lat: number; lon: number }[], load = (id: string) => fetch(`${LOCAL_DATA}/buildings/${id}.json`).then((r) => (r.ok ? (r.json() as Promise<Outlines>) : null))): BuildingsDeps['fetchJson'] {
	const files = new Map<string, Promise<Outlines | null>>();
	return async (query, signal) => {
		const box = /\((-?[\d.e+-]+),(-?[\d.e+-]+),(-?[\d.e+-]+),(-?[\d.e+-]+)\)/.exec(query);
		if (box) {
			const [s, w, n, e] = box.slice(1).map(Number) as [number, number, number, number], lat = (s + n) / 2, lon = (w + e) / 2;
			const hub = hubs.find((h) => Math.abs(lat - h.lat) < CITY_BOX_DEG && Math.abs(lon - h.lon) < CITY_BOX_DEG / Math.cos((h.lat * Math.PI) / 180));
			if (hub) {
				let file = files.get(hub.id);
				if (!file) files.set(hub.id, (file = load(hub.id).catch(() => null)));
				const data = await file;
				if (data?.elements) {
					type Way = { geometry?: { lat: number; lon: number }[] };
					return { elements: (data.elements as Way[]).filter((el) => { const p = el.geometry?.[0]; return !!p && p.lat >= s && p.lat < n && p.lon >= w && p.lon < e; }) };
				}
			}
		}
		return next(query, signal);
	};
}

/** A lift platform is 200 m square (141 m to its corner), with 100 m of open ground round it. */
export const LIFT_CLEAR_M = 245;

/** True if any part of the outline ([lon, lat] degrees) comes within `r` metres of the point, or the outline surrounds it. */
export function footprintWithin(ring: [number, number][], lat: number, lon: number, r: number): boolean {
	const ky = 110574, kx = 111320 * Math.cos((lat * Math.PI) / 180);
	let inside = false;
	for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
		const ax = (ring[j][0] - lon) * kx, ay = (ring[j][1] - lat) * ky, bx = (ring[i][0] - lon) * kx, by = (ring[i][1] - lat) * ky;
		const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
		if (Math.hypot(ax + t * dx, ay + t * dy) < r) return true; // an edge comes too close
		if (ay > 0 !== by > 0 && ax + ((0 - ay) / (by - ay)) * (bx - ax) > 0) inside = !inside;
	}
	return inside;
}

export class BuildingsLayer {
	readonly root = new THREE.Group();
	private recs = new Map<string, CellRec>();
	private material: THREE.Material;
	/** Shared with the facade shader: set `facade.uNight.value` (0 day … 1 night) and `facade.uTime.value` every frame. */
	readonly facade = makeFacadeUniforms();
	private busy = false;
	private disposed = false;
	enabled = true;
	private clearZones: { points: [number, number][]; r: number } | null = null;
	/** No buildings within `r` metres of any of these points [lat, lon] (landing lifts). Cells already built are rebuilt. */
	keepOut(points: [number, number][], r: number) {
		this.clearZones = { points, r };
		for (const rec of [...this.recs.values()]) if (rec.state !== 'loading') this.drop(rec);
	}
	/** Half-width in cells of the block of cells held (cheap devices lower it). */
	reach = 4;
	private procBudget = 0;
	/** Collision solids of the drawn cells, built from the very prisms that were extruded (earth/collision.ts). */
	readonly solids = new SolidIndex();

	constructor(private deps: BuildingsDeps, private tracker: ResourceTracker, private ground: (latDeg: number, lonDeg: number) => number | null, private maxCells = 16, cheap = false) {
		this.material = cheap ? new THREE.MeshLambertMaterial({ vertexColors: true }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.02 });
		applyFacade(this.material, this.facade);
		this.tracker.track(this.material, 'buildings', 'material');
	}

	/** Which cells to hold for a ship at lat/lon (deg) and altitude above ground (m): a wide block so a city reads as built up to the horizon (9×9 low, 7×7 mid, 5×5 high; fewer on cheap devices), none above 3 km. */
	cellsFor(latDeg: number, lonDeg: number, agl: number): Cell[] {
		if (!this.enabled || agl > 3000) return [];
		const c = cellOf(latDeg, lonDeg);
		const R = Math.min(this.reach, agl > 1500 ? 2 : agl > 600 ? 3 : 4);
		const out: Cell[] = [];
		for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) out.push({ ix: c.ix + dx, iy: c.iy + dy });
		return out.sort((p, q) => Math.hypot(p.ix - c.ix, p.iy - c.iy) - Math.hypot(q.ix - c.ix, q.iy - c.iy)); // nearest first
	}

	private buildQ: { r: CellRec; json: unknown }[] = [];
	private lastBuildMs = 0;
	update(frame: LocalFrame, latDeg: number, lonDeg: number, agl: number, now: number, groundReady: boolean) {
		if (this.disposed) return;
		const wanted = this.cellsFor(latDeg, lonDeg, agl);
		const keys = new Set(wanted.map(cellKey));
		for (const r of this.recs.values()) { if (r.mesh) r.mesh.visible = keys.has(r.key); }
		this.solids.setActiveOwners(this.enabled ? keys : new Set()); // only what is drawn can be hit
		const here = cellOf(latDeg, lonDeg);
		this.procBudget = 1; // one cell built per frame at most (mapped or procedural), and only when the last one was cheap: no hitch while a city fills in
		const q = this.buildQ.shift();
		if (q && !this.disposed && this.recs.get(q.r.key) === q.r) { timed('buildings-mapped', () => this.build(q.r, q.json ? parseOverpass(q.json as Parameters<typeof parseOverpass>[0]) : [])); q.r.state = q.json ? 'ready' : 'failed'; if (!q.json) q.r.retryAt = now + 60000; this.procBudget = 0; }
		if (this.lastBuildMs > 30) { this.procBudget = 0; this.lastBuildMs *= 0.5; } // a heavy cell was just built: rest a few frames
		for (const c of wanted) {
			const key = cellKey(c);
			const nr = agl > 1500 ? 0 : 1, near = Math.abs(c.ix - here.ix) <= nr && Math.abs(c.iy - here.iy) <= nr; // mapped data only close in
			let r = this.recs.get(key);
			if (!r) { r = { cell: c, key, state: 'idle', retryAt: 0, lastUsed: now, buildings: 0, estimated: 0 }; this.recs.set(key, r); }
			r.lastUsed = now;
			if (near && r.far && r.state === 'ready') { this.clear(r); r.state = 'idle'; r.far = false; } // flown close: upgrade to mapped data
			if (groundReady && r.state === 'idle') {
				if (near) { if (!this.busy) this.load(r, now); }
				else if (this.procBudget > 0) { this.procBudget--; r.far = true; const t0 = performance.now(); timed('buildings-proc', () => this.build(r, [])); this.lastBuildMs = performance.now() - t0; r.state = 'ready'; }
			} else if (groundReady && r.state === 'failed' && now > r.retryAt && near && !this.busy) this.load(r, now);
			if (r.mesh && r.center) { r.mesh.visible = true; frame.toLocal(r.center, r.mesh.position); r.mesh.quaternion.copy(frame.qInv); }
		}
		if (this.recs.size > this.maxCells) {
			const old = [...this.recs.values()].filter((r) => !keys.has(r.key) && r.state !== 'loading').sort((a, b) => a.lastUsed - b.lastUsed);
			for (let i = 0; i < this.recs.size - this.maxCells && i < old.length; i++) this.drop(old[i]);
		}
	}

	private load(r: CellRec, now: number) {
		r.state = 'loading'; this.busy = true;
		const ac = new AbortController(); r.abort = ac;
		const timer = setTimeout(() => ac.abort(), 25000);
		this.deps.fetchJson(overpassQuery(r.cell), ac.signal).then((json) => {
			clearTimeout(timer);
			this.busy = false;
			if (this.disposed) return;
			this.buildQ.push({ r, json }); // built in the frame loop, one cell a frame, not here
		}).catch(() => {
			clearTimeout(timer);
			this.busy = false;
			if (this.disposed) return;
			this.buildQ.push({ r, json: null }); // no map data: the procedural 2185 skyline stands in (built in the frame loop), and the cell tries the map again later
		});
	}

	/** Mapped buildings where the map has them; a procedural 2185 skyline where it does not. Launch Docks are always added. */
	private build(r: CellRec, mapped: ReturnType<typeof parseOverpass>) {
		this.clear(r);
		const z = this.clearZones;
		const fps = [...mapped, ...proceduralFootprints(r.cell, { fill: mapped.length < 15, isLand: (la, lo) => (this.ground(la, lo) ?? 0) > 0.5 })]
			.filter((f) => !z || !z.points.some(([la, lo]) => footprintWithin(f.ring, la, lo, z.r)));
		const geo = extrudeBuildings(fps, r.cell, (la, lo) => this.ground(la, lo) ?? 0, { future: true });
		this.solids.setOwner(r.key, geo.solids);
		r.buildings = geo.buildings; r.estimated = fps.filter((f) => f.estimated).length;
		if (geo.triangles > 0) {
			const g = new THREE.BufferGeometry();
			g.setAttribute('position', new THREE.BufferAttribute(geo.positions, 3));
			g.setAttribute('normal', new THREE.BufferAttribute(geo.normals, 3));
			g.setAttribute('color', new THREE.BufferAttribute(geo.colors, 3));
			g.setAttribute('bUv', new THREE.BufferAttribute(geo.uvs, 2));
			g.setAttribute('bFx', new THREE.BufferAttribute(geo.fx, 4));
			g.setIndex(new THREE.BufferAttribute(geo.indices, 1));
			g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), (CELL_DEG * 111320) * 1.2 + geo.tallest);
			this.tracker.track(g, 'buildings', 'geometry', geometryBytes(geo.positions.length / 3, geo.indices.length, 15), 'tiles');
			const mesh = new THREE.Mesh(g, this.material);
			mesh.castShadow = false; mesh.receiveShadow = true; mesh.visible = false;
			this.root.add(mesh); r.mesh = mesh; r.center = geo.center;
		}
	}

	private clear(r: CellRec) {
		this.solids.removeOwner(r.key);
		if (r.mesh) { this.root.remove(r.mesh); this.tracker.release(r.mesh.geometry); r.mesh = undefined; r.center = undefined; }
	}

	private drop(r: CellRec) {
		r.abort?.abort();
		this.clear(r);
		this.recs.delete(r.key);
	}

	get stats(): BuildingStats {
		let cells = 0, buildings = 0, failed = 0, est = 0, loading = false;
		for (const r of this.recs.values()) { if (r.state === 'ready') { cells++; buildings += r.buildings; est += r.estimated; } if (r.state === 'failed') failed++; if (r.state === 'loading') loading = true; }
		return { cells, buildings, loading, failed, estimatedShare: buildings ? est / buildings : 0 };
	}

	dispose() {
		if (this.disposed) return;
		this.disposed = true;
		for (const r of this.recs.values()) r.abort?.abort();
		this.recs.clear(); this.tracker.unloadOwner('buildings'); this.root.clear();
	}
}
export { nightFactor } from './future/facade';
