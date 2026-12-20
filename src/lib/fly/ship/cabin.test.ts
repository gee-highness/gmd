import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CABIN, CABIN_START, buildCabin, cabinStep } from './cabin';

describe('the cabin behind the seat', () => {
	it('walks aft when you face aft, and stops at the bulkhead', () => {
		let p = CABIN_START;
		for (let i = 0; i < 400; i++) p = cabinStep(p, Math.PI, 1, 0, 0.05);
		expect(p.z).toBeCloseTo(CABIN.back + 0.3, 6); expect(Math.abs(p.x)).toBeLessThan(0.01);
	});
	it('never goes through a wall, whichever way you push', () => {
		for (let yaw = 0; yaw < 6.3; yaw += 0.4) {
			let p = CABIN_START;
			for (let i = 0; i < 300; i++) p = cabinStep(p, yaw, 1, 1, 0.05);
			expect(Math.abs(p.x)).toBeLessThanOrEqual(CABIN.half); expect(p.z).toBeGreaterThan(CABIN.back); expect(p.z).toBeLessThan(CABIN.front);
		}
	});
	it('is closed at floor, ceiling and back', () => {
		const root = buildCabin(THREE); root.updateMatrixWorld(true);
		const eye = new THREE.Vector3(0, CABIN.eye, -2.5);
		for (const dir of [[0, -1, 0], [0, 1, 0], [0, 0, -1]] as const) {
			const hit = new THREE.Raycaster(eye, new THREE.Vector3(...dir)).intersectObject(root, true);
			expect(hit.length, String(dir)).toBeGreaterThan(0);
		}
	});
});

import { ROSTER } from '../ships/roster';
import { cabinKitFor, cabinSpecFor } from './cabin';
describe('each ship has its own room', () => {
	it('every roster ship gets a closed room that fits its size, and the kits differ', () => {
		const kits = new Set<string>(), lens: number[] = [];
		for (const s of ROSTER) {
			const spec = cabinSpecFor(s); kits.add(cabinKitFor(s)); lens[s.size] = spec.front - spec.back;
			const root = buildCabin(THREE, undefined, s); root.updateMatrixWorld(true);
			expect(root.children.length, s.id).toBeGreaterThan(20);
			const eye = new THREE.Vector3(0, spec.eye, (spec.front + spec.back) / 2);
			for (const dir of [[0, -1, 0], [0, 1, 0]] as const) expect(new THREE.Raycaster(eye, new THREE.Vector3(...dir)).intersectObject(root, true).length, `${s.id} ${dir}`).toBeGreaterThan(0);
			let p = { x: 0, z: spec.front - 0.6 };
			for (let i = 0; i < 600; i++) p = cabinStep(p, Math.PI, 1, 0.5, 0.05, spec);
			expect(p.z, s.id).toBeGreaterThanOrEqual(spec.back); expect(Math.abs(p.x), s.id).toBeLessThanOrEqual(spec.half);
		}
		expect(kits.size).toBeGreaterThanOrEqual(6);
		for (let i = 1; i < 5; i++) if (lens[i] && lens[i - 1]) expect(lens[i]).toBeGreaterThan(lens[i - 1]);
	});
});
