import { describe, expect, it } from 'vitest';
import { ZONES, distKm, landingViolation, zonesAt } from './zones';
describe('zones', () => {
	it('distance sanity', () => { expect(distKm('Moon', 0, 0, 0, 90)).toBeCloseTo((Math.PI / 2) * 1737.4, 0); expect(distKm('Moon', 10, 10, 10, 10)).toBe(0); });
	it('landing at Tranquility is a violation, outside the buffer is fine', () => { expect(landingViolation('Moon', 0.67, 23.47)?.kind).toBe('heritage'); expect(landingViolation('Moon', 0.67, 24.5)).toBeNull(); expect(zonesAt('Mars', 0, 0)).toEqual([]); });
	it('pads are exempt', () => { expect(landingViolation('Pluto', 25, 175, true)).toBeNull(); expect(landingViolation('Pluto', 25, 175)).not.toBeNull(); });
	it('every zone states its rule and a positive fine', () => { for (const z of ZONES) { expect(z.rule.length).toBeGreaterThan(10); expect(z.fine).toBeGreaterThan(0); } });
});
