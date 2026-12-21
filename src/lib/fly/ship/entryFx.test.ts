import { describe, expect, it } from 'vitest';
import { blackout, entryIntensity } from './entryFx';

describe('re-entry glow', () => {
	it('is dark in thin or slow air, and builds with the heat flux', () => {
		expect(entryIntensity(1e3)).toBe(0); expect(entryIntensity(3e4)).toBe(0);
		expect(entryIntensity(1e5)).toBeGreaterThan(0.3); expect(entryIntensity(1e5)).toBeLessThan(entryIntensity(3e5)); expect(entryIntensity(1e7)).toBe(1);
	});
	it('blacks out radio only when the plasma is strong', () => { expect(blackout(entryIntensity(5e4))).toBe(false); expect(blackout(entryIntensity(4e5))).toBe(true); });
});
