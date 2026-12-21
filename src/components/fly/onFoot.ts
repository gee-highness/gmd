// Life on foot inside the flying scene: the Vault under the launch pad, the walk out to your ship, the lift to the surface,
// and climbing out wherever you land. One scene, one camera, no cuts: flight just pauses while you are out of the seat.
import type * as T from 'three';
import { EYE, roomAt, roomById, screenAt, type Screen } from '@/lib/fly/base/layout';
import { BODY_RADIUS, LIFT_SECONDS, SHIP_SPOT, WAKE, around, canBoard, liftAt, newWalker, solidMove, stepFall, stepWalker, vaultMove, type Fall, type Walker, type WalkInput, type WallHit } from '@/lib/fly/base/walker';
import { geoOf } from '@/lib/fly/sim/earthflight';
import type { EarthSpot, Home, WalkerSpot } from '@/lib/fly/game/resume';
import type { SolidIndex } from '@/lib/fly/earth/collision';
import { enuBasis, geodeticToEcef } from '@/lib/fly/earth/geo';
import type { LocalFrame } from '@/lib/fly/earth/frame';
import type { TerrainQuery } from '@/lib/fly/sim/earthflight';
import { gameLength } from '@/lib/fly/ship/flightModel';
import { rosterById } from '@/lib/fly/ships/roster';
import { buildBase, type BaseScene } from './baseScene';
import { FLOOR_Y, LIFT_SCALE } from './elevator';
import { RAIL_MARGIN, callShip as hangarCall, newHangar, onPad, padLocked, padState, roofClearToLaunch, stepHangar, stowShip, type Hangar } from '@/lib/fly/base/hangar';
import { createSoundscape } from '@/lib/fly/fx/soundscape';
import { createPlayerBody } from '@/lib/fly/npc/body';
import { createLag } from '@/lib/fly/camera/follow';

type Three = typeof import('three');
export type Stage = 'fly' | 'vault' | 'lift' | 'surface';
export interface LifeView { stage: Stage; prompt: string; ready: boolean }
export interface LifeDeps {
	THREE: Three; scene: T.Scene; frame: LocalFrame; terrain: TerrainQuery; /** the city's walls and roofs */ solids: SolidIndex; shipId: string; /** another ship was picked: put it on screen */ onShip?: (id: string) => void; /** length of the flying Kestrel model, so the parked one matches it */ kestrelLength: number;
	onView(v: LifeView): void; /** the home pad is known: keep the city clear of it (degrees) */ onHome(latDeg: number, lonDeg: number): void; onScreen(tab: string): void; say(text: string): void;
}
const R = 6_371_000, APRON_M = 1000 /* the lift's concrete surround */, RAISE = 3.4 /* the hall's floor stands clear of the highest ground round it */;
const smooth = (u: number) => u * u * (3 - 2 * u);

export function createLife(d: LifeDeps) {
	const { THREE, scene, frame } = d;
	/* third person: your own body, in a holder whose axes are the floor's (x east, y up, z south) */
	const body = createPlayerBody(THREE), bodyFloor = new THREE.Group(), basisM = new THREE.Matrix4(), axX = new THREE.Vector3(), axY = new THREE.Vector3(), axZ = new THREE.Vector3(); bodyFloor.add(body.group); scene.add(bodyFloor);
	let third = true, moving = false;
	/* the camera lets you move off before it comes after you */
	const lag = createLag(), lagged = new THREE.Vector3();
	const trail = (cam: import('three').Camera, dt: number) => { const l = lag(dt, walker.x, walker.z); cam.position.add(lagged.set(l.x, 0, l.z).applyQuaternion(bodyFloor.quaternion)); };
	let lastShip: T.Vector3 | null = null, dir = 1; const lt = () => (dir > 0 ? liftT : LIFT_SECONDS - liftT);
	let stage: Stage = 'fly', walker: Walker = newWalker(), liftT = 0, blend = 1, prompt = '', ready = true, frozen = false, stopSiren: (() => void) | null = null, disposed = false;
	/* the Launch Hall's pad and roof: the ship waits in storage until you call it (docs/fly/36) */
	let hangar: Hangar = newHangar();
	// work lights for the ride up: the shaft is otherwise unlit until the hatch lets daylight down
	const fill = new THREE.HemisphereLight(0xcfe0ff, 0x6a5440, 0); scene.add(fill);
	let apron: { lat: number; lon: number; h: number } | null = null;
	let home: { lat: number; lon: number; heading: number } | null = null, building = false;
	let vault: { base: BaseScene; holder: T.Group; origin: T.Vector3; q: T.Quaternion } | null = null;
	const known = (id: string) => (rosterById(id) ? id : 'kestrel'), lengthOf = (id: string) => (id === 'kestrel' ? d.kestrelLength : gameLength(id));
	let ship = known(d.shipId), shipLen = lengthOf(ship);
	const fromPos = new THREE.Vector3(), fromQ = new THREE.Quaternion(), tmp = new THREE.Vector3(), look = new THREE.Matrix4(), e = new THREE.Euler(), q = new THREE.Quaternion();
	const ground = new THREE.Vector3(), east = new THREE.Vector3(), north = new THREE.Vector3(), up = new THREE.Vector3();
	const view = () => d.onView({ stage, prompt, ready });
	/** how far the ship itself blocks the way */
	let hull = Math.max(2, shipLen * 0.22);
	const GRAVITY = 9.81, DECK = 2 /* the ship's origin rides this far above what it stands on */;
	let fall: Fall = { h: 0, vy: 0, grounded: true }, jumpHeld = false, here: { lat: number; lon: number; h: number } | null = null;
	/** lat/lon (radians) of a spot x metres east, z metres south of the ship */
	const spot = (s: { lat: number; lon: number }, x: number, z: number) => ({ lat: s.lat - z / R, lon: s.lon + x / (R * Math.cos(s.lat)) });
	const groundAt = (lat: number, lon: number, feet: number) => Math.max(api.terrain.height(lat, lon) ?? -Infinity, d.solids.roofAt(lat, lon, feet + 0.6) ?? -Infinity);
	const degrees = (v: number) => (v * 180) / Math.PI;
	const setPrompt = (p: string) => { if (p !== prompt) { prompt = p; view(); } };
	/* the ship you landed on the pad, out of it: once you are off the elevator it goes down to storage and the roof closes */
	let stowing = false, shipStowed = false, outerIris = 0; const qInv = new THREE.Quaternion();
	const setStage = (s: Stage) => { stage = s; prompt = ''; if (s === 'fly') shipStowed = false; view(); };
	const callTheShip = () => { const r = hangarCall(hangar, walker); hangar = r.h; d.say(r.say); if (r.h.call === 'rising') { stopSiren?.(); stopSiren = sound.alarm(); sound.hatch(); } };
	/** nobody walks onto the pad while it moves */
	const lockedPad = (mv: typeof vaultMove) => (x: number, z: number, dx: number, dz: number): [number, number] => { const r = mv(x, z, dx, dz); return padLocked(hangar) && onPad(r[0], r[1], RAIL_MARGIN) && !onPad(x, z, RAIL_MARGIN) ? [x, z] : r; };
	const sound = createSoundscape();
	/** What is underfoot: the room's own floor inside, the lift's steel deck or the concrete round it outside. */
	const footstep = (running: boolean) => {
		const room = stage === 'vault' ? roomAt(walker.x, walker.z) : null;
		const floor = stage === 'surface' ? (Math.abs(walker.x) < 100 && Math.abs(walker.z) < 100 ? 'metal' : 'concrete') : !room || room === 'gantry' ? 'metal' : roomById(room).floor === 'plate' ? 'metal' : roomById(room).floor === 'panel' ? 'carpet' : 'concrete';
		sound.step(floor, running);
	};

	/** The terrain the ship flies over, with a level concrete apron around the home pad. */
	const terrain: TerrainQuery = {
		height(lat, lon) {
			const h = d.terrain.height(lat, lon);
			if (!apron) return h;
			const dn = (lat - apron.lat) * R, de = (lon - apron.lon) * R * Math.cos(apron.lat);
			return Math.hypot(dn, de) <= APRON_M ? apron.h : h;
		},
	};

	async function buildVault(lat: number, lon: number, headingDeg: number) {
		const t0 = typeof performance !== 'undefined' ? performance.now() : 0; /* the build time is logged, so a hitch near a hub can be measured instead of guessed */
		const holder = new THREE.Group(); holder.name = 'vault'; holder.visible = false; scene.add(holder);
		const base = await buildBase(THREE, holder as unknown as T.Scene, ship, { shipZ: SHIP_SPOT.z, shipYaw: 0, shipLength: shipLen });
		if (typeof performance !== 'undefined') console.info(`Launch Hall built in ${Math.round(performance.now() - t0)} ms`);
		if (disposed) { base.dispose(); scene.remove(holder); return; }
		const b = enuBasis(lat, lon), turn = ((180 - headingDeg) * Math.PI) / 180;
		const basis = new THREE.Matrix4().makeBasis(new THREE.Vector3(...b.east), new THREE.Vector3(...b.up), new THREE.Vector3(...b.north).negate());
		const hq = new THREE.Quaternion().setFromRotationMatrix(basis).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn));
		// the parked ship's spot at the top of the lift sits exactly on the pad
		const lift = new THREE.Vector3(SHIP_SPOT.x, 30 * LIFT_SCALE, SHIP_SPOT.z).applyQuaternion(hq);
		const origin = new THREE.Vector3(...geodeticToEcef(lat, lon, apron!.h)).sub(lift);
		// the shaft: walls round the three open sides, with lamps to read the climb by
		const wall = new THREE.MeshStandardMaterial({ color: 0x3a3f4a, roughness: 0.9 }), lamp = new THREE.MeshBasicMaterial({ color: 0xffc76a, toneMapped: false });
		const half = 20 * LIFT_SCALE, top = 30 * LIFT_SCALE - 1, box = (w: number, h: number, dp: number, m: T.Material, x: number, y: number, z: number) => { const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, dp), m); mesh.position.set(x, y, z); holder.add(mesh); };
		box(2, top, half * 2, wall, half + 1, top / 2, 120); box(half * 2, top, 2, wall, 0, top / 2, 120 + half + 1); box(half * 2, top - 7, 2, wall, 0, (top + 7) / 2, 120 - half - 1);
		for (let y = 14; y < top; y += 18) { box(0.6, 0.6, half * 1.6, lamp, half - 0.2, y, 120); box(half * 1.6, 0.6, 0.6, lamp, 0, y, 120 + half - 0.2); }
		// deep in a shaft with nothing to reflect, bare metal reads black: take the shine down
		holder.traverse((o) => { const m = (o as T.Mesh).material as T.MeshStandardMaterial | undefined; if (m && 'metalness' in m && m.metalness > 0.35) { m.metalness = 0.35; m.roughness = Math.max(m.roughness, 0.55); } });
		vault = { base, holder, origin, q: hq };
		/* test hook: /fly?callship=1 calls the ship as soon as the hall has stood up (the rise and the roof can be watched without walking to the console) */
		try { if (typeof location !== 'undefined' && new URLSearchParams(location.search).get('callship')) window.setTimeout(() => { if (stage === 'vault') callTheShip(); }, 4000); } catch { /* no window */ }
		building = false; if (!ready) { ready = true; view(); }
	}

	const place = () => { if (!vault) return; frame.toLocal(vault.origin, vault.holder.position); vault.holder.quaternion.copy(frame.qInv).multiply(vault.q); vault.holder.updateMatrixWorld(true); };

	const padHeight = (lat: number, lon: number) => {
		let h = Math.max(0, d.terrain.height(lat, lon) ?? 0);
		for (const rad of [40, 90, 180, 320]) for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; h = Math.max(h, d.terrain.height(lat + (Math.cos(a) * rad) / R, lon + (Math.sin(a) * rad) / (R * Math.cos(lat))) ?? 0); } /* the highest ground within the lift's surround, so the drawn land never rises through the pad */
		return h + RAISE;
	};

	const api = {
		/** V: see yourself from behind, or through your own eyes. */
		toggleView() { if (stage === 'vault' || stage === 'surface') { third = !third; d.say(third ? 'Third person (V to look through your own eyes)' : 'First person'); return true; } return false; },
		terrain,
		get stage() { return stage; },
		get onFoot() { return stage === 'vault' || stage === 'surface'; },
		/** 1 deep in the Vault, 0 under the open sky: scales outdoor light and haze. */
		get under() { return stage === 'vault' ? 1 : stage === 'lift' ? 1 - liftAt(lt()).lift : 0; },
		/** A panel (terminal, menu) is open: hold still. */
		set frozen(v: boolean) { frozen = v; },
		/** Start in the Vault under this pad. Returns the apron height the ship should stand on. */
		startInVault(latDeg: number, lonDeg: number, headingDeg: number, level?: number): number {
			const lat = (latDeg * Math.PI) / 180, lon = (lonDeg * Math.PI) / 180;
			/* the hall already built on the way in is kept when you land within 30 m of it, facing the same way: no second build, and it does not shift under you */
			if (vault && home && apron && Math.abs(home.heading - headingDeg) < 1 && Math.hypot((lat - home.lat) * 6371000, (lon - home.lon) * 6371000 * Math.cos(lat)) < 30) {
				stopSiren?.(); stopSiren = null; blend = 1; hangar = newHangar(); d.onHome(degrees(home.lat), degrees(home.lon));
				stage = 'vault'; walker = newWalker(WAKE.x, WAKE.z, WAKE.yaw); ready = true; building = false; view();
				return apron.h;
			}
			if (vault) { vault.base.dispose(); scene.remove(vault.holder); vault = null; }
			stopSiren?.(); stopSiren = null; blend = 1; hangar = newHangar();
			apron = { lat, lon, h: level ?? padHeight(lat, lon) };
			d.onHome(latDeg, lonDeg);
			stage = 'vault'; walker = newWalker(WAKE.x, WAKE.z, WAKE.yaw); ready = false; view(); home = { lat, lon, heading: headingDeg }; building = true;
			void buildVault(lat, lon, headingDeg).catch((err) => { console.error(err); ready = true; stage = 'fly'; view(); });
			return apron.h;
		},
		/** Where home is, when you did not start in it (back from space): it streams in as you approach. */
		setHome(latDeg: number, lonDeg: number, heading: number, level?: number) { d.onHome(latDeg, lonDeg); home = { lat: (latDeg * Math.PI) / 180, lon: (lonDeg * Math.PI) / 180, heading }; if (level !== undefined) apron = { lat: home.lat, lon: home.lon, h: level }; },
		/** Carry on from a saved spot: on foot, below the pad or in the seat, wherever that was. */
		resume(s: EarthSpot) {
			const w = () => { walker = { ...newWalker(s.walker.x, s.walker.z, s.walker.yaw), pitch: s.walker.pitch }; };
			if (s.home && s.stage === 'vault') { api.startInVault(s.home.lat, s.home.lon, s.home.heading, s.home.h); w(); return; }
			if (s.home) api.setHome(s.home.lat, s.home.lon, s.home.heading, s.home.h);
			if (s.stage === 'surface') { w(); fall = { h: Number.NaN, vy: 0, grounded: true }; setStage('surface'); }
		},
		/** What to save: where you are on foot (or below the pad), and where home is. */
		snapshot(): { stage: EarthSpot['stage']; walker: WalkerSpot; home: Home | null } {
			return { stage: stage === 'lift' ? 'fly' : stage, walker: { x: walker.x, z: walker.z, yaw: walker.yaw, pitch: walker.pitch }, home: home ? { lat: degrees(home.lat), lon: degrees(home.lon), heading: home.heading, h: apron?.h } : null };
		},
		/** Where you are while out on the ground, so the world streams round you and not round the parked ship (radians, m). */
		get walkerGeo() { return stage === 'surface' ? here : null; },
		/** Ask for the ship from the hall (the console, or Wren): it rises on the pad. False when you are not in the hall. */
		/** the hall's holder while it is drawn (the Earth layer cuts the lift shaft out of the ground under it) */
		get hall(): T.Group | null { return vault && vault.holder.visible ? vault.holder : null; },
		get shipStowed(): boolean { return shipStowed; },
		callShip(): boolean { if (stage !== 'vault') return false; callTheShip(); return true; },
		/** Another ship was picked at the Vault's fleet screen: swap it on the lift. */
		setShip(id: string) {
			const next = known(id);
			if (next === ship) return;
			ship = next; shipLen = lengthOf(ship); hull = Math.max(2, shipLen * 0.22); d.onShip?.(ship);
			if (vault) { vault.base.dispose(); scene.remove(vault.holder); vault = null; }
			if (home && apron && stage === 'vault') { ready = false; building = true; view(); void buildVault(home.lat, home.lon, home.heading).catch((err) => { console.error(err); ready = true; view(); }); }
			sound.clunk();
		},
		/** Ride the lift down into the Vault: landed on your own pad, ship stopped. */
		lower(landed: boolean) {
			if (stage !== 'fly') return;
			if (!landed) { d.say('Land first, then lower the lift'); return; }
			if (!home || !vault || !lastShip || lastShip.distanceTo(tmp.set(...geodeticToEcef(home.lat, home.lon, apron?.h ?? 0))) > 400) { d.say('The lift is on your home pad: land there first'); return; }
			hangar = newHangar(); dir = -1; liftT = 0; stopSiren = sound.alarm(); sound.hatch(); setStage('lift'); d.say('Lowering into storage');
		},
		/** The ship has been brought to where you stand: put yourself a few paces from it again. */
		summon() { if (stage !== 'surface') return; walker = newWalker(0, shipLen * 0.6 + 2, walker.yaw); fall = { h: Number.NaN, vy: 0, grounded: true }; },
		/** Climb out of a landed ship. */
		getOut(landed: boolean) {
			if (stage !== 'fly') return;
			if (!landed) { d.say('Land first, then get out'); return; }
			walker = newWalker(0, shipLen * 0.6 + 2, 0); fall = { h: Number.NaN, vy: 0, grounded: true }; setStage('surface'); sound.hatch(); // south of the ship, looking north at it
		},
		interact(cam: T.Camera) {
			if (stage === 'surface') { if (prompt === 'Board your ship') { fromPos.copy(cam.position); fromQ.copy(cam.quaternion); blend = 0; sound.hatch(); setStage('fly'); } return; }
			if (stage !== 'vault' || !ready) return;
			if (hangar.call === 'ready' && canBoard(walker, SHIP_SPOT, shipLen)) { if (!roofClearToLaunch(hangar)) { d.say('The roof is still opening. One moment.'); return; } fromPos.copy(cam.position); fromQ.copy(cam.quaternion); blend = 0; sound.hatch(); setStage('fly'); d.say('Hold Space to take off'); return; }
			const s: Screen | null = screenAt(walker.x, walker.z, walker.yaw);
			if (s) { if (s.opens === 'launch') callTheShip(); else d.onScreen(s.opens); }
		},
		drag(dx: number, dy: number) { if (api.onFoot) walker = { ...walker, yaw: walker.yaw + dx * 0.005, pitch: Math.max(-1.2, Math.min(1.2, walker.pitch - dy * 0.005)) }; },
		/**
		 * One frame. `shipEcef` is the ship (on the ground while you are out of it). Moves the camera when you are not in the seat
		 * and returns true if it did; in the seat it eases the chase camera in after boarding.
		 */
		update(dt: number, t: number, input: WalkInput, cam: T.PerspectiveCamera, shipEcef: T.Vector3, shipLocal: T.Vector3, shipQ: T.Quaternion, kestrel: T.Object3D): boolean {
			place(); lastShip = shipEcef;
			{ const was = hangar.call; hangar = stepHangar(hangar, dt); if (was === 'rising' && hangar.call === 'ready') { stopSiren?.(); stopSiren = null; sound.clunk(); d.say('Your ship is up. Climb aboard.'); } }
			if (stage === 'surface' && vault && !stowing && !shipStowed) { /* off the elevator: send the ship down */
				tmp.copy(shipLocal).sub(vault.holder.position).applyQuaternion(qInv.copy(vault.holder.quaternion).invert());
				if (onPad(tmp.x, tmp.z, -4) && Math.hypot(walker.x, walker.z) > shipLen * 0.6 + 14) { stowing = true; shipStowed = true; hangar = stowShip({ call: 'ready', t: 0, iris: 1 }); stopSiren?.(); stopSiren = sound.alarm(); sound.hatch(); d.say('Stand clear: your ship is going down to storage'); }
			}
			if (stowing && hangar.call === 'stored') { stowing = false; stopSiren?.(); stopSiren = null; sound.clunk(); walker = newWalker(WAKE.x, WAKE.z, WAKE.yaw); hangar = newHangar(); ready = true; setStage('vault'); d.say('Ship stored. Back in the hall'); }
			fill.intensity = stage === 'lift' ? 2.4 * (1 - 0.6 * liftAt(lt()).lift) : 0;
			fill.position.copy(cam.up);
			sound.ambience(stage === 'fly' ? 'seat' : stage, stage === 'lift' ? liftAt(lt()).lift : 0);
			// stream the Vault: dropped once you are well away from the home pad, built again on the way back
			if (home && (stage === 'fly' || stage === 'surface')) {
				const km = shipEcef.distanceTo(tmp.set(...geodeticToEcef(home.lat, home.lon, apron?.h ?? 0))) / 1000;
				if (!apron && km < 10 && d.terrain.height(home.lat, home.lon) !== null) apron = { lat: home.lat, lon: home.lon, h: padHeight(home.lat, home.lon) };
				if (km > 1.2 && stage === 'fly' && hangar.call !== 'stored') hangar = newHangar();
				if (vault && km > 12) { vault.base.dispose(); scene.remove(vault.holder); vault = null; }
				else if (!vault && !building && apron && km < 10) { building = true; void buildVault(home.lat, home.lon, home.heading).catch((err) => { console.error(err); home = null; }); }
			}
			if (!third || (stage !== 'vault' && stage !== 'surface')) body.hide();
			const seated = stage === 'fly' || stage === 'surface';
			kestrel.visible = seated && kestrel.visible; if (shipStowed) kestrel.visible = false;
			if (vault) {
				const near = vault.holder.position.distanceToSquared(shipLocal) < 8000 ** 2; /* the building stands there to be seen from the air, not only once you are out */
				vault.holder.visible = near;
				{ /* a ship coming in to land on the pad: the roof opens for it */ const dh = vault.holder.position.distanceTo(shipLocal), want = (stage === 'fly' && dh < 900) || (stage === 'surface' && !stowing && !shipStowed && dh < 400) ? 1 : 0; outerIris += Math.max(-dt / 6, Math.min(dt / 6, want - outerIris)); }
				const parked = stage === 'vault' ? hangar.call !== 'stored' : stage === 'lift' || stowing;
				vault.base.ship.root.visible = parked;
				if (near) {
					const l = stage === 'vault' || stowing ? padState(hangar) : stage === 'lift' ? liftAt(lt()) : { lift: hangar.call === 'ready' ? 1 : 0, hatch: hangar.call === 'ready' ? 1 : 0 };
					vault.base.hall.setIris(stage === 'lift' ? Math.min(1, l.lift * 2.5) : Math.max(hangar.iris, stage === 'fly' || stage === 'surface' ? outerIris : 0));
					vault.base.update({ t, x: walker.x, z: walker.z, bay: 1, near: null });
					vault.base.elevator.update(l.lift, l.hatch, t, stage === 'lift' || hangar.call === 'rising' || hangar.call === 'lowering');
					if (parked) vault.base.ship.root.position.y = vault.base.elevator.root.position.y + vault.base.elevator.platformY(l.lift) + vault.base.ship.foot;
				}
			}
			if (stage === 'vault') {
				if (!frozen && ready) { const r = stepWalker(walker, input, dt, around(lockedPad(vaultMove), SHIP_SPOT, hull)); walker = r.w; if (r.step) footstep(input.run); }
				if (!vault) return false;
				cam.position.set(walker.x, FLOOR_Y + EYE + Math.sin(walker.bob) * 0.025, walker.z).applyQuaternion(vault.holder.quaternion).add(vault.holder.position);
				cam.quaternion.copy(vault.holder.quaternion).multiply(q.setFromEuler(e.set(walker.pitch, -walker.yaw, 0, 'YXZ')));
				if (third) {
					bodyFloor.position.copy(vault.holder.position).add(tmp.set(0, FLOOR_Y, 0).applyQuaternion(vault.holder.quaternion)); bodyFloor.quaternion.copy(vault.holder.quaternion);
					body.show(dt, t, walker.x, 0, walker.z, walker.yaw, !!input.run);
					cam.position.add(tmp.set(0.35, 0.35, 2.3).applyQuaternion(cam.quaternion)); /* over the right shoulder, close: it is indoors */
					trail(cam, dt);
				}
				const s = screenAt(walker.x, walker.z, walker.yaw);
				setPrompt(hangar.call === 'ready' && canBoard(walker, SHIP_SPOT, shipLen) ? 'Board your ship' : s ? (s.opens === 'launch' ? (hangar.call === 'stored' ? 'Call your ship' : 'Your ship is on the pad') : s.label) : '');
				return true;
			}
			if (stage === 'lift' && vault) {
				liftT += dt;
				const y = vault.base.ship.root.position.y, away = shipLen * 0.9 + 6;
				cam.position.set(-away * 0.7, y + away * 0.42, SHIP_SPOT.z - away * 0.75).applyQuaternion(vault.holder.quaternion).add(vault.holder.position);
				tmp.set(0, y + 1, SHIP_SPOT.z).applyQuaternion(vault.holder.quaternion).add(vault.holder.position);
				up.set(0, 1, 0).applyQuaternion(vault.holder.quaternion);
				cam.quaternion.setFromRotationMatrix(look.lookAt(cam.position, tmp, up));
				if (liftT >= LIFT_SECONDS && dir < 0) { stopSiren?.(); stopSiren = null; sound.clunk(); walker = newWalker(WAKE.x, WAKE.z, WAKE.yaw); hangar = newHangar(); ready = true; setStage('vault'); d.say('Back in the hall'); return true; }
				if (liftT >= LIFT_SECONDS) { stopSiren?.(); stopSiren = null; sound.clunk(); fromPos.copy(cam.position); fromQ.copy(cam.quaternion); blend = 0; setStage('fly'); d.say('On the surface. Hold Space to take off'); }
				return true;
			}
			if (stage === 'surface') {
				const g = geoOf(shipEcef), base = enuBasis(g.lat, g.lon);
				east.set(...base.east); north.set(...base.north); up.set(...base.up);
				const datum = g.h - DECK; // the level the ship stands on
				if (!Number.isFinite(fall.h)) fall = { h: datum, vy: 0, grounded: true };
				if (!frozen) {
					const hitAt = (x: number, z: number): WallHit => { const p = spot(g, x, z); return d.solids.sphere(p.lat, p.lon, fall.h + 1, BODY_RADIUS); };
					const r = stepWalker(walker, input, dt, around(solidMove(hitAt), { x: 0, z: 0 }, hull)); walker = r.w; if (r.step && fall.grounded) footstep(input.run);
					const p = spot(g, walker.x, walker.z), floor = groundAt(p.lat, p.lon, fall.h), jump = !!input.jump && !jumpHeld; jumpHeld = !!input.jump;
					const f = stepFall(fall, Number.isFinite(floor) ? floor : fall.h, GRAVITY, dt, jump); if (f.landedAt > 3) footstep(true); fall = f;
				}
				const p = spot(g, walker.x, walker.z); here = { lat: p.lat, lon: p.lon, h: fall.h };
				ground.copy(shipEcef).addScaledVector(east, walker.x).addScaledVector(north, -walker.z).addScaledVector(up, fall.h - datum - DECK + EYE + (fall.grounded ? Math.sin(walker.bob) * 0.025 : 0));
				frame.toLocal(ground, cam.position);
				// look direction: yaw from north, pitch up
				tmp.copy(north).multiplyScalar(Math.cos(walker.yaw)).addScaledVector(east, Math.sin(walker.yaw)).multiplyScalar(Math.cos(walker.pitch)).addScaledVector(up, Math.sin(walker.pitch)).applyMatrix4(frame.inverse).add(cam.position);
				up.applyMatrix4(frame.inverse);
				cam.quaternion.setFromRotationMatrix(look.lookAt(cam.position, tmp, up));
				if (third) {
					ground.copy(shipEcef).addScaledVector(axX.set(...base.east), walker.x).addScaledVector(axY.set(...base.north), -walker.z).addScaledVector(axZ.set(...base.up), fall.h - datum - DECK);
					frame.toLocal(ground, bodyFloor.position);
					frame.toLocal(ground.copy(shipEcef).add(axX.set(...base.east)), axX).sub(frame.toLocal(shipEcef, axZ)); axY.copy(up); axZ.crossVectors(axX.normalize(), axY.normalize());
					bodyFloor.quaternion.setFromRotationMatrix(basisM.makeBasis(axX, axY, axZ));
					body.show(dt, t, 0, 0, 0, walker.yaw, !!input.run, walker.x, walker.z);
					cam.position.add(tmp.set(0.45, 0.3, 4.6).applyQuaternion(cam.quaternion));
					trail(cam, dt);
				}
				setPrompt(canBoard(walker, { x: 0, z: 0 }, shipLen) && fall.h - datum < 3 ? 'Board your ship' : '');
				return true;
			}
			if (blend < 1) { blend = Math.min(1, blend + dt / 1.6); const u = smooth(blend); cam.position.lerpVectors(fromPos, cam.position, u); q.copy(cam.quaternion); cam.quaternion.copy(fromQ).slerp(q, u); }
			return false;
		},
		sound,
		dispose() {
			disposed = true; scene.remove(fill); body.dispose(); scene.remove(bodyFloor); stopSiren?.(); sound.dispose();
			if (vault) { vault.base.dispose(); scene.remove(vault.holder); vault = null; }
		},
	};
	return api;
}
