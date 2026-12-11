import { describe, expect, it } from 'vitest';
import { DISTRICT_DEG, STYLES, districtOf, hash01, kindGroup, pickStyle, wallColour } from './styles';
import { extrudeBuildings, type Footprint } from '../buildings';

describe('2185 city styles', () => {
	it('has unique ids, valid colours and positive weights', () => {
		expect(new Set(STYLES.map((s) => s.id)).size).toBe(STYLES.length);
		for (const s of STYLES) { for (const c of [...s.wall, ...s.accent]) { expect(c).toBeGreaterThanOrEqual(0); expect(c).toBeLessThanOrEqual(1); } expect(s.weight).toBeGreaterThan(0); }
	});
	it('hash01 is deterministic and in [0, 1)', () => {
		for (const n of [0, 1, -7, 123456789, 2 ** 31 - 1]) { const h = hash01(n); expect(h).toBeGreaterThanOrEqual(0); expect(h).toBeLessThan(1); expect(hash01(n)).toBe(h); }
	});
	it('the same building always gets the same style', () => {
		expect(pickStyle(42, 'office', 40.75, -73.98).id).toBe(pickStyle(42, 'office', 40.75, -73.98).id);
	});
	it('a district leans toward one style (most buildings in it share it) but still has variety', () => {
		const lat = 40.7512, lon = -73.9801, counts = new Map<string, number>();
		for (let i = 1; i <= 400; i++) { const id = pickStyle(i, 'office', lat + (i % 7) * 1e-5, lon + (i % 5) * 1e-5).id; counts.set(id, (counts.get(id) ?? 0) + 1); }
		const top = Math.max(...counts.values());
		expect(top / 400).toBeGreaterThan(0.45); expect(counts.size).toBeGreaterThan(2);
	});
	it('different districts do not all look the same', () => {
		const ids = new Set<string>();
		for (let d = 0; d < 40; d++) for (let i = 1; i <= 10; i++) ids.add(pickStyle(i, 'office', 40 + d * DISTRICT_DEG * 3, -74).id);
		expect(ids.size).toBeGreaterThan(5);
		const perDistrict = new Set<string>(); for (let d = 0; d < 40; d++) { const c = new Map<string, number>(); for (let i = 1; i <= 40; i++) { const id = pickStyle(i, 'office', 40 + d * DISTRICT_DEG * 3, -74).id; c.set(id, (c.get(id) ?? 0) + 1); } perDistrict.add([...c.entries()].sort((a, b) => b[1] - a[1])[0][0]); }
		expect(perDistrict.size).toBeGreaterThan(3); // the dominant style changes from district to district
		expect(districtOf(40, -74)).not.toBe(districtOf(40 + DISTRICT_DEG * 2, -74));
	});
	it('houses mostly get residential-friendly styles', () => {
		let res = 0; for (let i = 1; i <= 300; i++) if (pickStyle(i * 977, 'house', 10 + i * 0.004, 20 + i * 0.003).prefers.includes('residential')) res++;
		expect(res / 300).toBeGreaterThan(0.6);
	});
	it('kind groups map OSM tags, unknown kinds count as commercial', () => {
		expect(kindGroup('house')).toBe('residential'); expect(kindGroup('warehouse')).toBe('industrial'); expect(kindGroup('hospital')).toBe('civic'); expect(kindGroup('mystery')).toBe('commercial');
	});
	it('wall colours stay in range and vary per building', () => {
		const a = wallColour(STYLES[0], 1), b = wallColour(STYLES[0], 2);
		for (const c of [...a, ...b]) { expect(c).toBeGreaterThanOrEqual(0); expect(c).toBeLessThanOrEqual(1); }
		expect(a).not.toEqual(b);
	});
});

describe('extrudeBuildings future mode', () => {
	const sq = (lon: number, lat: number, d = 0.0002): [number, number][] => [[lon, lat], [lon + d, lat], [lon + d, lat + d], [lon, lat + d]];
	const tower: Footprint = { id: 99, ring: sq(8.54, 47.37), height: 120, estimated: false, kind: 'office' };
	const cell = { ix: 854, iy: 4737 };
	it('adds uv and facade data for every vertex and keeps the plain mode unchanged', () => {
		const plain = extrudeBuildings([tower], cell, () => 400);
		const fut = extrudeBuildings([tower], cell, () => 400, { future: true });
		expect(plain.uvs.length).toBe(0); expect(plain.fx.length).toBe(0);
		expect(fut.uvs.length / 2).toBe(fut.positions.length / 3); expect(fut.fx.length / 4).toBe(fut.positions.length / 3);
		expect(fut.triangles).toBeGreaterThanOrEqual(plain.triangles);
	});
	it('wall coordinates run along the wall in metres and up to the building height', () => {
		const g = extrudeBuildings([tower], cell, () => 400, { future: true });
		let maxV = 0, maxU = 0; for (let i = 0; i < g.uvs.length; i += 2) { maxU = Math.max(maxU, g.uvs[i]); maxV = Math.max(maxV, g.uvs[i + 1]); }
		expect(maxV).toBeGreaterThan(120); expect(maxV).toBeLessThan(160); // height + the 2 m skirt (+ any roof kit)
		expect(maxU).toBeGreaterThan(10);
	});
	it('every vertex carries a valid style index, surface code and the building height', () => {
		const g = extrudeBuildings([tower], cell, () => 400, { future: true });
		for (let i = 0; i < g.fx.length; i += 4) { expect(Math.floor(g.fx[i])).toBeGreaterThanOrEqual(0); expect(Math.floor(g.fx[i])).toBeLessThan(STYLES.length); expect([0, 1, 2, 3]).toContain(g.fx[i + 1]); expect(g.fx[i + 3]).toBeGreaterThanOrEqual(120); }
	});
	it('stays within a sane triangle budget for a dense cell (500 towers)', () => {
		const many = Array.from({ length: 500 }, (_, i) => ({ ...tower, id: i + 1, ring: sq(8.5401 + (i % 25) * 0.00035, 47.3701 + Math.floor(i / 25) * 0.00035, 0.00025), height: 20 + (i % 9) * 30 }));
		const g = extrudeBuildings(many, cell, () => 400, { future: true });
		expect(g.triangles).toBeLessThan(500 * 60);
	});
});

describe('hitboxes follow the drawn geometry', () => {
	const sq2 = (lon: number, lat: number, d = 0.0002): [number, number][] => [[lon, lat], [lon + d, lat], [lon + d, lat + d], [lon, lat + d]];
	const L: [number, number][] = [[8.54, 47.37], [8.5406, 47.37], [8.5406, 47.3702], [8.5402, 47.3702], [8.5402, 47.3706], [8.54, 47.3706]];
	const fps: Footprint[] = [
		{ id: 1, ring: sq2(8.5401, 47.3701), height: 150, estimated: false, kind: 'office' }, // tiered/spire/crown kits likely
		{ id: 2, ring: L, height: 60, estimated: false, kind: 'industrial' },               // concave
		{ id: 3, ring: sq2(8.5412, 47.3701, 0.0003), height: 35, estimated: false, kind: 'apartments' },
		...Array.from({ length: 40 }, (_, i) => ({ id: 100 + i, ring: sq2(8.541 + (i % 8) * 0.0004, 47.3712 + Math.floor(i / 8) * 0.0004, 0.00025), height: 30 + i * 9, estimated: false, kind: i % 3 ? 'office' : 'hotel' })),
	];
	const cell = { ix: 854, iy: 4737 };
	for (const future of [false, true]) {
		it(`every drawn vertex lies on a solid's outline and between its base and top (${future ? 'future' : 'plain'} mode)`, async () => {
			const { ecefToGeodetic, deg } = await import('../geo');
			const g = extrudeBuildings(fps, cell, (la) => 400 + (la > 47.371 ? 3 : 0), { future });
			expect(g.solids.length).toBeGreaterThanOrEqual(fps.length);
			const tol = 0.06; let checked = 0;
			for (let i = 0; i < g.positions.length; i += 3) {
				const gd = ecefToGeodetic(g.center[0] + g.positions[i], g.center[1] + g.positions[i + 1], g.center[2] + g.positions[i + 2]);
				const lat = deg(gd.lat), lon = deg(gd.lon), kx = 111320 * Math.cos(gd.lat);
				const ok = g.solids.some((s) => {
					if (gd.h < s.low - tol || gd.h > s.top + tol) return false;
					// distance to the outline (planar metres)
					const r = s.ring, n = r.length / 2; let best = Infinity;
					for (let a = 0, b = n - 1; a < n; b = a++) {
						const ax = (r[2 * b] - lon) * kx, ay = (r[2 * b + 1] - lat) * 110574, bx = (r[2 * a] - lon) * kx, by = (r[2 * a + 1] - lat) * 110574, dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
						const t = l2 > 0 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2)) : 0; best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
					}
					return best <= tol;
				});
				expect(ok, `vertex ${i / 3} (${lat.toFixed(6)}, ${lon.toFixed(6)}, ${gd.h.toFixed(2)}) is not on any solid`).toBe(true);
				checked++;
			}
			expect(checked).toBeGreaterThan(100);
		});
	}
	it('the tallest solid top equals the tallest drawn height', () => {
		const g = extrudeBuildings(fps, cell, () => 400, { future: true });
		expect(Math.max(...g.solids.map((s) => s.top)) - 400).toBeCloseTo(g.tallest, 0);
	});
});
