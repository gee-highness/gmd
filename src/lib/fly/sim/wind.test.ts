import { describe, expect, it } from 'vitest';
import { gustAt, windAccel, windAtHeight } from './wind';

describe('wind on a ship', () => {
	it('pushes downwind, harder in thicker air and stronger wind', () => {
		const [e, n] = windAccel(1.2, [10, 0], 20_000, 40); expect(e).toBeGreaterThan(0); expect(n).toBe(0);
		expect(windAccel(1.2, [20, 0], 20_000, 40)[0]).toBeCloseTo(4 * e, 5); expect(windAccel(0.1, [10, 0], 20_000, 40)[0]).toBeLessThan(e);
	});
	it('does nothing in vacuum, and gusts add to it', () => { expect(windAccel(0, [30, 30], 20_000, 40)).toEqual([0, 0]); expect(windAccel(1.2, [10, 0], 20_000, 40, 1)[0]).toBeGreaterThan(windAccel(1.2, [10, 0], 20_000, 40, 0)[0]); });
	it('strengthens with height and the gust stays in 0…1', () => { expect(windAtHeight(0)).toBe(1); expect(windAtHeight(5000)).toBe(1.5); for (let t = 0; t < 50; t += 0.5) { expect(gustAt(t)).toBeGreaterThanOrEqual(0); expect(gustAt(t)).toBeLessThanOrEqual(1); } });
	it('is a noticeable but gentle push at storm strength', () => { const [e] = windAccel(1.2, [25, 0], 22_000, 40); expect(e).toBeGreaterThan(0.1); expect(e).toBeLessThan(2); });
});
