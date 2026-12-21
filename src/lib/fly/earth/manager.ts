// src/lib/fly/earth/manager.ts
// Streams and shows the Earth's surface around the ship (docs/fly/12): selects tiles from the camera, loads elevation (and optional imagery)
// with bounded concurrency, builds meshes, shows a coarser ancestor wherever a finer tile is not ready (so there are never holes), pins the
// ground under the ship for physics, evicts through the ResourceTracker, and survives network failure by substituting flat sea-level tiles
// (flagged, so the HUD can say terrain data is offline instead of silently lying).

import { timed } from '../perf/trace';
import * as THREE from 'three';
import { sharedTextures } from '../gfx/pbr';
import { deTile } from '../gfx/detile';
import { type TileId, WGS84, deg, geodeticToEcef, lonLatToTile, rad, tileKey, type Vec3, parentOf } from './geo';
import { type SelectedTile, selectTiles } from './quadtree';
import { type HeightTile, TerrainField } from './terrarium';
import { buildTileGeometry, type TileGeometry } from './tileMesh';
import { ancestors, imageryFor } from './imagery';
import { cutHole, groundDetail } from './groundDetail';
import type { LocalFrame } from './frame';
import { Budget, ResourceTracker, geometryBytes } from '../stream';
import { bodyTextureJob, latLonSphere, type TextureJob } from '../worlds/render';
import { loadEarthGlobe, loadRealMap } from '../worlds/realMaps';

export const MAX_TERRAIN_ZOOM = 13;
const UNDERFOOT_ZOOM = 13;
const COARSE_ZOOM = 8;

export interface ManagerDeps {
	loadHeights(id: TileId, signal: AbortSignal): Promise<HeightTile>;
	/** Optional imagery: resolves the image for `id` and the tile it actually covers (an ancestor when a coarser provider answered), or null. */
	loadImage?(id: TileId, signal: AbortSignal): Promise<{ image: ImageBitmap | HTMLImageElement; tile: TileId } | null>;
}

export interface ManagerOptions {
	maxConcurrent?: number;
	maxImageConcurrent?: number;
	maxRecords?: number;
	/** Tile meshes built per frame (the rest wait), so a burst of arrivals cannot stall a frame on a slow device. */
	maxBuildsPerFrame?: number;
	/** Lambert instead of PBR shading on the terrain (much cheaper on mobile GPUs; loses the sea's sun glint). */
	cheapMaterials?: boolean;
	tolerance?: number;
	maxTiles?: number;
	budget?: Budget;
}

type State = 'idle' | 'loading' | 'ready' | 'failed';
interface Rec {
	id: TileId; key: string; state: State; attempts: number;
	heights?: HeightTile; geo?: TileGeometry; mesh?: THREE.Mesh;
	abort?: AbortController; wantedAt: number; lastUsed: number; priority: number;
	img: 'none' | 'loading' | 'done' | 'failed'; imgAbort?: AbortController; /** when the picture last failed: it is asked for again a little later */ imgFailedAt?: number;
	synthetic: boolean; fallback: boolean; sea: boolean; failedAt: number;
	/** when its picture went on, while it is still fading in */ fadeAt?: number;
	/** the picture it wears, for finer tiles to borrow a window of */ pic?: { base: THREE.Texture; z: number; bitmap: boolean };
	/** a coarser tile's picture, worn until its own comes */ loan?: { from: string; mat: THREE.Material; map: THREE.Texture };
	/** drawn behind it while its own picture fades in */ under?: THREE.Mesh;
}

export interface ManagerStats { resident: number; displayed: number; loading: number; queued: number; failed: number; offline: boolean; ready: number; underfootReady: boolean; imagery: number }

import { procHeightTile } from './procWorld';
const flatTile = (id: TileId): HeightTile => procHeightTile(id); /* no map data: a whole planet made from noise, not a flat plate */

/** From this height the globe under the tiles is drawn; a tile's picture takes this long to fade in. */
const GLOBE_FROM = 8000, FADE_MS = 700;

export class EarthManager {
	readonly root = new THREE.Group();
	readonly field = new TerrainField();
	readonly tracker: ResourceTracker;
	readonly budget: Budget;
	private recs = new Map<string, Rec>();
	private active = 0;
	private clock = 0;
	private buildQueue: { r: Rec; h: HeightTile; synthetic: boolean; g?: TileGeometry; sent?: boolean }[] = [];
	private worker: Worker | null | undefined; private workJobs = new Map<number, { r: Rec; h: HeightTile; synthetic: boolean; g?: TileGeometry; sent?: boolean }>(); private workN = 0;
	/** The tile-geometry worker, made on first use; null where workers do not exist (tests, old browsers) or after it failed once: then everything is built here. */
	private tileWorker(): Worker | null {
		if (this.worker !== undefined) return this.worker;
		this.worker = null;
		if (typeof Worker === 'undefined' || typeof window === 'undefined') return null;
		try {
			const w = new Worker(new URL('./tileWorker.ts', import.meta.url), { type: 'module' });
			w.onmessage = (e: MessageEvent<{ n: number; g?: TileGeometry; err?: string }>) => { const j = this.workJobs.get(e.data.n); this.workJobs.delete(e.data.n); if (!j) return; if (e.data.g) j.g = e.data.g; else j.sent = false; /* failed: build it here */ };
			w.onerror = () => { this.worker = null; for (const j of this.workJobs.values()) j.sent = false; this.workJobs.clear(); w.terminate(); };
			if (WGS84.a !== 6378137) w.postMessage({ kind: 'datum', datum: WGS84.a }); /* the worker builds geometry on the same datum as this thread */
			this.worker = w;
		} catch { this.worker = null; }
		return this.worker;
	}
	private activeImages = 0;
	private lastSelect = -1e9;
	private lastPump = -1e9;
	private applyQueue: (() => void)[] = [];
	private selected: SelectedTile[] = [];
	private underfoot: TileId[] = [];
	private underfootKeys = new Set<string>();
	private stats_: ManagerStats = { resident: 0, displayed: 0, loading: 0, queued: 0, failed: 0, offline: false, ready: 0, underfootReady: false, imagery: 0 };
	private shipAltitude = 0;
	private disposed = false;
	private frustum = new THREE.Frustum();
	private pv = new THREE.Matrix4();
	private sphere = new THREE.Sphere();
	private tmp = new THREE.Vector3();
	private mats!: { land: THREE.Material; sea: THREE.Material; landBack: THREE.Material; seaBack: THREE.Material };
	private textures = new Map<string, THREE.Texture>();
	imageryEnabled = true;
	/** A whole-Earth globe just under the tiles, shown from high up, so unloaded tiles show the planet instead of black space. */
	private globe: { mesh: THREE.Mesh; job: TextureJob; tex: THREE.DataTexture; done: boolean } | null = null;

	constructor(private deps: ManagerDeps, private opts: ManagerOptions = {}) {
		this.mats = (() => {
		const cheap = !!opts.cheapMaterials;
		const make = (roughness: number, back: boolean): THREE.MeshStandardMaterial | THREE.MeshLambertMaterial => {
			const common = { vertexColors: true, side: THREE.FrontSide, polygonOffset: back, polygonOffsetFactor: back ? 3 : 0, polygonOffsetUnits: back ? 3 : 0 };
			if (cheap) { const l = new THREE.MeshLambertMaterial(common); l.onBeforeCompile = (s) => cutHole(s); l.customProgramCacheKey = () => 'cut'; return l; }
			const m = new THREE.MeshStandardMaterial({ ...common, roughness, metalness: 0 });
			if (roughness <= 0.5) { const wt = sharedTextures(THREE, 'water', { size: 256, repeat: 160 }); m.normalMap = wt.normalMap; m.roughnessMap = wt.roughnessMap; m.normalScale.set(0.35, 0.35); } // sea ripples
			if (roughness > 0.5) { const dt = sharedTextures(THREE, 'soil', { size: 256, repeat: 48 }); m.normalMap = dt.normalMap; m.roughnessMap = dt.roughnessMap; m.normalScale.set(0.6, 0.6); } // fine ground relief under the imagery
			return deTile(THREE, m, { macro: false, hole: true });
		};
		// "back" variants are used for coarse ancestors shown in place of a tile that is still loading: pushed behind the finer neighbours.
		const set = { land: make(0.96, false), sea: make(0.12, false), landBack: make(0.96, true), seaBack: make(0.12, true) };
		/* until its picture arrives a land tile wears its stand-in tint: brought down to the picture's own level (measured: 4-5x brighter otherwise, so
		   loading ground showed as pale hard-edged blocks). The picture's material sets its colour back to white. */
		set.land.color.setRGB(0.3, 0.26, 0.18); set.landBack.color.setRGB(0.3, 0.26, 0.18);
		return set;
})();

		this.budget = opts.budget ?? new Budget('high');
		this.tracker = new ResourceTracker(this.budget);
		this.root.frustumCulled = false;
		for (const m of Object.values(this.mats)) this.tracker.track(m, 'earth', 'material');
	}

	get stats(): ManagerStats { return this.stats_; }

	/** camera height, m: from GLOBE_FROM up, the whole-Earth globe is there to be seen through any gap */
	private alt = 0;
	private updateGlobe(frame: LocalFrame, camEcef: Vec3) {
		const alt = Math.hypot(camEcef[0], camEcef[1], camEcef[2]) - 6_371_000;
		this.alt = alt;
		if (alt < GLOBE_FROM) { if (this.globe) this.globe.mesh.visible = false; return; }
		if (!this.globe) {
			const W = 512, H = 256, px = new Uint8ClampedArray(W * H * 4); for (let i = 0; i < W * H; i++) { px[i * 4] = 24; px[i * 4 + 1] = 58; px[i * 4 + 2] = 96; px[i * 4 + 3] = 255; } /* ocean blue until painted */
			const job = bodyTextureJob('Earth', W, H, px), tex = new THREE.DataTexture(new Uint8Array(px.buffer), W, H, THREE.RGBAFormat); tex.colorSpace = THREE.SRGBColorSpace; tex.flipY = true; tex.wrapS = THREE.RepeatWrapping; tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.needsUpdate = true;
			const sph = latLonSphere(128, 64), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(sph.pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(sph.uv, 2)); g.setAttribute('normal', new THREE.BufferAttribute(sph.pos, 3)); g.setIndex(new THREE.BufferAttribute(sph.idx, 1));
			const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, metalness: 0, polygonOffset: true, polygonOffsetFactor: 6, polygonOffsetUnits: 6 });
			const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = -1; mesh.scale.set(6_378_137 - 3500, 6_378_137 - 3500, 6_356_752 - 3500); /* just under the tiles' chords */
			this.root.add(mesh); this.tracker.track(g, 'earth', 'geometry'); this.tracker.track(mat, 'earth', 'material'); const gl0 = { mesh, job, tex, done: false }; this.globe = gl0; /* the real Blue Marble replaces the painted stand-in as soon as it has loaded (the same map the space view uses) */ void loadEarthGlobe().then((m) => m ?? loadRealMap('Earth')).then((map) => /* the very picture the planet wears in space, so nothing changes colour on the way down */ { if (!map || this.globe !== gl0) return; gl0.done = true; tex.dispose(); /* the map is far bigger than the stand-in: the card needs a new picture, not a write into the old one */ tex.image = map as never; tex.needsUpdate = true; });
		}
		const gl = this.globe; gl.mesh.visible = true; frame.toLocal([0, 0, 0], gl.mesh.position); gl.mesh.quaternion.copy(frame.qInv);
		if (!gl.done) { gl.done = gl.job.step(2.5); (gl.tex.image.data as unknown as Uint8Array).set(new Uint8Array(gl.job.pixels.buffer)); gl.tex.needsUpdate = true; }
	}

	/** Ground height query for physics (radians in, metres out). Null = "not loaded yet, hold": never a silently wrong value near the ground. */
	readonly terrain = {
		height: (lat: number, lon: number): number | null => {
			if (!this.stats_.underfootReady && this.shipAltitude < 8000) return null;
			return this.field.height(deg(lon), deg(lat));
		},
	};

	/** Tell the manager where the ship is so the ground beneath it is pinned and loaded first. */
	pinUnderfoot(latDeg: number, lonDeg: number, altitudeMsl: number) {
		this.shipAltitude = altitudeMsl;
		const c = lonLatToTile(UNDERFOOT_ZOOM, lonDeg, latDeg);
		const n = 2 ** UNDERFOOT_ZOOM;
		const list: TileId[] = [];
		for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
			const y = c.y + dy; if (y < 0 || y >= n) continue;
			list.push({ z: UNDERFOOT_ZOOM, x: (((c.x + dx) % n) + n) % n, y });
		}
		this.underfoot = list;
		this.underfootKeys = new Set(list.map(tileKey));
	}

	/** Call once per frame with the camera in local coordinates. */
	update(frame: LocalFrame, camera: THREE.PerspectiveCamera, camEcef: Vec3, viewportHeight: number, now: number) {
		// the sea moves: the ripple map drifts about 4 m a second
		const ripples = (this.mats.sea as import('three').MeshStandardMaterial).normalMap;
		if (ripples) { const s = performance.now() / 1000; ripples.offset.set((s * 0.13) % 1, (s * 0.08) % 1); }
		if (this.disposed) return;
		this.clock = now;
		this.updateGlobe(frame, camEcef);
		if (now - this.lastSelect > 120) {
			this.lastSelect = now;
			this.pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
			this.frustum.setFromProjectionMatrix(this.pv);
			this.selected = selectTiles({
				camera: camEcef, fov: (camera.fov * Math.PI) / 180, viewportHeight, tolerance: this.opts.tolerance ?? 3, distanceLod: true, maxTiles: this.opts.maxTiles ?? 500, maxZoom: MAX_TERRAIN_ZOOM,
				inView: (c, r) => { frame.toLocal(c, this.tmp); this.sphere.set(this.tmp, r); return this.frustum.intersectsSphere(this.sphere); },
			});
			this.plan(now);
		}
		this.drainBuilds();
		this.applyQueue.shift()?.();
		this.show(frame, now);
		// Scheduling, eviction and stats scan every resident tile (and sort the wanted ones): 10 Hz is plenty and keeps the frame free on phones.
		if (now - this.lastPump > 100) { this.lastPump = now; this.pump(now); }
	}

	// ---------------------------------------------------------------- planning
	private rec(id: TileId): Rec {
		const key = tileKey(id);
		let r = this.recs.get(key);
		if (!r) { r = { id, key, state: 'idle', attempts: 0, wantedAt: 0, lastUsed: 0, priority: Infinity, img: 'none', synthetic: false, fallback: false, sea: false, failedAt: 0 }; this.recs.set(key, r); }
		return r;
	}

	private want(id: TileId, priority: number, now: number, needHeights = false) {
		const r = this.rec(id);
		r.wantedAt = now; r.lastUsed = now; r.priority = Math.min(r.priority, priority);
		if (needHeights && r.state === 'ready' && !r.heights) { r.state = 'idle'; } // re-fetch heights for the physics set (HTTP cache makes it cheap)
	}

	private plan(now: number) {
		for (const r of this.recs.values()) r.priority = Infinity;
		for (const id of this.underfoot) this.want(id, -1, now, true);
		for (const s of this.selected) {
			this.want(s.id, s.distance, now);
			// Progressive refinement: also want up to three coarser ancestors, nearest first, so something is always on screen.
			const chain = ancestors(s.id).filter((a) => a.z >= 3).slice(0, 3);
			chain.forEach((a, i) => this.want(a, s.distance * (0.15 + 0.1 * i), now));
		}
	}

	// ---------------------------------------------------------------- loading
	private pump(now: number) {
		const wantedNow = [...this.recs.values()].filter((r) => r.priority !== Infinity);
		let queued = 0;
		const idle = wantedNow.filter((r) => r.state === 'idle' || (r.state === 'failed' && r.attempts < 2 && now - r.failedAt > 800)).sort((a, b) => a.priority - b.priority);
		// Two lanes: coarse tiles (z ≤ 8, which cover the screen) always keep two slots, so slow fine tiles can never starve them.
		const max = this.opts.maxConcurrent ?? 6, reserve = Math.min(2, Math.floor(max / 3));
		let fine = 0;
		for (const r of this.recs.values()) if (r.state === 'loading' && r.id.z > COARSE_ZOOM) fine++;
		for (const r of idle) {
			const isFine = r.id.z > COARSE_ZOOM;
			if (this.active >= max || (isFine && fine >= max - reserve)) { queued++; continue; }
			this.startHeights(r);
			if (isFine) fine++;
		}
		// Abort loads nobody wants any more.
		for (const r of this.recs.values()) if (r.state === 'loading' && r.abort && r.priority === Infinity && now - r.wantedAt > 2000) { r.abort?.abort(); r.state = 'idle'; r.abort = undefined; this.active = Math.max(0, this.active - 1); }
		// Imagery for displayed tiles
		if (this.imageryEnabled && this.deps.loadImage) {
			/* every tile in view asks, drawn or not (a blank one is not drawn from height, so waiting for that would wait for ever), most wanted first */
			const want = new Set<Rec>();
			for (const r of this.recs.values()) if (r.mesh?.visible) want.add(r);
			for (const t of this.selected) { const r = this.recs.get(tileKey(t.id)); if (r?.mesh) want.add(r); }
			for (const r of [...want].sort((x, y) => x.priority - y.priority)) {
				if (this.activeImages >= (this.opts.maxImageConcurrent ?? 4)) break;
				if (r.img === 'none' || (r.img === 'failed' && now - (r.imgFailedAt ?? 0) > 4000)) this.startImage(r);
			}
		}
		this.evict(now);
		this.refreshStats(queued);
	}

	private startHeights(r: Rec) {
		r.state = 'loading'; r.attempts++; this.active++;
		const ac = new AbortController(); r.abort = ac;
		this.deps.loadHeights(r.id, ac.signal).then((h) => {
			if (this.disposed || ac.signal.aborted) return;
			this.active = Math.max(0, this.active - 1);
			r.abort = undefined; this.buildQueue.push({ r, h, synthetic: false });
		}).catch((e: unknown) => {
			if (this.disposed || ac.signal.aborted) return;
			this.active = Math.max(0, this.active - 1);
			if (r.attempts >= 2) { void e; r.abort = undefined; this.buildQueue.push({ r, h: flatTile(r.id), synthetic: true }); } else { r.state = 'failed'; r.failedAt = this.clock; }
		});
	}

	private drainBuilds() {
		const t0 = performance.now(), w = this.tileWorker();
		if (w) for (const b of this.buildQueue) if (!b.g && !b.sent && this.workJobs.size < 8) { b.sent = true; const n = ++this.workN; this.workJobs.set(n, b); w.postMessage({ n, h: { id: b.h.id, size: b.h.size, heights: b.h.heights } }); }
		for (let n = 0; n < (this.opts.maxBuildsPerFrame ?? 2) && this.buildQueue.length; n++) {
			const i = w ? this.buildQueue.findIndex((q) => q.g || !q.sent) : 0; /* with a worker: take what is finished (or could not be sent) */
			if (i < 0) break;
			const b = this.buildQueue.splice(i, 1)[0];
			if (this.recs.get(b.r.key) === b.r) timed('tile-build', () => this.accept(b.r, b.h, b.synthetic, b.g), 8);
			if (performance.now() - t0 > 14) break; // spent this frame's share
		}
	}

	private accept(r: Rec, h: HeightTile, synthetic: boolean, pre?: TileGeometry) {
		r.synthetic = synthetic; r.abort = undefined;
		if (!r.mesh) {
			const g = pre ?? buildTileGeometry(h);
			r.geo = g;
			const geom = new THREE.BufferGeometry();
			geom.setAttribute('position', new THREE.BufferAttribute(g.positions, 3));
			geom.setAttribute('normal', new THREE.BufferAttribute(g.normals, 3));
			geom.setAttribute('color', new THREE.BufferAttribute(g.colors, 3));
			geom.setAttribute('uv', new THREE.BufferAttribute(g.uvs, 2));
			geom.setIndex(new THREE.BufferAttribute(g.indices, 1));
			geom.boundingSphere = new THREE.Sphere(new THREE.Vector3(), g.radius);
			this.tracker.track(geom, 'earth', 'geometry', geometryBytes(g.positions.length / 3, g.indices.length, 11), 'tiles');
			r.sea = g.water > 0.6;
			const mesh = new THREE.Mesh(geom, r.sea ? this.mats.sea : this.mats.land);
			mesh.visible = false; mesh.matrixAutoUpdate = true; mesh.receiveShadow = true;
			this.root.add(mesh);
			r.mesh = mesh;
		}
		// Heights are kept only where physics needs them (underfoot set) or where they are tiny (coarse levels).
		if (this.underfootKeys.has(r.key) || r.id.z <= 7) { r.heights = h; this.field.set(h); } else { this.field.delete(r.id); r.heights = undefined; }
		r.state = 'ready';
	}

	private startImage(r: Rec) {
		if (!this.deps.loadImage) return;
		r.img = 'loading'; this.activeImages++;
		const ac = new AbortController(); r.imgAbort = ac;
		const want: TileId = r.id.z <= 13 ? r.id : ancestors(r.id).find((a) => a.z === 13) ?? r.id;
		this.deps.loadImage(want, ac.signal).then((res) => {
			this.activeImages = Math.max(0, this.activeImages - 1);
			if (this.disposed || ac.signal.aborted) { if (res && 'close' in res.image) res.image.close(); return; }
			if (!res || !r.mesh) { r.img = 'failed'; r.imgFailedAt = performance.now(); return; }
			this.applyQueue.push(() => timed('tile-image', () => this.applyImage(r, res), 8));
		}).catch(() => { this.activeImages = Math.max(0, this.activeImages - 1); r.img = 'failed'; r.imgFailedAt = performance.now(); });
	}

	/** Texture creation and the GPU upload that follows are applied one tile per frame, so a burst of arrivals cannot stall a frame. */
	private applyImage(r: Rec, res: { image: ImageBitmap | HTMLImageElement; tile: TileId }) {
		if (this.disposed || !r.mesh || this.recs.get(r.key) !== r) { if ('close' in res.image) res.image.close(); return; }
		{
			const key = `${tileKey(res.tile)}`;
			let base = this.textures.get(key);
			if (!base) {
				base = new THREE.Texture(res.image as HTMLImageElement); base.colorSpace = THREE.SRGBColorSpace; base.anisotropy = this.opts.cheapMaterials ? 1 : 4; base.generateMipmaps = true; base.minFilter = THREE.LinearMipmapLinearFilter; base.needsUpdate = true;
				this.tracker.track(base, 'earth', 'texture', 256 * 256 * 4 * 1.33);
				this.textures.set(key, base);
			}
			// an ImageBitmap is never flipped on upload, so a crop of a parent tile is counted from the top, not the bottom
			const bitmap = typeof ImageBitmap !== 'undefined' && res.image instanceof ImageBitmap;
			r.pic = { base, z: res.tile.z, bitmap };
			const tex = this.window(r.id, r.pic);
			const mat = ((r.sea ? this.mats.sea : this.mats.land) as THREE.MeshStandardMaterial).clone(); // a satellite picture is one picture: no de-tiling shader, which shuffles it into a repeating pattern and moves places around
			mat.vertexColors = false; mat.map = tex; mat.color.set(0xffffff); groundDetail(mat, r.id);
			/* a picture of the sea already has its own shine: a mirror finish on top flashes white squares as tiles arrive */
			if (r.sea && mat.isMeshStandardMaterial) { mat.roughness = 0.75; mat.roughnessMap = null; mat.normalMap = null; }
			/* arrive gently over whatever is there now, never with a snap */
			if (this.alt >= GLOBE_FROM || r.loan) { r.fadeAt = performance.now(); mat.transparent = true; mat.opacity = 0; }
			mat.needsUpdate = true;
			this.tracker.track(mat, 'earth', 'material'); this.tracker.track(tex, 'earth', 'texture');
			r.mesh.material = mat; r.img = 'done';
		}
	}

	// ---------------------------------------------------------------- display
	/** the nearest coarser tile that is wearing its picture */
	private pictured(id: TileId): Rec | undefined {
		for (const a of ancestors(id)) { const r = this.recs.get(tileKey(a)); if (r?.mesh && r.pic && r.img === 'done' && r.fadeAt === undefined) return r; }
		return undefined;
	}

	private show(frame: LocalFrame, now: number) {
		for (const r of this.recs.values()) if (r.mesh) { r.mesh.visible = false; r.fallback = false; }
		let displayed = 0, ready = 0;
		const shown = new Set<string>();
		const pictures = this.imageryEnabled && !!this.deps.loadImage, globe = this.alt >= GLOBE_FROM, stamp = performance.now();
		const draw = (r: Rec, coarser: boolean) => {
			if (!r.mesh || shown.has(r.key)) return;
			shown.add(r.key); r.lastUsed = now; r.fallback = coarser;
			r.mesh.visible = true; displayed++;
			frame.toLocal(r.geo!.center, r.mesh.position);
			r.mesh.quaternion.copy(frame.qInv);
			r.mesh.renderOrder = r.id.z;
			if (r.img === 'done') {
				const mat = r.mesh.material as THREE.MeshStandardMaterial;
				if (mat.polygonOffset !== coarser) { mat.polygonOffset = coarser; mat.polygonOffsetFactor = coarser ? 3 : 0; mat.polygonOffsetUnits = coarser ? 3 : 0; }
				if (r.fadeAt !== undefined) {
					const k = (stamp - r.fadeAt) / FADE_MS; mat.opacity = Math.min(1, k);
					if (k >= 1) { r.fadeAt = undefined; mat.transparent = false; mat.needsUpdate = true; this.repay(r); }
					/* the borrowed picture stays behind, on the very same ground, while its own fades in */
					else if (r.loan && !r.under) { r.under = new THREE.Mesh(r.mesh.geometry, r.loan.mat); r.under.frustumCulled = r.mesh.frustumCulled; r.under.renderOrder = r.id.z - 0.5; r.mesh.add(r.under); }
				} else if (r.loan) this.repay(r);
			} else r.mesh.material = r.sea ? (coarser ? this.mats.seaBack : this.mats.sea) : coarser ? this.mats.landBack : this.mats.land;
		};
		for (const s of this.selected) {
			const own = this.recs.get(tileKey(s.id));
			if (own?.mesh) ready++;
			if (own?.mesh) {
				if (!pictures || own.img === 'done') { draw(own, false); continue; }
				const from = this.pictured(s.id);
				/* no picture anywhere yet: high up, the globe under the tiles shows the right one, so draw nothing; low down, the ground must be there */
				if (from) { const worn = this.lend(own, from); draw(own, false); own.mesh.material = worn; } else if (!globe) draw(own, false);
				continue;
			}
			const back = pictures ? this.pictured(s.id) : undefined;
			if (back) { draw(back, true); continue; }
			if (pictures && globe) continue;
			for (const a of ancestors(s.id)) { const ar = this.recs.get(tileKey(a)); if (ar?.mesh) { draw(ar, true); break; } }
		}
		this.stats_.displayed = displayed;
		this.stats_.ready = this.selected.length ? ready / this.selected.length : 1;
		this.stats_.underfootReady = this.underfoot.length > 0 && this.underfoot.every((id) => { const r = this.recs.get(tileKey(id)); return r?.state === 'ready' && !!r.heights; });
	}

	// ---------------------------------------------------------------- housekeeping
	private evict(now: number) {
		const max = this.opts.maxRecords ?? 1100;
		const critical = this.budget.pressure('tiles') === 'critical';
		if (this.recs.size <= max && !critical) return;
		const victims = [...this.recs.values()].filter((r) => r.priority === Infinity && now - r.lastUsed > 4000 && !this.underfootKeys.has(r.key)).sort((a, b) => a.lastUsed - b.lastUsed);
		let excess = Math.max(this.recs.size - max, critical ? Math.ceil(this.recs.size * 0.15) : 0);
		for (const r of victims) {
			if (excess-- <= 0) break;
			this.drop(r);
		}
	}

	/** the part of a picture that lies over tile `id` */
	private window(id: TileId, pic: NonNullable<Rec['pic']>): THREE.Texture {
		const map = imageryFor(id, pic.z), tex = pic.base.clone(); tex.needsUpdate = true;
		tex.repeat.set(map.repeat, map.repeat); tex.offset.set(map.offsetX, pic.bitmap ? 1 - map.offsetY - map.repeat : map.offsetY);
		tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
		return tex;
	}

	/** this tile's own shape, wearing `from`'s picture until its own arrives: never a coarser shape over finer ground */
	private lend(r: Rec, from: Rec): THREE.Material {
		if (r.loan?.from !== from.key) {
			this.repay(r);
			const map = this.window(r.id, from.pic!), mat = ((r.sea ? this.mats.sea : this.mats.land) as THREE.MeshStandardMaterial).clone();
			mat.vertexColors = false; mat.map = map; mat.color.set(0xffffff); groundDetail(mat, r.id);
			if (r.sea && mat.isMeshStandardMaterial) { mat.roughness = 0.75; mat.roughnessMap = null; mat.normalMap = null; }
			this.tracker.track(mat, 'earth', 'material'); this.tracker.track(map, 'earth', 'texture');
			r.loan = { from: from.key, mat, map };
		}
		return r.loan.mat;
	}

	private repay(r: Rec) {
		if (r.under) { r.mesh?.remove(r.under); r.under = undefined; }
		if (r.loan) { this.tracker.release(r.loan.map); this.tracker.release(r.loan.mat); r.loan = undefined; }
	}

	private drop(r: Rec) {
		r.abort?.abort(); r.imgAbort?.abort();
		if (r.mesh && r.loan) { if (r.mesh.material === r.loan.mat) r.mesh.material = this.mats.land; this.repay(r); }
		if (r.mesh) {
			this.root.remove(r.mesh);
			this.tracker.release(r.mesh.geometry);
			const m = r.mesh.material as THREE.MeshStandardMaterial;
			if (!Object.values(this.mats).includes(m)) { if (m.map) this.tracker.release(m.map); this.tracker.release(m); }
		}
		this.field.delete(r.id);
		this.recs.delete(r.key);
	}

	private refreshStats(queued: number) {
		let loading = 0, failed = 0, resident = 0, imagery = 0, synth = 0;
		for (const r of this.recs.values()) { if (r.state === 'loading') loading++; if (r.state === 'failed') failed++; if (r.mesh) resident++; if (r.img === 'done') imagery++; if (r.synthetic) synth++; }
		Object.assign(this.stats_, { resident, loading, failed, queued, imagery, offline: synth > 0 });
	}

	/** Releases everything. Safe to call twice. */
	dispose() {
		if (this.disposed) return;
		this.disposed = true;
		for (const r of this.recs.values()) { r.abort?.abort(); r.imgAbort?.abort(); }
		this.globe = null; this.recs.clear(); this.textures.clear(); this.buildQueue.length = 0; this.applyQueue.length = 0; this.workJobs.clear(); this.worker?.terminate(); this.worker = null;
		this.tracker.disposeAll();
		this.root.clear();
	}
}

export { parentOf, geodeticToEcef, rad };
