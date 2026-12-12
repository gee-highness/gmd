import { describe, expect, it } from 'vitest';
import { bodyById } from './bodies';
import { etaSeconds, latLonSphere, patchHalf, placeFar, terrainPatch, warpLimit, bodyTexture } from './render';
import { norm } from './frames';

describe('render helpers', () => {
	it('keeps near bodies exact and far bodies monotonic with their angular direction', () => {
		expect(placeFar([1e6, 0, 0]).k).toBe(1);
		const a = placeFar([1e10, 2e9, 0]), b = placeFar([1e12, 2e11, 0]); expect(norm(b.pos)).toBeGreaterThan(norm(a.pos)); expect(norm(b.pos)).toBeLessThan(5e8);
		expect(a.pos[1] / a.pos[0]).toBeCloseTo(0.2, 6);
	});
	it('builds a closed lat/lon sphere and a patch whose centre sits at the terrain height', () => {
		const s = latLonSphere(16, 8); expect(s.idx.length).toBe(16 * 8 * 6); expect(Math.hypot(s.pos[0], s.pos[1], s.pos[2])).toBeCloseTo(1, 6);
		const p = terrainPatch('Moon', 10, 20, 5000, 9), mid = (4 * 9 + 4) * 3; expect(Math.abs(p.pos[mid])).toBeLessThan(1e-3); expect(Math.abs(p.pos[mid + 1])).toBeLessThan(1e-3); expect(Math.abs(p.pos[mid + 2])).toBeLessThan(1e-3);
		const corner = p.pos[2]; expect(Math.abs(corner - -p.centreHeight)).toBeLessThan(40); // the rim blends onto the base sphere (height 0), less curvature drop
	});
	it('textures every kind of body', () => { for (const id of ['Moon', 'Earth', 'Jupiter', 'Pluto'] as const) { const t = bodyTexture(id, 32, 16); expect(t.length).toBe(32 * 16 * 4); expect(t[3]).toBe(255); } void bodyById; });
	it('ETA matches the flip-and-burn formula', () => { expect(etaSeconds(5.9e12, 0, 17)).toBeCloseTo(2 * Math.sqrt(5.9e12 / 17), -2); expect(etaSeconds(0, 0, 17)).toBe(0); });
	it('limits warp near the ground and frees it in deep space', () => { expect(warpLimit(100, false)).toBe(1); expect(warpLimit(1e5, false)).toBe(5); expect(warpLimit(null, false)).toBeGreaterThan(1e5); expect(patchHalf(10)).toBe(1500); expect(patchHalf(1e9)).toBe(600_000); });
});
