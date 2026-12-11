import { describe, expect, it } from 'vitest';
import { SolidIndex, makeSolid, pointInRing } from './collision';
import { rad } from './geo';

// A 40 m × 40 m block (CCW) at 40°N, 10°E, base 100 m, roof 200 m.
const LAT = 40, LON = 10, kx = 111320 * Math.cos(rad(LAT)), ky = 110574;
const sq = (cx: number, cy: number, half: number): [number, number][] => [[LON + (cx - half) / kx, LAT + (cy - half) / ky], [LON + (cx + half) / kx, LAT + (cy - half) / ky], [LON + (cx + half) / kx, LAT + (cy + half) / ky], [LON + (cx - half) / kx, LAT + (cy + half) / ky]];
const at = (x: number, y: number): [number, number] => [rad(LAT + y / ky), rad(LON + x / kx)];
const make = () => { const idx = new SolidIndex(); idx.setOwner('a', [makeSolid(1, sq(0, 0, 20), 100, 200)]); return idx; };

describe('SolidIndex', () => {
	it('point in ring: inside, outside and a concave L-shape notch', () => {
		const L: [number, number][] = [[0, 0], [30, 0], [30, 10], [10, 10], [10, 30], [0, 30]].map(([x, y]) => [LON + x / kx, LAT + y / ky]);
		const arr = Float64Array.from(L.flat());
		expect(pointInRing(arr, LON + 5 / kx, LAT + 5 / ky, kx)).toBe(true);
		expect(pointInRing(arr, LON + 20 / kx, LAT + 5 / ky, kx)).toBe(true);
		expect(pointInRing(arr, LON + 20 / kx, LAT + 20 / ky, kx)).toBe(false); // the notch of the L
		expect(pointInRing(arr, LON - 5 / kx, LAT + 5 / ky, kx)).toBe(false);
	});
	it('a sphere in clear air beside the block does not hit', () => {
		expect(make().sphere(...at(30, 0), 150, 5)).toBeNull();
		expect(make().sphere(...at(0, 0), 260, 5)).toBeNull(); // well above the roof
		expect(make().sphere(...at(0, 0), 80, 5)).toBeNull(); // below the base
	});
	it('a sphere touching a wall is pushed straight out of it', () => {
		const hit = make().sphere(...at(23, 0), 150, 5)!; // centre 3 m from the east wall, r 5 → 2 m deep
		expect(hit.roof).toBe(false); expect(hit.depth).toBeCloseTo(2, 1); expect(hit.e).toBeGreaterThan(0.99); expect(Math.abs(hit.n)).toBeLessThan(0.05); expect(hit.u).toBe(0);
	});
	it('works on all four walls (the outward normals are right)', () => {
		const idx = make();
		expect(idx.sphere(...at(0, 23), 150, 5)!.n).toBeGreaterThan(0.99);
		expect(idx.sphere(...at(-23, 0), 150, 5)!.e).toBeLessThan(-0.99);
		expect(idx.sphere(...at(0, -23), 150, 5)!.n).toBeLessThan(-0.99);
	});
	it('a sphere resting on the roof is pushed up by the overlap', () => {
		const hit = make().sphere(...at(0, 0), 203, 5)!; // 3 m above the roof, r 5
		expect(hit.roof).toBe(true); expect(hit.u).toBe(1); expect(hit.depth).toBeCloseTo(2, 3);
	});
	it('a sphere that clips only the roof corner is a hit; the same sphere just outside the corner is not', () => {
		expect(make().sphere(...at(23, 23), 203, 5)).not.toBeNull();
		expect(make().sphere(...at(30, 30), 203, 5)).toBeNull();
	});
	it('a sphere deep inside the block is ejected through the nearest face', () => {
		const hit = make().sphere(...at(15, 0), 150, 5)!; // 5 m from the east wall, centre inside
		expect(hit.e).toBeGreaterThan(0.99); expect(hit.depth).toBeCloseTo(10, 1);
	});
	it('concave footprints: the notch of an L-shaped building is open air', () => {
		const idx = new SolidIndex();
		const L: [number, number][] = [[0, 0], [30, 0], [30, 10], [10, 10], [10, 30], [0, 30]].map(([x, y]) => [LON + x / kx, LAT + y / ky]);
		idx.setOwner('L', [makeSolid(2, L, 0, 50)]);
		expect(idx.sphere(...at(25, 25), 25, 3)).toBeNull();
		expect(idx.sphere(...at(5, 5), 25, 3)).not.toBeNull();
	});
	it('roofAt returns the highest roof at or below hMax, so a ship beside a tower is not lifted onto it', () => {
		const idx = new SolidIndex();
		idx.setOwner('a', [makeSolid(1, sq(0, 0, 20), 100, 200), makeSolid(2, sq(0, 0, 10), 199.8, 230)]);
		const [la, lo] = at(0, 0);
		expect(idx.roofAt(la, lo, 215)).toBe(200); // above the main roof, below the tier top
		expect(idx.roofAt(la, lo, 240)).toBe(230);
		expect(idx.roofAt(la, lo, 150)).toBeNull(); // inside the building walls
		expect(idx.roofAt(...at(30, 0), 500)).toBeNull();
	});
	it('only active owners count (what is drawn is what collides) and removal clears the cells', () => {
		const idx = make(); const [la, lo] = at(23, 0);
		idx.setActiveOwners(new Set(['other'])); expect(idx.sphere(la, lo, 150, 5)).toBeNull();
		idx.setActiveOwners(new Set(['a'])); expect(idx.sphere(la, lo, 150, 5)).not.toBeNull();
		idx.setActiveOwners(null); idx.removeOwner('a'); expect(idx.sphere(la, lo, 150, 5)).toBeNull(); expect(idx.size).toBe(0);
	});
	it('can be switched off (buildings toggle)', () => { const idx = make(); idx.enabled = false; expect(idx.sphere(...at(23, 0), 150, 5)).toBeNull(); });
});
