import { describe, expect, it } from 'vitest';
import { assistGain, minPeriapsis, turnAngle } from './assist';

describe('gravity assist', () => {
	const muJ = 1.2669e17, rJ = 7.1492e7, vJ = 13_070;
	it('bends the path more on a closer, slower pass', () => { expect(turnAngle(muJ, 10_000, 2 * rJ)).toBeGreaterThan(turnAngle(muJ, 10_000, 6 * rJ)); expect(turnAngle(muJ, 5000, 3 * rJ)).toBeGreaterThan(turnAngle(muJ, 15_000, 3 * rJ)); });
	it('can add or remove a good deal of speed at Jupiter', () => { const g = assistGain(muJ, 9000, minPeriapsis(rJ) * 1.5, vJ, Math.PI); expect(g.dv).toBeGreaterThan(1000); });
	it('never gives a negative best gain, and the periapsis stays above the surface', () => { expect(assistGain(muJ, 9000, 5 * rJ, vJ, 1).dv).toBeGreaterThanOrEqual(0); expect(minPeriapsis(rJ)).toBeGreaterThan(rJ); expect(minPeriapsis(6.371e6, 1e5)).toBeCloseTo(6.689550e6, -3); });
});
