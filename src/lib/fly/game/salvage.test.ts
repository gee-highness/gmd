import { describe, expect, it } from 'vitest';
import { GRAPPLE_MAX_REL, canGrapple, newSalvage, scrapValue, take } from './salvage';
describe('salvage', () => {
	it('grapple rules: tool, range, speed, size', () => {
		expect(canGrapple(50, 1, 1, 1, 'fragment').ok).toBe(true); expect(canGrapple(50, 1, 1, 0, 'fragment').reason).toMatch(/tool/); expect(canGrapple(500, 1, 1, 2, 'fragment').ok).toBe(false);
		expect(canGrapple(50, 1, GRAPPLE_MAX_REL + 1, 2, 'fragment').reason).toMatch(/fast/); expect(canGrapple(5, 0.01, 0, 2, 'paint-fleck').ok).toBe(false); expect(canGrapple(125, 12, 1, 1, 'rocket-body').ok).toBe(true);
	});
	it('values scale with kind and mass; flecks are worthless', () => { expect(scrapValue('rocket-body', 2000)).toBeGreaterThan(scrapValue('defunct-satellite', 400)); expect(scrapValue('fragment', 4)).toBeGreaterThan(scrapValue('fragment', 0.1)); expect(scrapValue('paint-fleck', 0.0005)).toBe(0); });
	it('a piece can only be taken once', () => { const l = newSalvage(); expect(take(l, 5, 'fragment', 1)).not.toBeNull(); expect(take(l, 5, 'fragment', 1)).toBeNull(); expect(l.total).toBe(1); });
});
