import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { makeCars } from './lanes';
import { SkyTraffic } from './traffic';

const rndFor = (seed: number) => { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; };

describe('flying-car hitboxes follow the drawn cars', () => {
	const cars = makeCars(60, rndFor(2185)); // the same table SkyTraffic draws (default seed 2185)
	const i = cars.findIndex((c) => c.axis === 0), c = cars[i];
	const lat = c.laneOffset / 110574, kx = 111320 * Math.cos((lat * Math.PI) / 180);
	const at = (dE: number, dY: number) => {
		const tr = new SkyTraffic({ count: 60 }), t = 0;
		const y = c.height + 0.7 * Math.sin(c.bob * 6.2831) + dY;
		tr.update(t, new THREE.Vector3(0, y, 0), 0, lat, (c.phase + dE) / kx, 150, 1);
		const hit = tr.collide(4); tr.dispose(); return hit;
	};
	it('hits a car sitting on the ship and pushes the ship away from it', () => {
		const h = at(1.5, 0);
		expect(h).not.toBeNull(); expect(h!.depth).toBeGreaterThan(5); expect(Math.hypot(h!.nx, h!.ny, h!.nz)).toBeCloseTo(1, 5);
	});
	it('does not hit a car 12 m away, but does at 6 m (ship radius 4 + car radius 3.4)', () => {
		expect(at(12, 0)).toBeNull(); expect(at(6, 0)).not.toBeNull();
	});
	it('a car one lane layer above or below (30+ m) is not hit', () => { expect(at(0, 30)).toBeNull(); });
	it('reports the car velocity so the caller can use the closing speed', () => { const h = at(2, 0)!; expect(Math.abs(h.vx)).toBeGreaterThanOrEqual(20); expect(h.vz).toBe(0); });
});
