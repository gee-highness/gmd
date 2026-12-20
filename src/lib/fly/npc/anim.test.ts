// src/lib/fly/npc/anim.test.ts
// People walk fore and aft, whichever way they and the room are turned.
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createMover } from './anim';

/** A stick person on the game's bone names, in a room turned `room` radians, with bone axes deliberately skewed. */
function person(room: number) {
	const root = new THREE.Group(); root.rotation.y = room;
	const holder = new THREE.Group(); root.add(holder);
	const skew = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.4, 1.1, -0.7));
	const add = (name: string, parent: THREE.Object3D, x: number, y: number, z = 0) => {
		const b = new THREE.Bone(); b.name = `CC_Base_${name}`; parent.add(b); holder.updateMatrixWorld(true);
		b.position.copy(parent.worldToLocal(holder.localToWorld(new THREE.Vector3(x, y, z))));
		b.quaternion.copy(parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(holder.getWorldQuaternion(new THREE.Quaternion()).multiply(skew)));
		holder.updateMatrixWorld(true); return b;
	};
	const hip = add('Hip', holder, 0, 0.95);
	for (const [s, x] of [['L', 0.1], ['R', -0.1]] as const) {
		const th = add(`${s}_Thigh`, hip, x, 0.92), ca = add(`${s}_Calf`, th, x, 0.5, 0.01); add(`${s}_Foot`, ca, x, 0.08);
		const ua = add(`${s}_Upperarm`, hip, x * 2, 1.45), fa = add(`${s}_Forearm`, ua, x * 2, 1.15); add(`${s}_Hand`, fa, x * 2, 0.88);
	}
	return { root, holder };
}
const at = (holder: THREE.Object3D, name: string) => holder.worldToLocal(holder.getObjectByName(`CC_Base_${name}`)!.getWorldPosition(new THREE.Vector3()));

describe.each([0, 1.57, 3.5])('a person in a room turned %f', (room) => {
	const run = (speed: number) => {
		const { holder } = person(room), m = createMover(THREE, holder), seen = { foot: [] as THREE.Vector3[], hand: [] as THREE.Vector3[], other: [] as THREE.Vector3[] };
		for (let i = 0; i < 240; i++) {
			m.update(1 / 60, i / 60, 0, (i / 60) * speed, 0, false); holder.updateMatrixWorld(true);
			if (i > 120) { seen.foot.push(at(holder, 'L_Foot')); seen.hand.push(at(holder, 'L_Hand')); seen.other.push(at(holder, 'R_Foot')); }
		}
		return seen;
	};
	const span = (p: THREE.Vector3[], k: 'x' | 'y' | 'z') => Math.max(...p.map((v) => v[k])) - Math.min(...p.map((v) => v[k]));

	it('swings legs and arms fore and aft, not side to side', () => {
		const s = run(1.3);
		expect(span(s.foot, 'z')).toBeGreaterThan(0.35); expect(span(s.foot, 'x')).toBeLessThan(0.04);
		expect(span(s.hand, 'z')).toBeGreaterThan(0.2); expect(span(s.hand, 'x')).toBeLessThan(0.08);
		expect(Math.min(...s.foot.map((v) => v.y))).toBeGreaterThan(0.04);
		expect(Math.max(...s.foot.map((v, i) => Math.abs(v.z - s.other[i]!.z)))).toBeGreaterThan(0.3);
	});

	it('stands still with feet planted and a living upper body', () => {
		const s = run(0);
		expect(span(s.foot, 'z')).toBeLessThan(0.02); expect(span(s.foot, 'y')).toBeLessThan(0.02);
		expect(span(s.hand, 'z') + span(s.hand, 'x')).toBeGreaterThan(0.001);
	});
});
