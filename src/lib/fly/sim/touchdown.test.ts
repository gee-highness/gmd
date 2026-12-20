// src/lib/fly/sim/touchdown.test.ts
// Setting a ship down on every world there is ground on.
import { describe, expect, it } from 'vitest';
import { BODIES, type BodyId } from '../worlds/bodies';
import { heightAt } from '../worlds/terrain';
import { patchHeight, terrainPatch } from '../worlds/render';
import { muOf, norm, sub, unit } from '../worlds/frames';
import { deepSpaceShip } from './handoff';
import { easyLanding } from './easy';
import { type SpaceEvent, type SpaceState, groundAround, groundVelocity, stepSpace, surfaceOf, surfacePoint } from './spaceflight';
import { flatSpot, slopeAt, touchdown } from './touchdown';

const WORLDS: BodyId[] = ['Mercury', 'Venus', 'Moon', 'Mars', 'Io', 'Europa', 'Ganymede', 'Callisto', 'Titan', 'Pluto', 'Charon', 'Triton'];

/** Hover `height` m over a spot drifting sideways, then let the landing computer bring it down, as the game does. */
function land(ref: BodyId, lat: number, lon: number, height: number, drift: number) {
	const jd = 2461389.5, ship = deepSpaceShip('kestrel'), t = surfaceOf({ jd, ref, pos: surfacePoint(ref as never, jd, lat, lon, 0), vel: [0, 0, 0], ship, landed: null } as SpaceState)!.terrain;
	const s: SpaceState = { jd, ref: ref as never, pos: surfacePoint(ref as never, jd, lat, lon, t + height), vel: [0, 0, 0], ship, landed: null };
	const up = unit(s.pos), east = unit([-up[1], up[0], 0]), gv = groundVelocity(s.ref, jd, s.pos);
	s.vel = [gv[0] + east[0] * drift, gv[1] + east[1] * drift, gv[2] + east[2] * drift];
	const events: SpaceEvent[] = [];
	for (let i = 0; i < 20_000 && !s.landed && !events.some((e) => e.type === 'crash'); i++) {
		const sf = surfaceOf(s)!, c = easyLanding({ pos: s.pos, vel: s.vel, ground: groundVelocity(s.ref, s.jd, s.pos), agl: sf.agl, mu: muOf(s.ref), accel: (ship.thrustN) / (ship.dryKg + ship.fuelKg) });
		events.push(...stepSpace(s, { dir: c.dir, throttle: c.throttle, up: unit(s.pos) }, 0.1));
	}
	return { s, events };
}

describe('touchdown rules', () => {
	it('grades by how fast, how sideways, how tilted and how steep', () => {
		expect(touchdown({ down: 1, side: 0.5, tilt: 2, slope: 3 }).grade).toBe('soft');
		expect(touchdown({ down: 3, side: 0.5, tilt: 2, slope: 3 }).grade).toBe('firm');
		const hard = touchdown({ down: 7, side: 0, tilt: 0, slope: 0 });
		expect(hard.grade).toBe('hard'); expect(hard.damage).toBeGreaterThan(0); expect(hard.bounce).toBeGreaterThan(0);
		expect(touchdown({ down: 13, side: 0, tilt: 0, slope: 0 }).grade).toBe('crash');
		expect(touchdown({ down: 1, side: 0, tilt: 60, slope: 0 }).grade).toBe('crash');
		expect(touchdown({ down: 1, side: 0, tilt: 0, slope: 25 }).why).toBe('ground too steep');
	});

	it('finds flat ground beside a slope', () => {
		const g = (e: number) => (e < 60 ? e * 0.4 : 24);
		expect(slopeAt(g)).toBeGreaterThan(20);
		const f = flatSpot(g);
		expect(f.slope).toBeLessThan(7); expect(f.east).toBeGreaterThan(60);
	});

	it('every solid world is covered', () => {
		for (const b of BODIES) if (b.landable && b.id !== 'Earth') expect(WORLDS).toContain(b.id);
	});

	it.each(WORLDS)('%s: no sheer steps in the ground', (ref) => {
		for (const [lat, lon] of [[3, 20], [-13, -63], [30.5, -170.2], [32.8, -15.6]] as const) {
			const step = 2 / (BODIES.find((b) => b.id === ref)!.radiusKm * 1000) * (180 / Math.PI); let last = heightAt(ref, lat, lon), worst = 0;
			for (let i = 1; i < 2000; i++) { const h = heightAt(ref, lat + i * step * 0.6, lon + i * step * 0.8); worst = Math.max(worst, Math.abs(h - last)); last = h; }
			expect(worst).toBeLessThan(2.5);
		}
	});

	it('the ground drawn in a deep basin has no walls round you and no ball over you', () => {
		const t = terrainPatch('Moon', -53, -169, 150_000, 101, 0.0004, 3);
		for (const d of [0, 20, 200, 700, 1500]) for (const [x, y] of [[d, 0], [-d, 0], [0, d], [0, -d]] as const) expect(Math.abs(patchHeight(t.pos, 101, 150_000, x, y, t.warp))).toBeLessThan(40 + d * 0.5);
		expect(t.floor).toBeLessThanOrEqual(t.centreHeight);
	});

	it.each(WORLDS)('%s: the landing computer sets the ship down gently, even drifting', (ref) => {
		const { s, events } = land(ref, 3, 20, 600, 30);
		expect(events.find((e) => e.type === 'crash')).toBeUndefined();
		const down = events.find((e) => e.type === 'landed') as Extract<SpaceEvent, { type: 'landed' }>;
		expect(down).toBeDefined();
		expect(down.down).toBeLessThan(2.5); expect(down.side).toBeLessThan(2.5);
		const sf = surfaceOf(s)!;
		expect(Math.abs(sf.agl)).toBeLessThan(0.5);
		expect(norm(sub(s.vel, groundVelocity(s.ref, s.jd, s.pos)))).toBeLessThan(0.5);
		expect(groundAround(s.ref as never, sf.lat, sf.lon)(0, 0)).toBeCloseTo(sf.terrain, 0);
	}, 60_000);
});
