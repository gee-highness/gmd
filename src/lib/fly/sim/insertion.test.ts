import { describe, expect, it } from 'vitest';
import { insertion, orbitTiming } from './insertion';
import type { SpaceState } from './spaceflight';

const mu = 3.986004418e14, R = 6.371e6;
describe('orbit timing', () => {
	it('finds the high point of a classic ascent orbit half a period away from the low point', () => {
		const rp = R + 150_000, ra = R + 400_000, a = (rp + ra) / 2, vp = Math.sqrt(mu * (2 / rp - 1 / a));
		const t = orbitTiming(mu, [rp, 0, 0], [0, vp, 0]);
		expect(t.e).toBeCloseTo((ra - rp) / (ra + rp), 4); expect(t.rApo).toBeCloseTo(ra, -1);
		expect(t.toPeri!).toBeLessThan(5); expect(t.toApo!).toBeCloseTo(Math.PI * Math.sqrt(a ** 3 / mu), -1);
	});
});
describe('insertion', () => {
	const at = (r: number, v: number): SpaceState => ({ ref: 'Earth', pos: [r, 0, 0], vel: [0, v, 0], jd: 2461000, landed: null, ship: { dryKg: 1000, fuelKg: 1000, thrustN: 30000, ispS: 350, cdA: 1 } } as unknown as SpaceState);
	it('waits at the low point of a high-apoapsis orbit rather than burning at once', () => {
		const rp = R + 150_000, ra = R + 400_000, a = (rp + ra) / 2, vp = Math.sqrt(mu * (2 / rp - 1 / a)), r = insertion(at(rp, vp), 10, false);
		expect(r.cmd.throttle).toBe(0); expect(r.waitS).toBeGreaterThan(1000); expect(r.where).toBe('high point');
	});
	it('burns when it is at the high point', () => {
		const rp = R + 150_000, ra = R + 400_000, a = (rp + ra) / 2, va = Math.sqrt(mu * (2 / ra - 1 / a)), r = insertion(at(-ra, 0) && { ...at(ra, va), pos: [ra, 0, 0], vel: [0, va, 0] } as SpaceState, 10, false);
		expect(r.waitS).toBe(0); expect(r.cmd.throttle).toBeGreaterThan(0);
	});
	it('only trims an orbit that is already round', () => {
		const r = insertion(at(R + 300_000, Math.sqrt(mu / (R + 300_000)) * 1.001), 10, false);
		expect(r.where).toBe('here');
	});
});
