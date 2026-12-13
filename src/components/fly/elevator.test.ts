import { describe, expect, it } from 'vitest';
import { LIFT_SCALE, PLATFORM_M, SHAFT } from './elevator';

describe('vault elevator size', () => {
	it('platform is 200 m x 200 m and bigger than the biggest ship (160 m)', () => {
		expect(PLATFORM_M).toBe(200); expect(SHAFT.platform * LIFT_SCALE).toBeCloseTo(200, 6); expect(PLATFORM_M).toBeGreaterThan(160 * 1.2);
	});
	it('the shaft opening is wider than the platform so it can pass', () => { expect(SHAFT.half * 2 * LIFT_SCALE).toBeGreaterThan(SHAFT.platform * LIFT_SCALE); });
});
