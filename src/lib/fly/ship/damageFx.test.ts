import { describe, expect, it } from 'vitest';
import { hurt, sparkDue, sputter } from './damageFx';

describe('damage effects', () => {
	it('a healthy ship burns steadily', () => { for (let t = 0; t < 20; t += 0.1) expect(sputter(t, 0)).toBe(1); expect(hurt(0, 1)).toBe(0); expect(hurt(0, 0.9)).toBe(0); });
	it('a hurt ship surges and drops out but never quite dies', () => {
		const v: number[] = []; for (let t = 0; t < 60; t += 0.05) v.push(sputter(t, 0.9));
		expect(Math.min(...v)).toBeGreaterThanOrEqual(0.15); expect(Math.min(...v)).toBeLessThan(0.5); expect(Math.max(...v)).toBeGreaterThan(0.8);
		expect(v.reduce((a, b) => a + b, 0) / v.length).toBeLessThan(0.9);
	});
	it('hull below 40 % counts as hurt, and sparks only fire when badly hurt', () => {
		expect(hurt(0, 0.2)).toBeCloseTo(0.5); expect(hurt(0.6, 1)).toBe(0.6);
		let n = 0, m = 0; for (let t = 0; t < 60; t += 0.02) { if (sparkDue(t, 0.02, 0.8)) n++; if (sparkDue(t, 0.02, 0.1)) m++; }
		expect(n).toBeGreaterThan(20); expect(m).toBe(0);
	});
});

import { lampLevel } from './damageFx';
describe('cabin lamp', () => {
	it('is steady when healthy and flickers when hurt', () => {
		for (let t = 0; t < 10; t += 0.1) expect(lampLevel(t, 0)).toBe(1);
		const v: number[] = []; for (let t = 0; t < 30; t += 0.03) v.push(lampLevel(t, 0.9)); expect(Math.min(...v)).toBe(0.2); expect(Math.max(...v)).toBeGreaterThan(0.7);
	});
});
