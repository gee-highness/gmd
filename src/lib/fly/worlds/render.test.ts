import { describe, expect, it } from 'vitest';
import { bodyById } from './bodies';
import { etaSeconds, latLonSphere, patchHalf, placeFar, terrainPatch, warpLimit, bodyTexture, bodyTextureJob, upscaleInto, patchHeight } from './render';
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
		const rim = terrainPatch('Moon', 10, 20, 5000, 9, 0.0004); expect(rim.pos[2]!).toBeLessThan(rim.floor - rim.centreHeight - 600); // the far rim ducks under the globe, which is drawn below the lowest ground
	});
	it('textures every kind of body', () => { for (const id of ['Moon', 'Earth', 'Jupiter', 'Pluto'] as const) { const t = bodyTexture(id, 32, 16); expect(t.length).toBe(32 * 16 * 4); expect(t[3]).toBe(255); } void bodyById; });
	it('ETA matches the flip-and-burn formula', () => { expect(etaSeconds(5.9e12, 0, 17)).toBeCloseTo(2 * Math.sqrt(5.9e12 / 17), -2); expect(etaSeconds(0, 0, 17)).toBe(0); });
	it('limits warp near the ground and frees it in deep space', () => { expect(warpLimit(100, false)).toBe(1); expect(warpLimit(5e4, false)).toBe(5); expect(warpLimit(2.4e5, false)).toBe(100); expect(warpLimit(2.4e5, true)).toBe(5); expect(warpLimit(null, false)).toBeGreaterThan(1e5); expect(patchHalf(10)).toBe(1500); expect(patchHalf(1e9)).toBe(600_000); });
});

describe('painting a body texture over several frames', () => {
	it('does part of the work per step and ends with the same pixels as painting it at once', () => {
		const job = bodyTextureJob('Moon', 64, 32);
		expect(job.step(0)).toBe(false);
		let steps = 1; while (!job.step(1)) steps++;
		expect(job.done).toBe(true);
		expect(steps).toBeGreaterThan(1);
		expect(Array.from(job.pixels)).toEqual(Array.from(bodyTexture('Moon', 64, 32)));
	});
	it('stretches a preview over a bigger buffer', () => {
		const dst = new Uint8ClampedArray(4 * 4 * 4);
		upscaleInto(new Uint8ClampedArray([10, 20, 30, 255]), 1, 1, dst, 4, 4);
		expect([dst[0], dst[4 * 15], dst[4 * 15 + 2]]).toEqual([10, 10, 30]);
	});
});

describe('walking on the drawn ground', () => {
	it('gives the height of the drawn triangle under your feet', () => {
		const t = terrainPatch('Moon', 10, 20, 1500, 65), step = 3000 / 64;
		expect(patchHeight(t.pos, 65, 1500, 0, 0)).toBeCloseTo(t.pos[(32 * 65 + 32) * 3 + 2], 3);
		const a = t.pos[(32 * 65 + 32) * 3 + 2], b = t.pos[(32 * 65 + 33) * 3 + 2];
		expect(patchHeight(t.pos, 65, 1500, step / 2, 0)).toBeCloseTo((a + b) / 2, 3);
		expect(Number.isFinite(patchHeight(t.pos, 65, 1500, 9999, -9999))).toBe(true);
	});
});
