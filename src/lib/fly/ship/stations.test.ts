import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { STATIONS, buildStation, stationFor, collarZ } from './stations';
describe('stations', () => {
	it('every kind builds with a docking collar', () => { for (const k of new Set(STATIONS.map((s) => s.kind))) { const g = buildStation(THREE, k); expect(g.getObjectByName('collar'), k).toBeTruthy(); expect(g.getObjectByName('collar')!.position.z).toBe(collarZ(k)); } }, 30000);
	it('every body with a base has a station, with unique ids', () => { expect(new Set(STATIONS.map((s) => s.id)).size).toBe(STATIONS.length); for (const b of ['Earth', 'Moon', 'Mars', 'Pluto']) expect(stationFor(b).body).toBe(b); });
	it('every station offers refuel or repair', () => { for (const s of STATIONS) expect(s.services.some((x) => x === 'refuel' || x === 'repair')).toBe(true); });
});
import { stationColliders } from './stations';
describe('station colliders', () => {
	it('every kind has solid parts and leaves the collar mouth free', () => { for (const k of new Set(STATIONS.map((s) => s.kind))) { const parts = stationColliders(k); expect(parts.length, k).toBeGreaterThan(1); for (const p of parts) { const near = Math.abs(p.pos[0]) < 2 && Math.abs(p.pos[1]) < 2 && p.pos[2] > collarZ(k) + 4; expect(near, `${k} blocks the collar`).toBe(false); } } });
});
