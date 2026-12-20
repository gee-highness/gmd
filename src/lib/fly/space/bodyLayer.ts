// src/lib/fly/space/bodyLayer.ts - the Moon, Mars and every other landable world drawn with the SAME tile pipeline as the Earth (docs/fly/34 phase 4):
// quadtree tiles with five distance bands of detail, built off the main thread where possible, hung from one rigid transform in the scene.
// Heights come from the very function the ship's physics reads (worlds/terrain heightAt), colours from the world's own map (the downloaded one for the
// Moon, Mars and Mercury, the painted one elsewhere). Nothing is fetched. Ground is raised by 20 km on a datum 20 km smaller, which puts it in exactly
// the same place while keeping every height positive, so the pipeline never mistakes a low plain for a sea.
import * as THREE from 'three';
import { EarthManager } from '../earth/manager';
import { LocalFrame } from '../earth/frame';
import { setSphereDatum, tileLat, tileLon, type TileId } from '../earth/geo';
import { setGroundLift } from '../earth/quadtree';
import type { HeightTile } from '../earth/terrarium';
import { bodyById, type BodyId } from '../worlds/bodies';
import { heightAt } from '../worlds/terrain';
import { bodyTexture } from '../worlds/render';
import { loadRealMap } from '../worlds/realMaps';

type V3 = [number, number, number];
const LIFT = 20_000, TILE = 256, STEP = 8, N = TILE / STEP + 1;
const mulMV = (M: number[], v: V3): V3 => [M[0]! * v[0] + M[1]! * v[1] + M[2]! * v[2], M[3]! * v[0] + M[4]! * v[1] + M[5]! * v[2], M[6]! * v[0] + M[7]! * v[1] + M[8]! * v[2]];
const hash = (a: number, b: number) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };
let chain: Promise<unknown> = Promise.resolve();
/** one tile's worth of making per frame */
const slot = <T>(fn: () => T | Promise<T>): Promise<T> => { const run = chain.then(() => new Promise<void>((r) => requestAnimationFrame(() => r()))).then(fn); chain = run.catch(() => undefined); return run; };

export interface BodyLayerInput { M: number[]; /** ship position, inertial, m (the render origin) */ shipI: V3; /** ship position in the body's fixed frame, m */ shipFixed: V3; C: (v: V3) => V3; camera: THREE.PerspectiveCamera; viewportHeight: number; t: number }

export class BodyLayer {
	readonly root = new THREE.Group();
	readonly frame = new LocalFrame();
	private manager: EarthManager;
	private map: { data: Uint8Array | Uint8ClampedArray; width: number; height: number };
	private localCam = new THREE.PerspectiveCamera(); private inv = new THREE.Matrix4(); private qInv = new THREE.Quaternion(); private v = new THREE.Vector3(); private anchored = false;
	private readonly radius: number;

	constructor(readonly id: BodyId, thin: boolean) {
		this.radius = bodyById(id).radiusKm * 1000;
		setSphereDatum(this.radius - LIFT); /* before anything below is built */
		this.map = { data: bodyTexture(id, 512, 256), width: 512, height: 256 };
		void loadRealMap(id).then((m) => { if (m) this.map = m; }).catch(() => undefined);
		this.manager = new EarthManager({ loadHeights: (t) => slot(() => this.heights(t)), loadImage: (t) => slot(async () => ({ image: await createImageBitmap(this.picture(t)), tile: t })) },
			{ tolerance: thin ? 5 : 3, maxTiles: thin ? 160 : 320, maxConcurrent: 4, maxImageConcurrent: 2, maxBuildsPerFrame: thin ? 1 : 2, cheapMaterials: true });
		(this.manager as unknown as { updateGlobe: () => void }).updateGlobe = () => undefined; /* the under-globe is the Earth's picture: this world has its own sphere in the scene */
		this.root.matrixAutoUpdate = false; this.root.frustumCulled = false; this.root.add(this.manager.root);
	}

	/** heights on a coarse grid (the ground has no finer detail worth the time), blended up to the tile */
	private grid(t: TileId): { h: Float32Array; lats: number[]; lons: number[] } {
		const lats: number[] = [], lons: number[] = [], h = new Float32Array(N * N), crater = (360 / 2 ** t.z / TILE) * STEP * (Math.PI / 180) * (this.radius / 1000);
		for (let g = 0; g < N; g++) { const f = Math.min(TILE - 1, g * STEP) + 0.5; lats.push(tileLat(t.z, t.y + f / TILE)); lons.push(tileLon(t.z, t.x + f / TILE)); }
		for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) h[y * N + x] = heightAt(this.id, lats[y]!, lons[x]!, crater);
		return { h, lats, lons };
	}
	private cache = new Map<string, Float32Array>();
	private heights(t: TileId): HeightTile {
		const key = `${t.z}/${t.x}/${t.y}`; let heights = this.cache.get(key);
		if (!heights) {
			const { h } = this.grid(t); heights = new Float32Array(TILE * TILE);
			for (let py = 0; py < TILE; py++) { const gy = Math.min(N - 2, Math.floor(py / STEP)), v = Math.min(1, (py - gy * STEP) / STEP);
				for (let px = 0; px < TILE; px++) { const gx = Math.min(N - 2, Math.floor(px / STEP)), u = Math.min(1, (px - gx * STEP) / STEP), i = gy * N + gx; heights[py * TILE + px] = LIFT + h[i]! * (1 - u) * (1 - v) + h[i + 1]! * u * (1 - v) + h[i + N]! * (1 - u) * v + h[i + N + 1]! * u * v; } }
			if (this.cache.size > 160) this.cache.delete(this.cache.keys().next().value as string);
			this.cache.set(key, heights);
		}
		return { id: t, size: TILE, heights };
	}
	/** the world's map over this tile, with relief shading and close-up grain so it is not a blur up close */
	private picture(t: TileId): ImageData {
		const { heights } = this.heights(t), out = new ImageData(TILE, TILE), { data, width, height } = this.map, mPerPx = (2 * Math.PI * this.radius) / 2 ** t.z / TILE;
		for (let py = 0; py < TILE; py++) {
			const lat = tileLat(t.z, t.y + (py + 0.5) / TILE), my = Math.min(height - 1, Math.max(0, Math.floor(((90 - lat) / 180) * height)));
			for (let px = 0; px < TILE; px++) {
				const lon = tileLon(t.z, t.x + (px + 0.5) / TILE), mx = Math.min(width - 1, Math.max(0, Math.floor(((lon + 180) / 360) * width))), s = (my * width + mx) * 4;
				const hx = heights[py * TILE + Math.min(TILE - 1, px + 1)]! - heights[py * TILE + Math.max(0, px - 1)]!, hy = heights[Math.min(TILE - 1, py + 1) * TILE + px]! - heights[Math.max(0, py - 1) * TILE + px]!;
				const shade = Math.max(0.55, Math.min(1.35, 1 + ((hx - hy) / Math.max(1, mPerPx * 2)) * 1.6)), grain = 0.9 + 0.2 * hash(t.x * TILE + px + t.z * 7, t.y * TILE + py), k = shade * grain, o = (py * TILE + px) * 4;
				out.data[o] = data[s]! * k; out.data[o + 1] = data[s + 1]! * k; out.data[o + 2] = data[s + 2]! * k; out.data[o + 3] = 255;
			}
		}
		return out;
	}

	get stats() { return this.manager.stats; }
	/** The world's own colour instead of the Earth's greens while a picture loads, and a faint glow (sky- and earthshine) so night is dim, never black. */
	private dress() {
		const own = new THREE.Color(bodyById(this.id).colour);
		this.manager.root.traverse((o) => {
			const mesh = o as THREE.Mesh; if (!mesh.isMesh) return;
			const m = mesh.material as THREE.MeshLambertMaterial; if (m.userData.dressed === (m.map ? 2 : 1)) return;
			if (m.map) { m.emissive.set(0xffffff); m.emissiveMap = m.map; m.emissiveIntensity = 0.14; m.userData.dressed = 2; }
			else { m.vertexColors = false; m.color.copy(own); m.emissive.copy(own).multiplyScalar(0.14); m.userData.dressed = 1; }
			m.needsUpdate = true;
		});
	}

	update(p: BodyLayerInput): void {
		const { M, shipI, shipFixed, C, camera } = p;
		setSphereDatum(this.radius - LIFT); setGroundLift(LIFT); /* the Earth layer sets its own; this keeps the shared geodesy right while this world is drawn */
		if (!this.anchored || this.frame.needsRebase(this.v.set(shipFixed[0], shipFixed[1], shipFixed[2]))) { this.frame.setAnchor(shipFixed); this.anchored = true; }
		const B = this.frame.basis.elements, col = (i: number): V3 => C(mulMV(M, [B[i * 4]!, B[i * 4 + 1]!, B[i * 4 + 2]!]));
		const a = this.frame.anchor, ai = mulMV(M, [a.x, a.y, a.z]), tr = C([ai[0] - shipI[0], ai[1] - shipI[1], ai[2] - shipI[2]]);
		this.root.matrix.makeBasis(new THREE.Vector3(...col(0)), new THREE.Vector3(...col(1)), new THREE.Vector3(...col(2))).setPosition(tr[0], tr[1], tr[2]);
		this.root.matrixWorldNeedsUpdate = true; this.root.visible = true;
		this.inv.copy(this.root.matrix).invert(); this.qInv.setFromRotationMatrix(this.inv);
		const lc = this.localCam; lc.position.copy(camera.position).applyMatrix4(this.inv); lc.quaternion.copy(this.qInv).multiply(camera.quaternion);
		lc.fov = camera.fov; lc.aspect = camera.aspect; lc.near = camera.near; lc.far = camera.far; lc.updateProjectionMatrix(); lc.updateMatrixWorld(true);
		const cam = this.frame.toEcef(lc.position, new THREE.Vector3()), r = Math.hypot(shipFixed[0], shipFixed[1], shipFixed[2]);
		this.manager.pinUnderfoot((Math.asin(shipFixed[2] / r) * 180) / Math.PI, (Math.atan2(shipFixed[1], shipFixed[0]) * 180) / Math.PI, r - (this.radius - LIFT));
		this.manager.update(this.frame, lc, [cam.x, cam.y, cam.z], p.viewportHeight, p.t);
		this.dress();
	}
	hide() { this.root.visible = false; setGroundLift(0); }
	dispose() { this.manager.dispose(); this.cache.clear(); setSphereDatum(null); setGroundLift(0); }
}
