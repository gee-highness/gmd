import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { camPrefs, createChase, createLag, HOLD_S } from './follow';

const step = 1 / 60, look = { yaw: 0.4, pitch: 0.25 };

describe('chase camera', () => {
	it('swings in behind a turn a moment late, then catches up', () => {
		const chase = createChase(THREE), att = new THREE.Quaternion();
		chase.update(step, att, null, 0, 0, look);
		att.setFromAxisAngle(new THREE.Vector3(0, 1, 0), 1);
		expect(chase.update(step, att, null, 0, 0, look).q.angleTo(att)).toBeGreaterThan(0.8);
		let got = chase.update(step, att, null, 0, 0, look);
		for (let i = 0; i < 120; i++) got = chase.update(step, att, null, 0, 0, look);
		expect(got.q.angleTo(att)).toBeLessThan(0.02);
	});
	it('leaves a mouse look alone, then comes back behind once you are moving', () => {
		const chase = createChase(THREE), att = new THREE.Quaternion();
		let l = { yaw: 2, pitch: 0.6 };
		chase.update(step, att, null, 0, 100, { yaw: 0.4, pitch: 0.25 });
		for (let t = 0; t < HOLD_S - 0.1; t += step) l = chase.update(step, att, null, 0, 100, l);
		expect(l.yaw).toBe(2);
		for (let t = 0; t < 4; t += step) l = chase.update(step, att, null, 0, 100, l);
		expect(Math.abs(l.yaw)).toBeLessThan(0.05);
	});
	it('drops back and widens with speed', () => {
		const chase = createChase(THREE), att = new THREE.Quaternion();
		chase.update(step, att, null, 0, 0, look);
		let got = chase.update(step, att, null, 0, 0, look);
		for (let i = 0; i < 240; i++) got = chase.update(step, att, null, 0, Math.min(400, i * 4), look);
		expect(got.dist).toBeGreaterThan(1.1);
		expect(got.fov).toBeGreaterThan(8);
	});
});

describe('on-foot lag', () => {
	it('trails you as you walk and closes up when you stop', () => {
		const lag = createLag();
		lag(step, 0, 0);
		let l = { x: 0, z: 0 };
		for (let i = 1; i <= 60; i++) l = lag(step, i * 0.08, 0);
		expect(l.x).toBeLessThan(-0.3);
		for (let i = 0; i < 90; i++) l = lag(step, 60 * 0.08, 0);
		expect(Math.abs(l.x)).toBeLessThan(0.01);
	});
});

describe('fixed camera', () => {
	it('is bolted on: no lag, no drift back, no widening', () => {
		camPrefs.fixed = true;
		try {
			const chase = createChase(THREE), att = new THREE.Quaternion();
			chase.update(step, att, null, 0, 300, look);
			att.setFromAxisAngle(new THREE.Vector3(0, 1, 0), 1);
			const got = chase.update(step, att, null, 0, 300, look);
			expect(got.q.angleTo(att)).toBeLessThan(1e-3);
			expect([got.yaw, got.pitch, got.dist, got.fov]).toEqual([look.yaw, look.pitch, 1, 0]);
			const lag = createLag(); lag(step, 0, 0);
			expect(Math.abs(lag(step, 0.5, 0).x)).toBe(0);
		} finally { camPrefs.fixed = false; }
	});
});
