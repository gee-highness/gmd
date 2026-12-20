import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildShip, disposeShip, familyOf } from '../primitives';
import { ROSTER } from '../../ships/roster';
import type { Mechanics, ShipControls } from './mech';

const POSES: Partial<ShipControls>[] = [
	{ gear: 1 }, { gear: 0.75 }, { gear: 0.5 }, { gear: 0.25 }, { gear: 0 }, { bay: 0.5 }, { bay: 1 }, { radiator: 1 }, { brake: 1 },
	{ pitch: 1, yaw: 1, roll: 1, throttle: 1, vtol: 1.57, tool: 1, az: 2, el: 1 }, { pitch: -1, yaw: -1, roll: -1, vtol: -1.57, el: -0.08 },
];
const one = (family: string) => ROSTER.find((s) => familyOf(s) === family)!;
const FAMILIES = ['needle', 'nacelle', 'stealth', 'hauler', 'yacht', 'gunboat', 'capital', 'twinhull', 'liner', 'pod'];

describe('ship mechanisms', () => {
	it('every ram stays inside its stroke through every pose', () => {
		const bad: string[] = [];
		for (const f of FAMILIES) {
			const s = one(f), g = buildShip(THREE, s.id), mech = g.userData.mech as Mechanics;
			for (const pose of POSES) {
				mech.set({ gear: 1, bay: 0, radiator: 0, brake: 0, pitch: 0, yaw: 0, roll: 0, throttle: 0, vtol: 0, tool: 0, az: 0, el: 0, ...pose });
				for (const r of mech.rig.ramStrokes()) if (!(r.stroke >= -0.02 && r.stroke <= 1.02)) bad.push(`${s.id} ${r.name} ${r.stroke.toFixed(2)} ${JSON.stringify(pose)}`);
			}
			disposeShip(g);
		}
		expect(bad.slice(0, 12)).toEqual([]);
	}, 60_000);

	it('gear reaches the ground when down and folds up out of the way', () => {
		for (const f of FAMILIES) {
			const g = buildShip(THREE, one(f).id), mech = g.userData.mech as Mechanics;
			const low = () => { g.updateMatrixWorld(true); let y = Infinity; for (const o of g.children) { const m = o as THREE.SkinnedMesh; if (!m.isSkinnedMesh || m.name === 'plume') continue; m.computeBoundingBox(); y = Math.min(y, m.boundingBox!.min.y); } return y; };
			const down = low(); mech.set({ gear: 0 }); const up = low();
			expect(up, f).toBeGreaterThan(down);
			disposeShip(g);
		}
	}, 60_000);

	it('slews at a finite rate instead of snapping', () => {
		const g = buildShip(THREE, one('needle').id), mech = g.userData.mech as Mechanics;
		mech.update(1, { gear: 0 });
		expect(mech.state.gear).toBeGreaterThan(0.5); expect(mech.state.gear).toBeLessThan(1);
		disposeShip(g);
	});
});
