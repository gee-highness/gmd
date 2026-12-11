import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { SolidIndex, makeSolid } from '../earth/collision';
import { enuBasis, geodeticToEcef, rad } from '../earth/geo';
import { kestrelHitbox } from '../ship/kestrelHitbox';
import { NO_INPUT } from './flight';
import { type EarthState, type TerrainQuery, geoOf, spawnOnGround, stepEarth } from './earthflight';

const LAT = 40, LON = 10, kx = 111320 * Math.cos(rad(LAT)), ky = 110574;
const sea: TerrainQuery = { height: () => 0 };
const hitbox = kestrelHitbox();
/** A 40 m × 40 m, 100 m tall tower centred on (LAT, LON). */
const tower = () => { const idx = new SolidIndex(); const r: [number, number][] = [[-20, -20], [20, -20], [20, 20], [-20, 20]].map(([x, y]) => [LON + x / kx, LAT + y / ky]); idx.setOwner('t', [makeSolid(1, r, 0, 100)]); return idx; };
/** A ship heading north at east/north metres from the tower centre and altitude h, moving (ve, vn, vu) m/s. */
const ship = (east: number, north: number, h: number, ve: number, vn: number, vu = 0, gear = false): EarthState => {
	const s = spawnOnGround(LAT, LON, 0, 0);
	const la = rad(LAT + north / ky), lo = rad(LON + east / kx);
	const p = geodeticToEcef(la, lo, h); s.pos.set(p[0], p[1], p[2]);
	const b = enuBasis(la, lo);
	s.vel.set(0, 0, 0).addScaledVector(new THREE.Vector3(...b.east), ve).addScaledVector(new THREE.Vector3(...b.north), vn).addScaledVector(new THREE.Vector3(...b.up), vu);
	s.landed = false; s.gear = gear; s.propellant = 0;
	return s;
};
const run = (s: EarthState, secs: number, opts: object, input = NO_INPUT) => { for (let t = 0; t < secs - 1e-9; t += 1 / 60) stepEarth(s, input, 1 / 60, sea, opts); return s; };
const enuOf = (s: EarthState) => { const g = geoOf(s.pos); return { east: (g.lon - rad(LON)) * kx * (180 / Math.PI), north: (g.lat - rad(LAT)) * ky * (180 / Math.PI), h: g.h }; };

describe('collision follows the geometry', () => {
	it('flying into a wall at speed is a crash into a building, and the ship ends up outside the wall', () => {
		const solids = tower(), s = ship(0, -80, 50, 0, 40);
		run(s, 3, { hitbox, solids });
		expect(s.event?.kind).toBe('crash'); expect(s.event?.cause).toBe('building');
		expect(enuOf(s).north).toBeLessThan(-20 - 0.5); // stopped by the south face, not inside the block
	});
	it('without the hitbox and solids the same flight sails through the tower (the old behaviour, proving the test is meaningful)', () => {
		const s = ship(0, -80, 50, 0, 40);
		run(s, 3, {});
		expect(s.event).toBeNull(); expect(enuOf(s).north).toBeGreaterThan(20);
	});
	it('a wing tip that clips a wall is a hit even though the ship\'s centre is clear of it (span 8.4 m)', () => {
		// Centre 5 m west of the west wall, drifting east at 5 m/s: the east wing tip is ~0.8 m from the wall, well inside a sphere radius.
		const hit = ship(-25, -5, 60, 5, 0), clear = ship(-35, -5, 60, 5, 0);
		const solids = tower();
		run(hit, 1, { hitbox, solids }); run(clear, 1, { hitbox, solids });
		expect(hit.event?.kind).toBe('rough'); expect(hit.event?.cause).toBe('building');
		expect(clear.event).toBeNull();
		// ...and a centre-point-only sim (no hitbox) would have missed it:
		const old = ship(-25, -5, 60, 5, 0); run(old, 1, { solids }); expect(old.event).toBeNull();
	});
	it('the wing is pushed out of the wall rather than through it', () => {
		const s = ship(-25, -5, 60, 5, 0); run(s, 3, { hitbox, solids: tower() });
		expect(enuOf(s).east).toBeLessThan(-20 - 4.2 + 0.2); // the east wing tip (4.2 m out) stays west of the wall at −20 m, to within a few cm of sphere slop
	});
	it('lands on a roof like on the ground: gear on the roof, no crash, standing at roof height', () => {
		const s = ship(0, 0, 130, 0, 0, 0, true); s.propellant = 3000;
		run(s, 60, { hitbox, solids: tower() }, { ...NO_INPUT, collective: -0.35 });
		expect(s.landed).toBe(true); expect(s.event?.kind).toBe('landed'); expect(s.event?.cause).toBe('building');
		expect(enuOf(s).h).toBeGreaterThan(100 + 1.5); expect(enuOf(s).h).toBeLessThan(100 + 2.6);
	});
	it('a ship beside a tower is not lifted onto its roof (the roof only counts when the ship is at or above it)', () => {
		const s = ship(-40, 0, 40, 0, 0); run(s, 0.5, { hitbox, solids: tower() });
		expect(enuOf(s).h).toBeLessThan(45); expect(enuOf(s).east).toBeLessThan(-20);
	});
	it('a hull sphere never ends up below the terrain: a rolled ship\'s wing tip meets the ground before the foot point does', () => {
		const s = ship(200, 200, 3.4, 0, 0); s.q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), rad(75)));
		run(s, 1.5, { hitbox });
		for (const sp of hitbox.body) { const w = new THREE.Vector3(sp.x, sp.y, sp.z).applyQuaternion(s.q).add(s.pos); expect(geoOf(w).h - sp.r).toBeGreaterThan(-0.15); }
	});
	it('does nothing (and costs nothing) in open air: no spheres are tested above 25 m with no building nearby', () => {
		let calls = 0; const solids = { sphere: () => { calls++; return null; }, roofAt: () => null, near: () => false };
		const s = ship(500, 500, 400, 0, 0); run(s, 0.5, { hitbox, solids });
		expect(calls).toBe(0);
	});
});
