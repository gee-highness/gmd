import { describe, expect, it } from 'vitest';
import { walkable } from './layout';
import { ROUNDS, gait, robotAt, robotCount, walkerAt } from './life';

describe('life in the Vault', () => {
	it('adds robots as the Vault grows and keeps them inside the bay gallery, overhead', () => {
		expect(robotCount(0)).toBeLessThan(robotCount(3));
		for (let i = 0; i < 8; i++) for (let t = 0; t < 120; t += 1.7) { const p = robotAt(i, t); expect(Math.abs(p.x)).toBeLessThan(6); expect(p.z).toBeGreaterThan(-4); expect(p.z).toBeLessThan(10); expect(p.y).toBeGreaterThan(2.5); }
	});
	it('walks people along clear paths, resting at each end', () => {
		ROUNDS.forEach((_, i) => { let rested = false; for (let t = 0; t < 60; t += 0.25) { const p = walkerAt(i, t); expect(walkable(p.x, p.z, 0.25)).toBe(true); rested ||= !p.moving; } expect(rested).toBe(true); });
	});
	it('swings opposite legs and stands still when resting', () => {
		const g = gait(Math.PI / 2, true); expect(g.thighL).toBeCloseTo(-g.thighR); expect(g.armL * g.thighL).toBeLessThan(0);
		expect(Object.values(gait(1, false)).every((v) => v === 0)).toBe(true);
	});
});
