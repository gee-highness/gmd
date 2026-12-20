import { describe, expect, it } from 'vitest';
import { LOD_LEVELS, lodBias, lodCache, lodFor } from './lod';
describe('five levels of detail', () => {
	it('gets coarser with distance and uses all five levels', () => {
		const seen = new Set<number>(); let last = -1;
		for (const d of [1.2e7, 3e7, 3e8, 1e9, 1e10]) { const lv = lodFor(6.4e6, d); expect(lv).toBeGreaterThanOrEqual(last); last = lv; seen.add(lv); }
		expect(seen.size).toBe(LOD_LEVELS);
	});
	it('holds a level near an edge (no flicker)', () => {
		const edge = 6.4e6 / Math.tan(0.05);
		expect(lodFor(6.4e6, edge * 1.05, 1)).toBe(1); /* just past the edge, previously finer: stays fine */
		expect(lodFor(6.4e6, edge * 1.05, -1)).toBe(2);
	});
	it('bias drops detail sooner and the cache builds each level once', () => {
		expect(lodFor(1e6, 1e7, -1, lodBias(2))).toBeGreaterThan(lodFor(1e6, 1e7));
		let n = 0; const g = lodCache(() => ++n); g(1); g(1); g(2); expect(n).toBe(2);
	});
});
