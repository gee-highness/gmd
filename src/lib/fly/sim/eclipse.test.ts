import { describe, expect, it } from 'vitest';
import { discOverlap, eclipseFraction } from './eclipse';

describe('eclipses', () => {
	const AU = 1.496e11, R = 6.371e6;
	it('a ship in low orbit on the night side sees the whole Sun hidden', () => { expect(eclipseFraction([-(R + 4e5), 0, 0], R, [-1, 0, 0], AU)).toBe(1); });
	it('on the day side nothing is hidden, and sideways it is not hidden either', () => { expect(eclipseFraction([R + 4e5, 0, 0], R, [-1, 0, 0], AU)).toBe(0); expect(eclipseFraction([0, R + 4e5, 0], R, [-1, 0, 0], AU)).toBe(0); });
	it('is partial at the edge of the shadow', () => {
		const a = Math.asin(R / (R + 4e5)), sunA = Math.asin(6.957e8 / AU), f = eclipseFraction([-(R + 4e5) * Math.cos(a), (R + 4e5) * Math.sin(a), 0], R, [-1, 0, 0], AU);
		void sunA; expect(f).toBeGreaterThan(0.2); expect(f).toBeLessThan(0.8);
	});
	it('a small distant disc crossing a large one hides a fraction of it', () => { expect(discOverlap(0.0045, 0.0047, 0)).toBeCloseTo((0.0045 / 0.0047) ** 2, 5); expect(discOverlap(0.01, 0.0047, 0)).toBe(1); expect(discOverlap(0.001, 0.001, 0.003)).toBe(0); });
});
