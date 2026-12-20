import { describe, expect, it } from 'vitest';
import { SKIN, newSkin, skinWarning, stepSkin } from './reentry';

describe('re-entry heating', () => {
	it('stays safe in gentle flight and cools back down', () => {
		let s = stepSkin(newSkin(), 2e4, 60); expect(skinWarning(s)).toBe(''); const warm = s.temp; s = stepSkin(s, 0, 120); expect(s.temp).toBeLessThan(warm); expect(s.hull).toBe(1);
	});
	it('damages the hull in a steep fast entry, less with a heat shield', () => {
		const bare = stepSkin(newSkin(), 1.5e6, 120), shielded = stepSkin(newSkin(), 1.5e6, 120, 0.7);
		expect(bare.temp).toBeGreaterThan(SKIN.limit); expect(bare.hull).toBeLessThan(1); expect(shielded.hull).toBeGreaterThan(bare.hull); expect(skinWarning(bare)).toBe('burning');
	});
	it('ignores bad numbers', () => { expect(stepSkin(newSkin(), NaN, 1).temp).toBeCloseTo(SKIN.ambient); expect(stepSkin(newSkin(), 1e5, 0)).toEqual(newSkin()); });
});
