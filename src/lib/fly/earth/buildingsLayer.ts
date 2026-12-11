// src/lib/fly/earth/buildingsLayer.ts
// Streams the 3D cities: when the ship is low, the 1 km cells around it are fetched from Overpass (OpenStreetMap outlines, ODbL), extruded into
// boxes on the real terrain and shown. One request at a time with back-off and a second endpoint, bounded cache, everything released through
// the tracker. If the service is unreachable the world simply has no buildings (flagged, never a crash).

import * as THREE from 'three';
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

export class BuildingsLayer {
	readonly root = new THREE.Group();
	private recs = new Map<string, CellRec>();
	private material: THREE.Material;
	/** Shared with the facade shader: set `facade.uNight.value` (0 day … 1 night) and `facade.uTime.value` every frame. */
	readonly facade = makeFacadeUniforms();
	private busy = false;
	private disposed = false;
	enabled = true;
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

	update(frame: LocalFrame, latDeg: number, lonDeg: number, agl: number, now: number, groundReady: boolean) {
		if (this.disposed) return;
		const wanted = this.cellsFor(latDeg, lonDeg, agl);
		const keys = new Set(wanted.map(cellKey));
		for (const r of this.recs.values()) { if (r.mesh) r.mesh.visible = keys.has(r.key); }
		this.solids.setActiveOwners(this.enabled ? keys : new Set()); // only what is drawn can be hit
		const here = cellOf(latDeg, lonDeg);
		this.procBudget = 3; // procedural cells built per frame: no hitch while a city fills in
		for (const c of wanted) {
			const key = cellKey(c);
			const nr = agl > 1500 ? 0 : 1, near = Math.abs(c.ix - here.ix) <= nr && Math.abs(c.iy - here.iy) <= nr; // mapped data only close in
			let r = this.recs.get(key);
			if (!r) { r = { cell: c, key, state: 'idle', retryAt: 0, lastUsed: now, buildings: 0, estimated: 0 }; this.recs.set(key, r); }
			r.lastUsed = now;
			if (near && r.far && r.state === 'ready') { this.clear(r); r.state = 'idle'; r.far = false; } // flown close: upgrade to mapped data
			if (groundReady && r.state === 'idle') {
				if (near) { if (!this.busy) this.load(r, now); }
				else if (this.procBudget > 0) { this.procBudget--; r.far = true; this.build(r, []); r.state = 'ready'; }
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
			this.build(r, parseOverpass(json as Parameters<typeof parseOverpass>[0]));
			r.state = 'ready';
		}).catch(() => {
			clearTimeout(timer);
			this.busy = false;
			if (this.disposed) return;
			this.build(r, []); // no map data: the procedural 2185 skyline stands in, and the cell tries the map again later
			r.state = 'failed'; r.retryAt = now + 60000;
		});
	}

	/** Mapped buildings where the map has them; a procedural 2185 skyline where it does not. Launch Docks are always added. */
	private build(r: CellRec, mapped: ReturnType<typeof parseOverpass>) {
		this.clear(r);
		const fps = [...mapped, ...proceduralFootprints(r.cell, { fill: mapped.length < 15, isLand: (la, lo) => (this.ground(la, lo) ?? 0) > 0.5 })];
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
