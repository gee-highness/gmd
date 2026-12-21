// src/lib/fly/space/earthLayer.ts - the Earth's ground, sky and cities inside the space scene (docs/fly/34-one-scene.md).
// The Earth flight scene drew the real Earth in a local east/up/south frame next to the ship. This keeps all of that machinery (the tile
// quadtree, the procedural city skyline, the scattering sky, the clouds) and hangs it from ONE rigid transform inside the space scene's
// ship-relative render space, so there is no scene switch: the same ground you stood on is the planet you see from orbit.
// The tiles are made on the spot from the Blue Marble picture (earth/procWorld.ts + worlds/earthMap.ts): colour from the picture, heights
// from the same function the ship's physics reads, fine detail procedural.
import * as THREE from 'three';
import { EarthManager } from '../earth/manager';
import { LocalFrame } from '../earth/frame';
import { BuildingsLayer, localBuildings, nightFactor } from '../earth/buildingsLayer';
import { HUBS, nearestHub } from '../earth/hubs';
import { buildHubKit, hubKitOptions } from '../earth/future/hubkit';
import { SkyTraffic } from '../earth/future/traffic';
import { enuBasis, geodeticToEcef, setSphereDatum } from '../earth/geo';
import { createSky } from '../earth/skyShader';
import { createClouds } from '../earth/clouds';
import { cover, createVegetation } from './vegetation';
/** the Launch Hall's footprint, with its storage block and the apron round it (metres from the pad) */
const HALL_CLEAR_M = 330;
import { createPrecipitation, weatherAt, type Weather } from './weather';
import { isWater } from '../sim/spaceflight';
import { lightingFor } from '../earth/lighting';
import { gastRad, sunEcef } from '../earth/sun';
import { ecefToGeodetic, upAt } from '../earth/geo';
import { procHeightTile, procImage } from '../earth/procWorld';
import { localColourUrl, localPhotoUrl, LOCAL_WORLD_ZOOM } from '../earth/localData';
import { detailUniforms, holeUniforms, setDetailHeight } from '../earth/groundDetail';
import { procTileOff, type OffTile } from '../earth/procClient';
import { createLife, type LifeView } from '@/components/fly/onFoot';
import type { WalkInput } from '../base/walker';

type V3 = [number, number, number];
export interface LayerInput {
	/** body-fixed → inertial rotation, row-major 3×3 (worlds/frames bodyFrame('Earth', jd)) */
	M: number[]; /** ship position, inertial, metres (the render origin) */ shipI: V3; /** ship position, Earth-fixed, metres */ shipEcef: V3;
	/** inertial (ecliptic, z north) → render axes */ C: (v: V3) => V3;
	camera: THREE.PerspectiveCamera; jd: number; agl: number; viewportHeight: number; t: number;
}
const mulMV = (M: number[], v: V3): V3 => [M[0]! * v[0] + M[1]! * v[1] + M[2]! * v[2], M[3]! * v[0] + M[4]! * v[1] + M[5]! * v[2], M[6]! * v[0] + M[7]! * v[1] + M[8]! * v[2]];

/** One tile's worth of making per frame, so a burst of new ground never stalls a frame for more than one tile. */
/** Tiles made in a worker, kept until their picture has been taken (the same tile is asked for twice: heights, then image). */
const offCache = new Map<string, Promise<OffTile | null>>();
const offTile = (id: { z: number; x: number; y: number }): Promise<OffTile | null> => {
	const k = `${id.z}/${id.x}/${id.y}`; let p = offCache.get(k);
	if (!p) { if (offCache.size > 60) { const first = offCache.keys().next().value as string; void offCache.get(first)?.then((t) => t?.image.close()); offCache.delete(first); } p = procTileOff(id); offCache.set(k, p); }
	return p;
};
/** The real satellite picture for a tile: the city photo where one was downloaded (zoom 7+), else the world picture of the tile or of its zoom-6 parent (the manager crops it). Null = not on this computer. */
async function realImage(id: { z: number; x: number; y: number }): Promise<{ image: ImageBitmap; tile: { z: number; x: number; y: number } } | null> {
	const get = async (url: string) => { try { const r = await fetch(url); return r.ok && (r.headers.get('content-type') ?? '').startsWith('image') ? await createImageBitmap(await r.blob()) : null; } catch { return null; } };
	if (id.z > LOCAL_WORLD_ZOOM) { const im = await get(localPhotoUrl(id)); if (im) return { image: im, tile: id }; }
	const d = Math.max(0, id.z - LOCAL_WORLD_ZOOM), tile = { z: id.z - d, x: id.x >> d, y: id.y >> d }, im = await get(localColourUrl(tile));
	return im ? { image: im, tile } : null;
}
let chain: Promise<unknown> = Promise.resolve();
const frameSlot = <T>(fn: () => T | Promise<T>): Promise<T> => { const run = chain.then(() => new Promise<void>((r) => requestAnimationFrame(() => r()))).then(fn); chain = run.catch(() => undefined); return run; };

export class EarthLayer {
	readonly root = new THREE.Group();
	readonly frame = new LocalFrame();
	private manager: EarthManager; private buildings: BuildingsLayer; private sky: ReturnType<typeof createSky>; private clouds: ReturnType<typeof createClouds>;
	readonly localCam = new THREE.PerspectiveCamera(); private inv = new THREE.Matrix4(); private qInv = new THREE.Quaternion(); private v = new THREE.Vector3();
	private sunAt = -1e9; private sunE = new THREE.Vector3(); private gast = 0; private litAt = -1e9; private lit = lightingFor(100, 30);
	private vegetation: ReturnType<typeof createVegetation>; private rain: ReturnType<typeof createPrecipitation>;
	/** the weather where the ship is */
	weather: Weather | null = null;
	private traffic: SkyTraffic; private district: { id: string; kit: ReturnType<typeof buildHubKit>; ecef: V3; q: THREE.Quaternion } | null = null; private shipLocal = new THREE.Vector3();
	private mEcef3 = new THREE.Matrix3(); private mInertial = new THREE.Matrix3(); private rz = new THREE.Matrix3(); private anchored = false;
	/** the picture-and-physics height of the ground at (lat, lon) degrees: what the tiles show, so it is also what the ship lands on */
	readonly ground: (lat: number, lon: number) => number | null;

	constructor(opts: { low: boolean; thin: boolean }) {
		const low = opts.low;
		setSphereDatum(6371000); /* the ship flies over a sphere: the tiles, sky, clouds and light use the same one (before anything below is built) */
		this.manager = new EarthManager({ loadHeights: async (id) => (await offTile(id))?.height ?? frameSlot(() => procHeightTile(id)), loadImage: async (id) => { const real = await realImage(id); if (real) return real; const k = `${id.z}/${id.x}/${id.y}`, t = await offTile(id); offCache.delete(k); return t ? { image: t.image, tile: id } : frameSlot(() => procImage(id)); } }, { tolerance: opts.thin ? 5 : 3, maxTiles: opts.thin ? 200 : 400, maxConcurrent: opts.thin ? 4 : 5, maxImageConcurrent: opts.thin ? 2 : 3, maxBuildsPerFrame: opts.thin ? 1 : 2, cheapMaterials: opts.thin });
		this.root.matrixAutoUpdate = false; this.root.frustumCulled = false;
		this.root.add(this.manager.root);
		this.buildings = new BuildingsLayer({ fetchJson: localBuildings((async () => ({ elements: [] })) as never, HUBS) as never }, this.manager.tracker, (la, lo) => this.manager.field.height(lo, la), low ? 50 : 90, low);
		this.buildings.reach = low ? 3 : 4; this.root.add(this.buildings.root);
		this.sky = createSky(low ? 'low' : 'high'); this.root.add(this.sky.mesh);
		this.clouds = createClouds(low); this.root.add(this.clouds.mesh);
		this.vegetation = createVegetation(low); this.root.add(this.vegetation.group);
		this.rain = createPrecipitation(low); this.root.add(this.rain.group);
		this.traffic = new SkyTraffic({ count: low ? 200 : 520 }); this.root.add(this.traffic.mesh);
		this.ground = (la, lo) => this.manager.field.height(lo, la);
	}

	/** The district around whichever hub is near: built once the ground under it is known, dropped when the ship leaves. */
	private placeDistrict(latDeg: number, lonDeg: number, t: number) {
		const near = nearestHub(latDeg, lonDeg);
		if (this.district && (near.hub.id !== this.district.id || near.km > 70)) { this.root.remove(this.district.kit.group); this.district.kit.dispose(); this.district = null; }
		if (!this.district && near.km < 60) {
			const la = (near.hub.lat * Math.PI) / 180, lo = (near.hub.lon * Math.PI) / 180, ground = this.manager.terrain.height(la, lo);
			if (ground === null) return;
			const b = enuBasis(la, lo), basis = new THREE.Matrix4().makeBasis(new THREE.Vector3(...b.east), new THREE.Vector3(...b.up), new THREE.Vector3(...b.north).negate());
			const kit = buildHubKit(THREE, hubKitOptions(near.hub)); this.root.add(kit.group);
			this.district = { id: near.hub.id, kit, ecef: geodeticToEcef(la, lo, ground), q: new THREE.Quaternion().setFromRotationMatrix(basis) };
		}
		const d = this.district; if (!d) return;
		this.frame.toLocal(d.ecef, d.kit.group.position); d.kit.group.quaternion.copy(this.frame.qInv).multiply(d.q); d.kit.update(t / 1000);
	}

	get stats() { return this.manager.stats; }
	get plantsBusy() { return this.vegetation.busy; }
	/** buildings around you still being made (the loading screen waits for them) */
	get buildingsBusy() { return this.buildings.stats.loading; }
	/** the Assists panel's switches: the drawn buildings and the satellite colour on the ground */
	setShow(buildings: boolean, imagery: boolean) { this.buildings.root.visible = buildings; this.manager.imageryEnabled = imagery; }
	/** the light at the ship's height and the Sun's elevation (auto-exposure included): what turns night from black into moonlit ground */
	get lighting() { return this.lit; }
	/** where the Launch Hall stands (degrees): no trees, no city inside it (docs/fly/36) */
	private hall: [number, number] | null = null; private hole = new THREE.Matrix4();
	private inHall(la: number, lo: number) { const h = this.hall; if (!h) return false; return Math.hypot((la - h[0]) * 111_195, (lo - h[1]) * 111_195 * Math.cos((h[0] * Math.PI) / 180)) < HALL_CLEAR_M; }
	life: ReturnType<typeof createLife> | null = null; private dummy = new THREE.Object3D(); private idQ = new THREE.Quaternion(); private tmpP = new THREE.Vector3(); private rq = new THREE.Quaternion();

	/** The Vault, its lift and walking about the surface: the same life the Earth scene had, hung from this layer. */
	startLife(o: { shipId: string; onView: (v: LifeView) => void; onScreen: (tab: string) => void; say: (t: string) => void }) {
		if (this.life) return this.life;
		this.life = createLife({ THREE, scene: this.root as unknown as THREE.Scene, frame: this.frame, terrain: this.manager.terrain, solids: this.buildings.solids, shipId: o.shipId, kestrelLength: 12, onView: o.onView, onHome: (la, lo) => { this.hall = [la, lo]; this.buildings.keepOut([[la, lo]], HALL_CLEAR_M); }, onScreen: o.onScreen, say: o.say });
		return this.life;
	}
	/** Run the life for a frame. While it has the stage (Vault, lift, on foot) it also sets the real camera; returns true then. */
	driveLife(dt: number, t: number, walk: WalkInput, cam: THREE.PerspectiveCamera, shipEcef: V3): boolean {
		const life = this.life; if (!life) return false;
		const lc = this.localCam; lc.position.copy(cam.position).applyMatrix4(this.inv); lc.quaternion.copy(this.qInv).multiply(cam.quaternion); lc.fov = cam.fov; lc.near = cam.near; lc.far = cam.far; lc.aspect = cam.aspect; lc.up.set(0, 1, 0);
		this.tmpP.set(shipEcef[0], shipEcef[1], shipEcef[2]); this.frame.toLocal(this.tmpP, this.shipLocal);
		life.update(dt, t, walk, lc, this.tmpP.set(shipEcef[0], shipEcef[1], shipEcef[2]), this.shipLocal, this.idQ, this.dummy);
		if (life.stage === 'fly') return false;
		cam.position.copy(lc.position).applyMatrix4(this.root.matrix); this.rq.setFromRotationMatrix(this.root.matrix); cam.quaternion.copy(this.rq).multiply(lc.quaternion);
		if (Math.abs(cam.fov - lc.fov) > 0.01 || cam.near !== lc.near) { cam.fov = lc.fov; cam.near = lc.near; cam.updateProjectionMatrix(); }
		return true;
	}

	/** Hang the local frame from the space scene and draw the Earth's tiles, cities, sky and clouds around the ship. */
	update(p: LayerInput): void {
		setDetailHeight(p.agl); /* the procedural ground: full near the surface, gone at 20 km */
		const { M, shipI, shipEcef, C, camera } = p;
		if (!this.anchored || this.frame.needsRebase(this.v.set(shipEcef[0], shipEcef[1], shipEcef[2]))) { this.frame.setAnchor(shipEcef); this.anchored = true; }
		// local → render: render = C(M·(anchor + basis·local) − shipI), one rigid transform
		const B = this.frame.basis.elements, col = (i: number): V3 => C(mulMV(M, [B[i * 4]!, B[i * 4 + 1]!, B[i * 4 + 2]!]));
		const a = this.frame.anchor, ai = mulMV(M, [a.x, a.y, a.z]), tr = C([ai[0] - shipI[0], ai[1] - shipI[1], ai[2] - shipI[2]]), ex = col(0), ey = col(1), ez = col(2);
		this.root.matrix.makeBasis(this.v.set(...ex), new THREE.Vector3(...ey), new THREE.Vector3(...ez)).setPosition(tr[0], tr[1], tr[2]);
		this.root.matrixWorldNeedsUpdate = true; this.root.visible = true;
		this.inv.copy(this.root.matrix).invert(); this.qInv.setFromRotationMatrix(this.inv);
		// the lift shaft is cut out of the ground under the Launch Hall
		{ const h = this.life?.hall; if (h) { h.updateMatrix(); const hm = this.hole.copy(h.matrix).invert().multiply(this.inv); holeUniforms.uHoleInv.value.elements = hm.elements.slice(); holeUniforms.uHoleOn.value = 1; } else holeUniforms.uHoleOn.value = 0; }
		// the camera in local coordinates
		const lc = this.localCam; lc.position.copy(camera.position).applyMatrix4(this.inv); lc.quaternion.copy(this.qInv).multiply(camera.quaternion);
		lc.fov = camera.fov; lc.aspect = camera.aspect; lc.near = camera.near; lc.far = camera.far; lc.updateProjectionMatrix(); lc.updateMatrixWorld(true);
		const camEcef = this.frame.toEcef(lc.position, new THREE.Vector3()), cg = ecefToGeodetic(camEcef.x, camEcef.y, camEcef.z), upE = upAt(cg.lat, cg.lon);
		const g = ecefToGeodetic(shipEcef[0], shipEcef[1], shipEcef[2]), latD = (g.lat * 180) / Math.PI, lonD = (g.lon * 180) / Math.PI;
		// the Sun and the light through the air
		const now = new Date((p.jd - 2440587.5) * 86400000);
		if (p.t - this.sunAt > 500) { this.sunAt = p.t; const s = sunEcef(now); this.sunE.set(s[0], s[1], s[2]); this.gast = gastRad(now); }
		const sunLocal = this.frame.dirToLocal(this.sunE, new THREE.Vector3()).normalize(), upLocal = this.frame.dirToLocal(upE, new THREE.Vector3()).normalize();
		const sunElev = (Math.asin(Math.max(-1, Math.min(1, sunLocal.dot(upLocal)))) * 180) / Math.PI, camAlt = Math.max(1, cg.h);
		if (p.t - this.litAt > 250) { this.litAt = p.t; this.lit = lightingFor(camAlt, sunElev); }
		this.buildings.facade.uNight.value = nightFactor(sunElev); this.buildings.facade.uTime.value = p.t / 1000;
		this.sky.mesh.position.copy(lc.position);
		const u = this.sky.uniforms; u.uCamUp.value.copy(upLocal); u.uAlt.value = camAlt; u.uSun.value.copy(sunLocal); u.uStars.value = this.lit.starVisibility;
		this.mEcef3.setFromMatrix4(this.frame.basis); u.uToEcef.value.copy(this.mEcef3);
		this.rz.set(Math.cos(this.gast), -Math.sin(this.gast), 0, Math.sin(this.gast), Math.cos(this.gast), 0, 0, 0, 1); this.mInertial.multiplyMatrices(this.rz, this.mEcef3); u.uToInertial.value.copy(this.mInertial);
		// the ground, the cities, the clouds
		this.manager.pinUnderfoot(latD, lonD, g.h);
		this.manager.update(this.frame, lc, [camEcef.x, camEcef.y, camEcef.z], p.viewportHeight, p.t);
		this.buildings.update(this.frame, latD, lonD, p.agl, p.t, this.manager.stats.underfootReady);
		this.placeDistrict(latD, lonD, p.t);
		this.frame.toLocal(new THREE.Vector3(shipEcef[0], shipEcef[1], shipEcef[2]), this.shipLocal);
		const bst = this.buildings.stats;
		this.traffic.update(p.t / 1000, this.shipLocal, this.shipLocal.y - p.agl, latD, lonD, p.agl, bst.cells > 0 ? bst.buildings / bst.cells / 220 : 0);
		/* the weather here, and what grows under us */
		const under = this.manager.field.height(lonD, latD) ?? 0, w = (this.weather = weatherAt(latD, lonD, p.jd * 24, under));
		const daylight = Math.max(0, Math.min(1, (this.lit.sunElevation + 6) / 20));
		this.clouds.weather(w.cover, Math.max(w.rain, w.snow * 0.5));
		this.rain.update(w, lc.position, p.agl, daylight, p.t / 1000);
		const a2 = this.frame.anchor, camLat = (cg.lat * 180) / Math.PI, camLon = (cg.lon * 180) / Math.PI;
		detailUniforms.uLush.value = Math.min(1, cover(camLat, camLon, under).grass); /* the ground turns green where grass grows */
		this.vegetation.update({ height: (la, lo) => this.manager.field.height(lo, la), open: (la, lo) => !isWater('Earth', la, lo) && !this.inHall(la, lo) && this.buildings.solids.roofAt((la * Math.PI) / 180, (lo * Math.PI) / 180, 1e5) === null },
			camLat, camLon, Math.max(0, cg.h - under), (la, lo, h, out) => this.frame.toLocal(out.set(...geodeticToEcef((la * Math.PI) / 180, (lo * Math.PI) / 180, h)), out), `${a2.x}|${a2.y}|${a2.z}`, Math.hypot(...w.wind), p.t / 1000, daylight * (1 - 0.35 * w.cover), [latD, lonD]);
		this.clouds.update(lc.position, [camEcef.x, camEcef.y, camEcef.z], this.frame.basis, Math.sin((this.lit.sunElevation * Math.PI) / 180), Date.now() / 1000);
	}

	/** A drawn building or flying car touching a ship sphere of radius r at this Earth-fixed position: the push-out in Earth-fixed metres and the unit normal, or null. */
	hit(shipEcef: V3, r: number): { push: V3; normal: V3; depth: number; roof: boolean } | null {
		const g = ecefToGeodetic(shipEcef[0], shipEcef[1], shipEcef[2]);
		if (!this.buildings.solids.near(g.lat, g.lon, g.h, r + 4)) return null;
		const h = this.buildings.solids.sphere(g.lat, g.lon, g.h, r); if (!h) return null;
		const b = enuBasis(g.lat, g.lon), n: V3 = [b.east[0] * h.e + b.north[0] * h.n + b.up[0] * h.u, b.east[1] * h.e + b.north[1] * h.n + b.up[1] * h.u, b.east[2] * h.e + b.north[2] * h.n + b.up[2] * h.u];
		return { push: [n[0] * h.depth, n[1] * h.depth, n[2] * h.depth], normal: n, depth: h.depth, roof: h.roof };
	}

	hide() { this.root.visible = false; }
	dispose() { setSphereDatum(null); this.life?.dispose(); this.district?.kit.dispose(); this.traffic.dispose(); this.vegetation.dispose(); this.rain.dispose(); this.manager.dispose(); this.buildings.dispose(); this.sky.dispose(); }
}
