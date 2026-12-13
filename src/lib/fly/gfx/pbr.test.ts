import { describe, expect, it } from 'vitest';
import { fbm, makeSurface, vnoise, type SurfaceKind } from './pbr';

const KINDS: SurfaceKind[] = ['concrete', 'brushedSteel', 'diamondPlate', 'hullPanel', 'hazard', 'asphalt', 'rock', 'regolith', 'soil', 'rubber', 'darkMetal', 'glassFrit', 'plaster', 'water'];

describe('pbr surfaces', () => {
	it('noise is deterministic, in range and tileable', () => {
		expect(vnoise(0.3, 0.7, 8, 8, 1)).toBe(vnoise(0.3, 0.7, 8, 8, 1));
		for (let i = 0; i < 200; i++) { const f = fbm(Math.random(), Math.random(), 6, 4, 3); expect(f).toBeGreaterThanOrEqual(0); expect(f).toBeLessThanOrEqual(1); }
		expect(Math.abs(vnoise(0.0001, 0.4, 8, 8, 2) - vnoise(0.9999, 0.4, 8, 8, 2))).toBeLessThan(0.02); // wraps
	});
	for (const k of KINDS) it(`${k}: valid, varied, unit normals, roughness in range, seamless`, () => {
		const s = makeSurface(k, { size: 64 }); expect(s.albedo.length).toBe(64 * 64 * 4);
		let lo = 255, hi = 0, rmin = 255, rmax = 0, bad = 0;
		for (let i = 0; i < 64 * 64; i++) {
			const g = s.albedo[i * 4 + 1]; lo = Math.min(lo, g); hi = Math.max(hi, g); const r = s.rough[i * 4 + 1]; rmin = Math.min(rmin, r); rmax = Math.max(rmax, r);
			const nx = s.normal[i * 4] / 127.5 - 1, ny = s.normal[i * 4 + 1] / 127.5 - 1, nz = s.normal[i * 4 + 2] / 127.5 - 1; if (Math.abs(Math.hypot(nx, ny, nz) - 1) > 0.03 || nz < 0) bad++;
		}
		expect(bad).toBe(0); if (k !== 'glassFrit') expect(hi - lo).toBeGreaterThan(8); expect(rmin).toBeGreaterThanOrEqual(10); expect(rmax).toBeLessThanOrEqual(255);
		// seamless: the jump across the wrap is no bigger than typical neighbour steps (x edge)
		let edge = 0, inner = 0; for (let y = 0; y < 64; y++) { edge += Math.abs(s.albedo[(y * 64) * 4 + 1] - s.albedo[(y * 64 + 63) * 4 + 1]); inner += Math.abs(s.albedo[(y * 64 + 31) * 4 + 1] - s.albedo[(y * 64 + 32) * 4 + 1]); }
		expect(edge).toBeLessThan(inner * 3 + 200);
	});
	it('caches and tints', () => {
		expect(makeSurface('hullPanel', { size: 32 })).toBe(makeSurface('hullPanel', { size: 32 }));
		const a = makeSurface('hullPanel', { size: 32, tint: 0xff0000 }), b = makeSurface('hullPanel', { size: 32, tint: 0x0000ff });
		expect(a.albedo[0]).toBeGreaterThan(b.albedo[0]);
	});
	it('metals are metal, stone is not', () => { expect(makeSurface('brushedSteel', { size: 16 }).metal).toBe(1); expect(makeSurface('concrete', { size: 16 }).metal).toBe(0); });
});
