import { describe, expect, it } from 'vitest';
import { approach, matchVelocity, rendezvous } from './rendezvous';
describe('rendezvous', () => {
	it('closest approach: head-on has zero miss, offset has the offset', () => {
		const a = approach([1000, 0, 0], [-10, 0, 0]); expect(a.tca).toBeCloseTo(100, 6); expect(a.miss).toBeCloseTo(0, 6); expect(a.closing).toBeCloseTo(10, 6);
		const b = approach([1000, 50, 0], [-10, 0, 0]); expect(b.miss).toBeCloseTo(50, 6); const c = approach([1000, 0, 0], [10, 0, 0]); expect(c.tca).toBe(0); expect(c.closing).toBeLessThan(0);
	});
	it('match velocity thrusts along rv and finishes', () => { const b = matchVelocity([3, 4, 0], 5); expect(b.dir[0]).toBeCloseTo(0.6, 6); expect(b.throttle).toBeGreaterThan(0); expect(matchVelocity([0.01, 0, 0], 5).done).toBe(true); });
	it('a simulated rendezvous ends close and slow', () => {
		let rp: [number, number, number] = [5000, 800, -300], rv: [number, number, number] = [-30, 12, 4]; const a = 2, dt = 0.5; let t = 0, done = false;
		for (; t < 3000 && !done; t += dt) { const b = rendezvous(rp, rv, a); done = b.done; const k = a * b.throttle * dt; rv = [rv[0] - b.dir[0] * k, rv[1] - b.dir[1] * k, rv[2] - b.dir[2] * k]; /* ship speeds up toward dir: relative velocity of target falls */ rp = [rp[0] + rv[0] * dt, rp[1] + rv[1] * dt, rp[2] + rv[2] * dt]; }
		expect(done).toBe(true); expect(Math.hypot(...rp)).toBeLessThan(60); expect(Math.hypot(...rv)).toBeLessThan(1);
	});
});
