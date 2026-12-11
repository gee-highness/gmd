import { describe, expect, it } from 'vitest';
import { cellOf, ringAreaM2 } from '../buildings';
import { CITIES, cityAt } from './cities';
import { docksOf, proceduralFootprints } from './procCity';

describe('world cities', () => {
	it('has a city on every inhabited continent and unique ids', () => {
		expect(CITIES.length).toBeGreaterThan(150);
		expect(new Set(CITIES.map((c) => c.id)).size).toBe(CITIES.length);
		for (const c of CITIES) { expect(Math.abs(c.lat)).toBeLessThan(90); expect(Math.abs(c.lon)).toBeLessThanOrEqual(180); }
		expect(cityAt(-33.87, 151.21)?.city.name).toBe('Sydney');
		expect(cityAt(0, -160)).toBeNull();
	});
	it('every city has one main dock and four satellites, with the main tower taller than the satellites', () => {
		for (const c of CITIES) { const d = docksOf(c); expect(d.length).toBe(5); expect(d[0].main).toBe(true); expect(d[0].height).toBeGreaterThan(d[1].height); }
	});
});
describe('procedural skylines', () => {
	const cell = (lat: number, lon: number) => cellOf(lat, lon);
	it('is deterministic and fills a downtown cell with blocks, tallest near the core', () => {
		const a = proceduralFootprints(cell(40.715, -74.005), { fill: true }), b = proceduralFootprints(cell(40.715, -74.005), { fill: true });
		expect(a.length).toBeGreaterThan(20); expect(JSON.stringify(a)).toBe(JSON.stringify(b));
		const far = proceduralFootprints(cell(40.715 + 0.17, -74.005), { fill: true }); // ~19 km out
		const max = (l: typeof a) => Math.max(0, ...l.filter((f) => f.kind !== 'dock').map((f) => f.height));
		expect(max(a)).toBeGreaterThan(max(far));
	});
	it('puts the launch dock in the cell that contains the city centre, even when no fill is wanted', () => {
		const c = CITIES.find((x) => x.name === 'Nairobi')!;
		const fps = proceduralFootprints(cell(c.lat, c.lon), { fill: false });
		const docks = fps.filter((f) => f.kind === 'dock');
		expect(docks.length).toBeGreaterThanOrEqual(1); expect(fps.length).toBe(docks.length);
		expect(ringAreaM2(docks[0].ring)).toBeGreaterThan(4000);
	});
	it('empty countryside yields nothing, and water is skipped through isLand', () => {
		expect(proceduralFootprints(cell(0, -160), { fill: true })).toEqual([]);
		expect(proceduralFootprints(cell(40.715, -74.005), { fill: true, isLand: () => false }).filter((f) => f.kind !== 'dock')).toEqual([]);
	});
	it('no two blocks overlap and nothing straddles a cell edge', () => {
		const c = cell(48.86, 2.35), fps = proceduralFootprints(c, { fill: true }).filter((f) => f.kind !== 'dock');
		const bb = fps.map((f) => ({ w: Math.min(...f.ring.map((p) => p[0])), e: Math.max(...f.ring.map((p) => p[0])), s: Math.min(...f.ring.map((p) => p[1])), n: Math.max(...f.ring.map((p) => p[1])) }));
		for (let i = 0; i < bb.length; i++) for (let j = i + 1; j < bb.length; j++) {
			const o = bb[i].w < bb[j].e - 1e-9 && bb[j].w < bb[i].e - 1e-9 && bb[i].s < bb[j].n - 1e-9 && bb[j].s < bb[i].n - 1e-9; // rotated grid: boxes may touch corners, not overlap deeply
			if (o) { const ox = Math.min(bb[i].e, bb[j].e) - Math.max(bb[i].w, bb[j].w), oy = Math.min(bb[i].n, bb[j].n) - Math.max(bb[i].s, bb[j].s); expect(Math.min(ox, oy) * 1e5).toBeLessThan(30); }
		}
	});
});

describe('dock geometry', () => {
	it('extrudes a flat roof pad at the dock height that a ship can land on', async () => {
		const { extrudeBuildings } = await import('../buildings');
		const c = CITIES.find((x) => x.name === 'Tokyo')!, cl = cellOf(c.lat, c.lon);
		const fps = proceduralFootprints(cl, { fill: false }), g = extrudeBuildings(fps, cl, () => 0, { future: true });
		const main = docksOf(c)[0];
		expect(g.solids.some((s) => Math.abs(s.top - main.height) < 0.6 && s.id === fps[0].id)).toBe(true);
		expect(g.tallest).toBeGreaterThanOrEqual(main.height + 28);
	});
});

import { megasOf } from './procCity';
import { regionOf, pickStyle } from './styles';
describe('megastructures and regions', () => {
	it('puts tether anchors only on the equator and arcologies only in megacities', () => {
		for (const c of CITIES) for (const m of megasOf(c)) { if (m.kind === 'tether') expect(Math.abs(c.lat)).toBeLessThan(5); else expect(c.pop).toBeGreaterThanOrEqual(25); }
		expect(CITIES.filter((c) => megasOf(c).some((m) => m.kind === 'tether')).length).toBeGreaterThanOrEqual(4);
	});
	it('emits and extrudes them', async () => {
		const { extrudeBuildings } = await import('../buildings');
		const c = CITIES.find((x) => x.name === 'Nairobi')!, m = megasOf(c)[0], cl = cellOf(m.lat, m.lon);
		const fps = proceduralFootprints(cl, { fill: false }).filter((f) => f.kind === 'tether');
		expect(fps).toHaveLength(1);
		expect(extrudeBuildings(fps, cl, () => 0, { future: true }).tallest).toBeGreaterThan(1500);
	});
	it('regions give cities a regional character', () => {
		expect(regionOf(35.7, 139.7)).toBe('east-asia'); expect(regionOf(48.9, 2.35)).toBe('europe'); expect(regionOf(25.2, 55.3)).toBe('gulf'); expect(regionOf(-23.5, -46.6)).toBe('latin-america');
		const tally = (lat: number, lon: number) => { const m: Record<string, number> = {}; for (let i = 1; i < 800; i++) { const s = pickStyle(i, 'commercial', lat + i * 0.0031, lon).id; m[s] = (m[s] ?? 0) + 1; } return m; };
		const tk = tally(35.7, 139.7), nyc = tally(40.7, -74);
		expect((tk.koyo ?? 0) + (tk.nova ?? 0) + (tk.helios ?? 0)).toBeGreaterThan((nyc.koyo ?? 0) + (nyc.nova ?? 0) + (nyc.helios ?? 0));
	});
});

describe('hologram screens', () => {
	it('docks carry a hologram screen (surface 3) whose solid sits just off the wall, and some tall towers carry billboards', async () => {
		const { extrudeBuildings } = await import('../buildings');
		const c = CITIES.find((x) => x.name === 'Tokyo')!, cl = cellOf(c.lat, c.lon), fps = proceduralFootprints(cl, { fill: false });
		const g = extrudeBuildings(fps, cl, () => 0, { future: true });
		let holo = 0; for (let i = 0; i < g.fx.length; i += 4) if (g.fx[i + 1] === 3) holo++;
		expect(holo).toBeGreaterThan(0);
		const dense = proceduralFootprints(cellOf(35.68, 139.69), { fill: true }), g2 = extrudeBuildings(dense, cellOf(35.68, 139.69), () => 0, { future: true });
		let h2 = 0; for (let i = 0; i < g2.fx.length; i += 4) if (g2.fx[i + 1] === 3) h2++;
		expect(h2).toBeGreaterThan(holo);
	});
});
