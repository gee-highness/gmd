import { describe, expect, it } from 'vitest';
import { LANES_PER_AXIS, LANE_M, PERIOD_M, RANGE_M, carOffset, makeCars, wrapRange } from './lanes';

describe('sky lanes', () => {
	it('the period holds a whole number of lanes', () => { expect(LANES_PER_AXIS).toBe(18); expect(PERIOD_M % LANE_M).toBe(0); });
	it('wrapRange maps into [−R, R)', () => {
		for (const x of [-1e7, -RANGE_M - 1, -RANGE_M, 0, RANGE_M - 0.001, RANGE_M, 3 * RANGE_M + 5, 2e7 + 0.5]) { const w = wrapRange(x); expect(w).toBeGreaterThanOrEqual(-RANGE_M); expect(w).toBeLessThan(RANGE_M); }
		expect(wrapRange(RANGE_M)).toBe(-RANGE_M);
		expect(wrapRange(10 + PERIOD_M)).toBeCloseTo(10, 6);
	});
	it('a car moves along its lane at its speed and keeps its cross coordinate while the ship is still', () => {
		const a = carOffset(0, 480, 100, 30, 0, 0, 0), b = carOffset(0, 480, 100, 30, 2, 0, 0);
		expect(b.east - a.east).toBeCloseTo(60, 6); expect(b.north).toBe(a.north);
		const c = carOffset(1, 480, 100, -30, 0, 0, 0), d = carOffset(1, 480, 100, -30, 2, 0, 0);
		expect(d.north - c.north).toBeCloseTo(-60, 6); expect(d.east).toBe(c.east);
	});
	it('cars stay fixed in the world: moving the ship east by x moves the car west by x', () => {
		const a = carOffset(0, 480, 100, 0, 0, 0, 0), b = carOffset(0, 480, 100, 0, 0, 25, 0);
		expect(a.east - b.east).toBeCloseTo(25, 6);
	});
	it('is invariant to shifting the ship by whole periods (so the CPU can reduce the coordinates)', () => {
		const a = carOffset(1, 640, 700, 25, 13, 123.4, 56.7), b = carOffset(1, 640, 700, 25, 13, 123.4 + 5 * PERIOD_M, 56.7 - 3 * PERIOD_M);
		expect(b.east).toBeCloseTo(a.east, 6); expect(b.north).toBeCloseTo(a.north, 6);
	});
	it('fades to nothing at the edge of the window and is solid inside 80 %', () => {
		expect(carOffset(0, 0, -RANGE_M + 0.001, 0, 0, 0, 0).fade).toBeLessThan(0.01);
		expect(carOffset(0, 0, 100, 0, 0, 0, 0).fade).toBe(1);
	});
	it('builds a deterministic table with alternating lane directions and separated height layers per axis', () => {
		let s = 1; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
		const cars = makeCars(300, rnd);
		expect(cars).toHaveLength(300);
		for (const c of cars) { expect(c.laneOffset % LANE_M).toBe(0); expect(Math.sign(c.speed)).toBe((c.laneOffset / LANE_M) % 2 === 0 ? 1 : -1); expect(Math.abs(c.speed)).toBeGreaterThanOrEqual(20); }
		const ew = cars.filter((c) => c.axis === 0).map((c) => c.height), ns = cars.filter((c) => c.axis === 1).map((c) => c.height);
		expect(Math.max(...ew)).toBeLessThan(240); expect(Math.min(...ns)).toBeGreaterThan(176);
	});
});
