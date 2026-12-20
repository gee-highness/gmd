import { describe, expect, it } from 'vitest';
import { bakeAO } from './ao';

/** A square of side `s` at height y facing up (dir 1) or down (dir -1). */
const plate = (s: number, y: number, dir: 1 | -1) => {
	const h = s / 2, pos = new Float32Array([-h, y, -h, h, y, -h, h, y, h, -h, y, -h, h, y, h, -h, y, h]);
	return { pos, nor: new Float32Array(Array.from({ length: 6 }, () => [0, dir, 0]).flat()) };
};

describe('baked occlusion', () => {
	it('darkens a face with something close above it and leaves open faces light', () => {
		// vertices sit only at the corners, so the lid reaches past them
		const floor = plate(10, 0, 1), lid = plate(16, 0.5, -1), top = plate(16, 0.5, 1);
		const [f, , t] = bakeAO([floor, lid, top]);
		const mean = (a: Float32Array) => a.reduce((x, v) => x + v, 0) / a.length;
		expect(mean(f!)).toBeLessThan(0.8);
		expect(mean(t!)).toBeCloseTo(1, 1);
		for (const v of f!) expect(v).toBeGreaterThanOrEqual(0.38);
	});
	it('copes with nothing at all', () => {
		expect(bakeAO([])).toEqual([]);
	});
});
