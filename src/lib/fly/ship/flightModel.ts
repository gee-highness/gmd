// src/lib/fly/ship/flightModel.ts
// The ship on screen over Earth, whichever one was picked. Flight uses +X for the nose; every built ship is modelled
// nose +Z, so it is turned here, stood so its feet reach where the Kestrel's gear would, and given its own pilot's eye.
import * as THREE from 'three';
import { PILOT_EYE } from '../camera';
import { cabinGlow } from './cabinGlow';
import { loadShipModel } from './models';
import { rosterById } from '../ships/roster';
import type { buildKestrel } from './kestrel';
import type { ShipControls } from './kit/mech';

/** how far below the ship's origin the flight model's gear touches, metres */
export const GEAR_DEPTH = 2.03;

type Kestrel = ReturnType<typeof buildKestrel>;
export interface FlightModel {
	root: THREE.Object3D; length: number; eye: THREE.Vector3;
	setFirstPerson(on: boolean, exposure?: number): void; setGear(e: number): void; setPods: Kestrel['setPods']; setControls(c: Partial<ShipControls>): void;
	/** 0…1: how hard the belly lift jets are working */ setLift(v: number): void;
	update(dt: number): void; dispose(): void;
}

/** how long each size class is drawn in the game, metres: parked and flying must match */
export const gameLength = (id: string) => [10, 22, 40, 80, 160][rosterById(id)?.size ?? 1];

export async function flightModel(THREE3: typeof THREE, id: string, kestrel: () => Kestrel): Promise<FlightModel> {
	if (id === 'kestrel') {
		const k = kestrel(), length = new THREE3.Box3().setFromObject(k.root).getSize(new THREE3.Vector3()).x;
		const glow = cabinGlow(k.root);
		return { root: k.root, length, eye: PILOT_EYE.clone(), setFirstPerson: (on, exposure) => { k.setFirstPerson(on); glow(on, exposure); }, setGear: (e) => k.setGear(e), setPods: (t) => k.setPods(t), setControls: (c) => k.setControls(c), setLift: () => {}, update: (dt) => k.update(dt), dispose: () => k.dispose() };
	}
	const m = await loadShipModel(THREE3, id, gameLength(id));
	const root = new THREE3.Group(), turn = new THREE3.Group(); turn.rotation.y = Math.PI / 2; turn.position.y = m.foot - GEAR_DEPTH; turn.add(m.root); root.add(turn);
	const held: Partial<ShipControls> = { gear: 1, lift: 0, vtol: 0 };
	return {
		root, length: m.length, eye: new THREE3.Vector3(m.eye[2], m.eye[1] + turn.position.y, -m.eye[0]),
		setFirstPerson: (on, exposure) => m.setFirstPerson(on, exposure), setGear: (e) => { held.gear = e; m.setGear(e); },
		setPods: (t) => { held.vtol = (t.left + t.right) / 2; },
		setControls: (c) => { Object.assign(held, c); }, setLift: (v) => { held.lift = v; },
		update: (dt) => m.update(dt, held), dispose: () => m.dispose(),
	};
}
