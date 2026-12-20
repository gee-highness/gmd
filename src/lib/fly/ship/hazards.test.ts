import { describe, expect, it } from 'vitest';
import { damageHazards, hazardText, newHazards, stepHazards } from './hazards';
const run = (h: ReturnType<typeof newHazards>, s: number, repair = 0.25, vent = false) => { let lost = 0; for (let t = 0; t < s; t += 0.5) { const r = stepHazards(h, 0.5, repair, vent); h = r.h; lost += r.hullLost; } return { h, lost }; };
describe('fires and leaks', () => {
	it('only heavy hull hits start them', () => {
		expect(damageHazards(newHazards(), 0.01, 0)).toEqual(newHazards());
		expect(damageHazards(newHazards(), 0.2, 0.1).fire).toBeGreaterThan(0); expect(damageHazards(newHazards(), 0.2, 0.5).leak).toBeGreaterThan(0); expect(damageHazards(newHazards(), 0.2, 0.9)).toEqual(newHazards());
	});
	it('burns hull until the crew or a vent puts it out', () => {
		const burning = damageHazards(newHazards(), 0.3, 0);
		const crewed = run(burning, 60); expect(crewed.h.fire).toBe(0); expect(crewed.lost).toBeGreaterThan(0);
		const vented = run(burning, 2, 0, true); expect(vented.h.fire).toBe(0); expect(vented.h.cabinKpa).toBeLessThan(101);
		expect(run(burning, 60, 0).lost).toBeGreaterThan(crewed.lost);
	});
	it('a leak drains the cabin, then repair and refill restore it', () => {
		const holed = damageHazards(newHazards(), 0.3, 0.5);
		const soon = run(holed, 20, 0); expect(soon.h.cabinKpa).toBeLessThan(80); expect(hazardText(soon.h)).toContain('LEAK');
		const fixed = run(soon.h, 200); expect(fixed.h.leak).toBe(0); expect(fixed.h.cabinKpa).toBeCloseTo(101); expect(hazardText(fixed.h)).toBe('');
	});
});
