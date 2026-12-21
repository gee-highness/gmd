import { describe, expect, it } from 'vitest';
import { floorFor, govStep, type GovState } from './governor';
const base: GovState = { pr: 1, ema: 0.016, lastDown: -1e9, calmSince: 0, slow: 0, stage: 0 };
describe('governor', () => {
	it('steps the resolution down when slow, never below the floor', () => {
		let s = { ...base, ema: 0.2 }; for (let i = 0; i < 7; i++) s = govStep(s, i * 1300, 1.5).next;
		expect(s.pr).toBeCloseTo(floorFor(0), 5);
	});
	it('raises the stage after five slow checks at the floor, and the floor then drops', () => {
		let s: GovState = { ...base, pr: 0.45, ema: 0.2 }, staged = 0; for (let i = 0; i < 6; i++) { const r = govStep(s, i * 1300, 1.5); s = r.next; if (r.staged) staged++; }
		expect(staged).toBe(1); expect(s.stage).toBe(1);
		for (let i = 0; i < 30; i++) s = govStep({ ...s, ema: 0.2 }, 10000 + i * 1300, 1.5).next;
		expect(s.stage).toBe(3); expect(s.pr).toBeCloseTo(floorFor(3), 5);
	});
	it('holds the resolution after a drop and raises it only after a long calm spell', () => {
		let s: GovState = { ...base, pr: 0.6, ema: 0.012, lastDown: 0, calmSince: 0 };
		expect(govStep(s, 10000, 1).next.pr).toBe(0.6);
		expect(govStep(s, 30000, 1).next.pr).toBeGreaterThan(0.6);
	});
});

import { isWeakGpu } from './governor';
describe('weak graphics chips start on a lighter stage', () => {
	it('knows laptop and integrated chips, not desktop ones', () => {
		for (const n of ['ANGLE (NVIDIA, NVIDIA GeForce MX330 (0x00001D16) Direct3D11)', 'ANGLE (Intel, Intel(R) Iris(R) Plus Graphics)', 'Mali-G78', 'Adreno (TM) 640']) expect(isWeakGpu(n)).toBe(true);
		for (const n of ['ANGLE (NVIDIA, NVIDIA GeForce RTX 3070 Direct3D11)', 'ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Direct3D11)', 'AMD Radeon RX 6800']) expect(isWeakGpu(n)).toBe(false);
	});
});
