import { describe, expect, it } from 'vitest';
import { climbNeeded, steerRound } from './avoid';

describe('avoiding the ground', () => {
	it('climbs for a tower ahead, not for flat ground or an ordinary descent', () => {
		expect(climbNeeded(100, 0, 100, (t) => (t >= 3 && t <= 5 ? 200 : 0))).toBeGreaterThan(20);
		expect(climbNeeded(100, -20, 100, () => 0)).toBeNull();
		expect(climbNeeded(500, 0, 100, (t) => (t > 2 ? 200 : 0))).toBeNull();
		expect(climbNeeded(10, 0, 0, () => 500)).toBeNull();
	});
});

describe('steering round a ball', () => {
	const unit = (v: number[]) => v.map((x) => x / Math.hypot(...v));
	it('turns away from a world in the way, and leaves a clear course alone', () => {
		const through = steerRound([1, 0, 0], [1000, 10, 0], 200);
		const u = unit(through), c = [1000, 10, 0], along = u[0]! * c[0]! + u[1]! * c[1]! + u[2]! * c[2]!;
		expect(Math.hypot(c[0]! - u[0]! * along, c[1]! - u[1]! * along, c[2]!)).toBeGreaterThanOrEqual(199.9);
		expect(steerRound([0, 1, 0], [1000, 0, 0], 200)).toEqual([0, 1, 0]);
		expect(steerRound([1, 0, 0], [1000, 0, 0], 200, 500)).toEqual([1, 0, 0]);
	});
});
