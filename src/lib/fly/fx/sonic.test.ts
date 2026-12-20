import { describe, expect, it } from 'vitest';
import { sonic } from './sonic';
describe('sonic effects', () => {
	it('shows a cone near Mach 1 in air only, and booms once on crossing', () => {
		expect(sonic(1.02, 1.01, 1.2, 0, 340).cone).toBeCloseTo(1); expect(sonic(2, 2, 1.2, 0, 600).cone).toBe(0); expect(sonic(1.02, 1.01, 0, 0, 340).cone).toBe(0);
		expect(sonic(1.01, 0.99, 1.2, 0, 340).boom).toBe(true); expect(sonic(0.99, 1.01, 1.2, 0, 340).boom).toBe(true); expect(sonic(1.3, 1.29, 1.2, 0, 400).boom).toBe(false);
	});
	it('buffets past the stall angle while still moving', () => { expect(sonic(0.3, 0.3, 1.2, 0.5, 100).buffet).toBeGreaterThan(0.5); expect(sonic(0.3, 0.3, 1.2, 0.1, 100).buffet).toBe(0); expect(sonic(0, 0, 1.2, 1, 2).buffet).toBe(0); });
});
