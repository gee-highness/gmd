import { describe, expect, it } from 'vitest';
import { soak, stress } from './scenarios';
describe('headless soak and stress', () => {
	it('runs eight simulated hours without a bad number', () => { const r = soak(8); expect(r.bad).toBe(0); expect(r.steps).toBe(57600); expect(r.hull).toBeGreaterThan(0); }, 60_000);
	it('flies 100 ships at once', () => { const r = stress(100, 20); expect(r.bad).toBe(0); expect(r.ships).toBe(100); expect(r.worstMs).toBeLessThan(250); }, 60_000);
});
