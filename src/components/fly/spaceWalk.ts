// Out of the seat away from Earth: walking on a moon or planet, or a tethered spacewalk in orbit. Same scene, no cuts.
// The space scene draws everything relative to the ship, so this only has to place the camera (and some rocks) around it.
import type * as T from 'three';
import { BODY_RADIUS, around, canBoard, newWalker, openMove, stepFall, stepFloat, stepWalker, type Fall, type Floater, type Walker, type WalkInput } from '@/lib/fly/base/walker';
import { EYE } from '@/lib/fly/base/layout';
import { airDensity, bodyById, type BodyId } from '@/lib/fly/worlds/bodies';
import { bodyFrame, muOf, norm, radiusOf, unit, type V3 } from '@/lib/fly/worlds/frames';
import { patchHeight, type terrainPatch } from '@/lib/fly/worlds/render';
import { createPlayerBody } from '@/lib/fly/npc/body';
import { surfaceOf, type SpaceState } from '@/lib/fly/sim/spaceflight';
import { createSoundscape } from '@/lib/fly/fx/soundscape';
import { createLag } from '@/lib/fly/camera/follow';
import type { SpaceSpot } from '@/lib/fly/game/resume';

type Three = typeof import('three');
export interface GroundPatch { mesh: T.Mesh; tp: ReturnType<typeof terrainPatch>; half: number; n: number }
export type OutMode = 'none' | 'walk' | 'eva';

const RAD = Math.PI / 180, CELL = 16, REACH = 6, PER_CELL = 3;
const dot3 = (a: ArrayLike<number>, b: ArrayLike<number>) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
const bodyFixed = (lat: number, lon: number): V3 => [Math.cos(lat * RAD) * Math.cos(lon * RAD), Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD)];
const rnd = (a: number, b: number, c: number) => { const x = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return x - Math.floor(x); };

export function createSpaceWalk(d: { THREE: Three; scene: T.Scene; say(text: string): void; onView(mode: OutMode, prompt: string): void }) {
	const { THREE, scene } = d;
	let mode: OutMode = 'none', prompt = '', walker: Walker = newWalker(), floater: Floater = { x: 0, y: 2, z: 10, yaw: 0, pitch: 0, vx: 0, vy: 0, vz: 0 };
	let fall: Fall = { h: Number.NaN, vy: 0, grounded: true }, jumpHeld = false, size = 8, rockKey = '', centre: { lat: number; lon: number } | null = null, shift = 0;
	const sound = createSoundscape();
	const lamp = new THREE.PointLight(0xfff2dd, 0, 60, 1.4); scene.add(lamp);
	const rockGeo = new THREE.DodecahedronGeometry(1, 0), rockMat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, flatShading: true });
	const rocks = new THREE.InstancedMesh(rockGeo, rockMat, (REACH * 2 + 1) ** 2 * PER_CELL); rocks.frustumCulled = false; rocks.count = 0;
	const m4 = new THREE.Matrix4(), rq = new THREE.Quaternion(), rs = new THREE.Vector3(), rp = new THREE.Vector3(), re = new THREE.Euler(), q = new THREE.Quaternion();
	const view = (p: string) => { if (p !== prompt) { prompt = p; d.onView(mode, prompt); } };
	const setMode = (m: OutMode) => { mode = m; prompt = ''; d.onView(mode, ''); };
	const hull = () => Math.max(3, size * 0.45);

	/** Ship's local east/north at where it rests, in body-fixed axes. */
	const axes = (lat: number, lon: number) => ({ up: bodyFixed(lat, lon), east: [-Math.sin(lon * RAD), Math.cos(lon * RAD), 0] as V3, north: [-Math.sin(lat * RAD) * Math.cos(lon * RAD), -Math.sin(lat * RAD) * Math.sin(lon * RAD), Math.cos(lat * RAD)] as V3 });
	/** Where (x east, z south) metres from the ship falls on the drawn patch. */
	const onPatch = (s: SpaceState, p: GroundPatch, x: number, z: number) => {
		const l = s.landed!, a = axes(l.lat, l.lon), R = radiusOf(s.ref);
		const w: V3 = [a.up[0] * R + a.east[0] * x - a.north[0] * z, a.up[1] * R + a.east[1] * x - a.north[1] * z, a.up[2] * R + a.east[2] * x - a.north[2] * z];
		const lx = dot3(w, p.tp.east), ly = dot3(w, p.tp.north);
		return { w, a, lx, ly, mesh: patchHeight(p.tp.pos, p.n, p.half, lx, ly, p.tp.warp) };
	};

	/** Loose stones round you (or round the landed ship): something to judge distance and speed by on bare ground. */
	const strew = (s: SpaceState, p: GroundPatch) => {
		const cx = Math.floor((mode === 'walk' ? walker.x : 0) / CELL), cz = Math.floor((mode === 'walk' ? walker.z : 0) / CELL);
		const key = `${s.ref}:${s.landed!.lat.toFixed(3)}:${s.landed!.lon.toFixed(3)}:${cx}:${cz}:${p.mesh.geometry.uuid}`;
		if (key === rockKey) return;
		rockKey = key; rockMat.color.set(bodyById(s.ref as BodyId).colour).multiplyScalar(0.8);
		let n = 0;
		for (let i = cx - REACH; i <= cx + REACH; i++) for (let j = cz - REACH; j <= cz + REACH; j++) for (let k = 0; k < PER_CELL; k++) {
			const x = (i + rnd(i, j, k)) * CELL, z = (j + rnd(j, k, i)) * CELL, big = rnd(k, i, j), r = 0.05 + big * big * big * 0.55;
			if (Math.hypot(x, z) < hull() + 1) continue;
			const at = onPatch(s, p, x, z);
			rq.setFromEuler(re.set(rnd(i, k, j) * 6.28, rnd(j, i, k) * 6.28, rnd(k, j, i) * 6.28));
			rocks.setMatrixAt(n++, m4.compose(rp.set(at.lx, at.ly, at.mesh + r * 0.25), rq, rs.set(r, r * (0.6 + rnd(i, j, 7)), r * 0.6)));
		}
		rocks.count = n; rocks.instanceMatrix.needsUpdate = true;
	};

	/* third person on another world: your body stands in a holder turned to the ground you are on */
	const body = createPlayerBody(THREE), bodyFloor = new THREE.Group(), bodyM = new THREE.Matrix4(); bodyFloor.add(body.group); d.scene.add(bodyFloor);
	const lag = createLag();
	let third = true; /* outside the ship you see yourself; V looks through your own eyes */

	const api = {
		toggleView() { if (mode !== 'walk') return false; third = !third; return true; },
		get mode() { return mode; },
		/** Where the ground patch should be centred: on you while walking, otherwise leave it to the ship. */
		get centre() { return mode === 'walk' ? centre : null; },
		/** Metres to raise the drawn ground so the resting ship stands on it. */
		get shift() { return shift; },
		/** Open the hatch: onto the ground if the ship is resting, outside on a tether if it is above the air. */
		/** The ship has been brought to where you stand: put yourself a few paces from it again. */
		summon() { if (mode === 'walk') { walker = newWalker(0, hull() + 3, walker.yaw); fall = { h: Number.NaN, vy: 0, grounded: true }; } else if (mode === 'eva') floater = { x: 0, y: 1.5, z: hull() + 1.5, yaw: 0, pitch: 0, vx: 0, vy: 0, vz: 0 }; },
		exit(s: SpaceState, shipSize: number): boolean {
			size = shipSize;
			if (mode !== 'none') return false;
			if (s.landed) {
				if (s.ref === 'Sun' || !bodyById(s.ref as BodyId).landable) { d.say('There is no ground to stand on here'); return false; }
				walker = newWalker(0, hull() + 3, 0); fall = { h: Number.NaN, vy: 0, grounded: true }; setMode('walk');
			} else {
				const air = s.ref === 'Sun' ? 0 : airDensity(bodyById(s.ref as BodyId), Math.max(0, norm(s.pos) - radiusOf(s.ref)));
				if (air > 1e-6) { d.say('Get out once you are down, or above the air'); return false; }
				floater = { x: 0, y: 1.5, z: hull() + 1.5, yaw: 0, pitch: 0, vx: 0, vy: 0, vz: 0 }; setMode('eva');
			}
			sound.resume(); sound.hatch();
			return true;
		},
		/** Back into the seat, if you are at the ship. */
		board(): boolean {
			if (mode === 'none' || prompt !== 'Board your ship') return false;
			sound.hatch(); setMode('none'); centre = null;
			return true;
		},
		drag(dx: number, dy: number) {
			const turn = (w: { yaw: number; pitch: number }) => ({ yaw: w.yaw + dx * 0.005, pitch: Math.max(-1.4, Math.min(1.4, w.pitch - dy * 0.005)) });
			if (mode === 'walk') walker = { ...walker, ...turn(walker) }; else if (mode === 'eva') floater = { ...floater, ...turn(floater) };
		},
		/** Draw the stones and seat the ground under the ship. Call whenever the patch is shown. */
		ground(s: SpaceState, p: GroundPatch | null) {
			if (!p || !s.landed) { shift = 0; rocks.visible = false; return; }
			if (rocks.parent !== p.mesh) { rocks.removeFromParent(); p.mesh.add(rocks); rockKey = ''; }
			rocks.visible = true;
			const terrain = surfaceOf(s)?.terrain ?? 0;
			shift = terrain - (p.tp.centreHeight + onPatch(s, p, 0, 0).mesh);
			strew(s, p);
		},
		/**
		 * One frame while outside. `keys` are the held keys; `att` the ship's attitude; `foot` how far its feet are below its origin.
		 * Places the camera and returns true.
		 */
		update(dt: number, s: SpaceState, keys: Set<string>, att: T.Quaternion, camera: T.PerspectiveCamera, p: GroundPatch | null, foot: number, sunlit: boolean, volume: number): boolean {
			sound.level(volume); sound.ambience(mode === 'none' ? 'seat' : 'suit');
			lamp.intensity = mode === 'none' ? 0 : sunlit ? 0 : 40;
			if (mode !== 'walk' || !third) body.hide();
			if (mode === 'none') return false;
			const axis = (neg: string, pos: string) => (keys.has(pos) ? 1 : 0) - (keys.has(neg) ? 1 : 0);
			const input: WalkInput = { fwd: axis('s', 'w'), side: axis('a', 'd'), turn: axis('ArrowLeft', 'ArrowRight') + (keys.has('q') ? -1 : 0), look: axis('ArrowDown', 'ArrowUp'), run: keys.has('Shift'), jump: keys.has(' ') };
			if (mode === 'eva') {
				floater = stepFloat(floater, { ...input, lift: (keys.has(' ') ? 1 : 0) - (keys.has('c') ? 1 : 0), brake: keys.has('x') }, dt, hull());
				camera.position.set(floater.x, floater.y, floater.z).applyQuaternion(att);
				camera.quaternion.copy(att).multiply(q.setFromEuler(re.set(floater.pitch, -floater.yaw, 0, 'YXZ')));
				lamp.position.copy(camera.position);
				view(Math.hypot(floater.x, floater.y, floater.z) <= hull() + 3 ? 'Board your ship' : '');
				return true;
			}
			if (!s.landed || !p || s.ref === 'Sun') { setMode('none'); return false; } // the ship left without you: back in the seat
			const g = muOf(s.ref) / radiusOf(s.ref) ** 2;
			const r = stepWalker(walker, input, dt, around(openMove, { x: 0, z: 0 }, hull())); walker = r.w; if (r.step && fall.grounded) sound.step('carpet', input.run); // boots heard through the suit: dull
			const at = onPatch(s, p, walker.x, walker.z), floor = p.tp.centreHeight + at.mesh + shift;
			if (!Number.isFinite(fall.h)) fall = { h: floor, vy: 0, grounded: true };
			const jump = !!input.jump && !jumpHeld; jumpHeld = !!input.jump;
			const f = stepFall(fall, floor, g, dt, jump); if (f.landedAt > 2) sound.step('carpet', true); fall = f;
			const n = Math.hypot(...at.w), up: V3 = [at.w[0] / n, at.w[1] / n, at.w[2] / n];
			centre = { lat: Math.asin(up[2]) / RAD, lon: Math.atan2(up[1], up[0]) / RAD };
			// same frame as the drawn mesh: its centre, then east/north/up, with the ship's feet below its origin
			const base = radiusOf(s.ref) - foot + p.tp.centreHeight + shift, z = fall.h - p.tp.centreHeight - shift + EYE + (fall.grounded ? Math.sin(walker.bob) * 0.025 : 0);
			const M = bodyFrame(s.ref as BodyId, s.jd), mv = (v: V3): V3 => [M[0] * v[0] + M[1] * v[1] + M[2] * v[2], M[3] * v[0] + M[4] * v[1] + M[5] * v[2], M[6] * v[0] + M[7] * v[1] + M[8] * v[2]];
			const C = (v: V3): V3 => [v[0], v[2], -v[1]];
			const eye = mv([0, 1, 2].map((i) => p.tp.up[i]! * (base + z) + p.tp.east[i]! * at.lx + p.tp.north[i]! * at.ly) as V3);
			camera.position.set(...C([eye[0] - s.pos[0], eye[1] - s.pos[1], eye[2] - s.pos[2]]));
			const north = unit([up[1] * at.a.east[2] - up[2] * at.a.east[1], up[2] * at.a.east[0] - up[0] * at.a.east[2], up[0] * at.a.east[1] - up[1] * at.a.east[0]]);
			const cy = Math.cos(walker.yaw), sy = Math.sin(walker.yaw), cp = Math.cos(walker.pitch), sp = Math.sin(walker.pitch);
			const look = mv([0, 1, 2].map((i) => (north[i]! * cy + at.a.east[i]! * sy) * cp + up[i]! * sp) as V3);
			camera.up.set(...C(mv(up)));
			camera.lookAt(camera.position.x + C(look)[0], camera.position.y + C(look)[1], camera.position.z + C(look)[2]);
			lamp.position.copy(camera.position);
			if (third) {
				const X = new THREE.Vector3(...C(mv(at.a.east))), Y = new THREE.Vector3(...C(mv(up))), Z = new THREE.Vector3().crossVectors(X.normalize(), Y.normalize());
				X.crossVectors(Y, Z);
				bodyFloor.quaternion.setFromRotationMatrix(bodyM.makeBasis(X, Y, Z));
				bodyFloor.position.copy(camera.position).addScaledVector(Y, -(EYE + (fall.grounded ? Math.sin(walker.bob) * 0.025 : 0)));
				body.show(dt, performance.now() / 1000, 0, 0, 0, walker.yaw, input.run, walker.x, walker.z);
				camera.position.add(new THREE.Vector3(0.45, 0.3, 4.6).applyQuaternion(camera.quaternion));
				const l = lag(dt, walker.x, walker.z); camera.position.add(new THREE.Vector3(l.x, 0, l.z).applyQuaternion(bodyFloor.quaternion));
			}
			view(canBoard(walker, { x: 0, z: 0 }, size) && Math.hypot(walker.x, walker.z) < hull() + BODY_RADIUS + 3 ? 'Board your ship' : '');
			return true;
		},
		snapshot(): { stage: SpaceSpot['stage']; walker: SpaceSpot['walker'] } {
			if (mode === 'eva') return { stage: 'eva', walker: { ...floater } };
			return { stage: mode === 'walk' ? 'walk' : 'fly', walker: { x: walker.x, y: Number.isFinite(fall.h) ? fall.h : 0, z: walker.z, yaw: walker.yaw, pitch: walker.pitch, vx: 0, vy: 0, vz: 0 } };
		},
		resume(spot: SpaceSpot, shipSize: number) {
			size = shipSize;
			const w = spot.walker;
			if (spot.stage === 'eva') { floater = { ...w }; setMode('eva'); }
			else if (spot.stage === 'walk' && spot.landed) { walker = { ...newWalker(w.x, w.z, w.yaw), pitch: w.pitch }; fall = { h: Number.NaN, vy: 0, grounded: true }; setMode('walk'); }
		},
		sound,
		dispose() { body.dispose(); d.scene.remove(bodyFloor); rocks.removeFromParent(); rocks.dispose(); rockGeo.dispose(); rockMat.dispose(); scene.remove(lamp); sound.dispose(); },
	};
	return api;
}
