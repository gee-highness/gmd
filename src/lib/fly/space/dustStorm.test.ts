import { describe, expect, it } from 'vitest';
import { stormOn, sunThrough, visibility } from './dustStorm';

describe('Mars dust storms', () => {
	it('are mostly absent, sometimes strong, sometimes global', () => { let on = 0, max = 0, glob = false; for (let d = 0; d < 686.98 * 12; d += 3) { const s = stormOn(2461000 + d); if (s.strength > 0) on++; max = Math.max(max, s.strength); if (s.strength > 0.9 && s.global) glob = true; } expect(on).toBeGreaterThan(10); expect(on).toBeLessThan(2745 * 0.2); expect(max).toBeGreaterThan(0.5); expect(glob).toBe(true); });
	it('dim the Sun and cut visibility as they strengthen', () => { expect(sunThrough(0)).toBe(1); expect(sunThrough(1)).toBeCloseTo(0.15, 2); expect(visibility(1)).toBeLessThan(visibility(0.2)); expect(visibility(0)).toBe(60_000); });
});
