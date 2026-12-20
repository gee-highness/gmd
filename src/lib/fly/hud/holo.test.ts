import { describe, expect, it } from 'vitest';
import { ellipse, latLonOf, orbitTimes, rayBall } from './holo';
import { surfacePoint } from '../sim/spaceflight';
import { destinationById, spotId } from '../sim/quantum';

describe('holographic map sums', () => {
	it('reads back the spot it was given, on several worlds', () => {
		for (const body of ['Earth', 'Moon', 'Mars', 'Venus'] as const) {
			const p = latLonOf(body, 2461389.5, surfacePoint(body, 2461389.5, -33.5, 121, 0));
			expect(p.lat, body).toBeCloseTo(-33.5, 6); expect(p.lon, body).toBeCloseTo(121, 6);
		}
	});
	it('finds the near side of a ball and misses past it', () => {
		expect(rayBall([10, 0, 0], [-1, 0, 0], 2)).toEqual([2, 0, 0]);
		expect(rayBall([10, 5, 0], [-1, 0, 0], 2)).toBeNull();
		expect(rayBall([10, 0, 0], [1, 0, 0], 2)).toBeNull();
	});
	it('draws an orbit with the low and high points asked for', () => {
		const r = ellipse([1, 0, 0], [0, 1, 0], 100, 300).map((p) => Math.hypot(...p));
		expect(Math.min(...r)).toBeCloseTo(100, 6); expect(Math.max(...r)).toBeCloseTo(300, 6);
	});
	it('can send you to any spot you point at', () => {
		const id = spotId('Mars', 12.3456, -98.7);
		expect(destinationById(id)).toMatchObject({ id, body: 'Mars', kind: 'surface' });
		expect(destinationById(id)!.lat).toBeCloseTo(12.35, 2);
		expect(destinationById('spot:Jupiter:1:2')).toBeNull();
		expect(destinationById('spot:Moon:99:2')).toBeNull();
	});
});

describe('orbit timing', () => {
	const mu = 3.986004418e14, R = 6_371_000, r = R + 400_000;
	it('knows a low Earth orbit takes about 92 minutes, with a night in it', () => {
		const t = orbitTimes(mu, [r, 0, 0], [0, Math.sqrt(mu / r), 0], R, [1, 0, 0])!;
		expect(t.period / 60).toBeGreaterThan(91); expect(t.period / 60).toBeLessThan(94);
		expect(t.lit).toBe(true);
		expect(t.change! / t.period).toBeGreaterThan(0.25); expect(t.change! / t.period).toBeLessThan(0.45);
	});
	it('says nothing about a path that never comes back', () => {
		expect(orbitTimes(mu, [r, 0, 0], [0, 12_000, 0], R, [1, 0, 0])).toBeNull();
	});
});
