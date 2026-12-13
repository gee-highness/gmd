import { describe, expect, it } from 'vitest';
import { Governor, TIERS, tierFromBenchmark, tierById, withinBudget } from './quality';
describe('quality', () => {
	it('tiers grow monotonically', () => { for (let i = 1; i < TIERS.length; i++) { expect(TIERS[i].triangles).toBeGreaterThan(TIERS[i - 1].triangles); expect(TIERS[i].drawCalls).toBeGreaterThan(TIERS[i - 1].drawCalls); } });
	it('governor steps down on slow frames and up on fast ones', () => { const g = new Governor(3); for (let i = 0; i < 70; i++) g.sample(40); expect(g.tier).toBe(2); for (let i = 0; i < 260; i++) g.sample(8); expect(g.tier).toBe(3); });
	it('thermal guard caps the tier', () => { const g = new Governor(4); g.setThermal(true); expect(g.tier).toBe(2); for (let i = 0; i < 500; i++) g.sample(5); expect(g.tier).toBe(2); });
	it('benchmark and budgets', () => { expect(tierFromBenchmark(50)).toBe(0); expect(tierFromBenchmark(6)).toBe(4); expect(withinBudget(tierById(1), 100, 500_000)).toBe(true); expect(withinBudget(tierById(1), 200, 1)).toBe(false); });
});
