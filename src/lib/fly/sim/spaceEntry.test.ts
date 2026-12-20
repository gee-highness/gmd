// Getting into space: from every place you can start, jump to every world's orbit and check you arrive alive, in orbit, and stay there.
import { describe, expect, it } from 'vitest';
import { DESTINATIONS, destinationById, jumpRefusal, startJump, stepJump } from './quantum';
import { fromEarthFixed, stepSpace, surfaceOf, surfacePoint, groundVelocity, type SpaceShip, type SpaceState } from './spaceflight';
import { geodeticToEcef, rad } from '../earth/geo';
import { HUBS } from '../earth/hubs';
import { SITES } from '../worlds/sites';
import { heightAt } from '../worlds/terrain';
import { radiusOf, norm } from '../worlds/frames';

const ship: SpaceShip = { dryKg: 80_000, fuelKg: 90_000, thrustN: 2.4e6, ispS: 4e6, cdA: 40 };
const jd = 2461389;
const idle = { throttle: 0, dir: [0, 0, 1] as [number, number, number] };
type Start = { name: string; make: () => SpaceState };
const starts: Start[] = [
	...HUBS.map((h): Start => ({ name: `Earth ${h.id}`, make: () => fromEarthFixed(geodeticToEcef(rad(h.lat), rad(h.lon), 3), [0, 0, 0], jd, { ...ship }) })),
	...SITES.filter((x) => x.body !== 'Earth').map((x): Start => ({ name: `${x.body} ${x.id}`, make: () => { const s = fromEarthFixed(geodeticToEcef(0, 0, 3), [0, 0, 0], jd, { ...ship }); s.ref = x.body; s.pos = surfacePoint(x.body, jd, x.lat, x.lon, heightAt(x.body, x.lat, x.lon)); s.vel = groundVelocity(x.body, jd, s.pos); s.landed = { lat: x.lat, lon: x.lon }; return s; } })),
];
const orbits = DESTINATIONS.filter((d) => d.kind === 'orbit' || d.kind === 'station');

describe('getting into space', () => {
	it('has places to start from', () => { expect(starts.length).toBeGreaterThan(5); expect(orbits.length).toBeGreaterThan(5); });
	for (const st of starts) {
		it(`${st.name}: waits out the drive, then arrives alive in every orbit`, () => {
			for (const d of orbits) {
				const s = st.make(); if (jumpRefusal(s, d)) continue;
				const j = startJump(s, d); let done = false, t = 0;
				while (!done && t < 90) {
					/* the real game runs the physics too while the drive lines up and spools */
					const ev = j.phase === 'jump' ? [] : stepSpace(s, idle, 1 / 20);
					expect(ev.some((e) => e.type === 'crash'), `${st.name} → ${d.id}: crash while the drive spools`).toBe(false);
					done = stepJump(j, s, 1 / 20); t += 1 / 20;
				}
				expect(done, `${st.name} → ${d.id}`).toBe(true);
				/* then 10 minutes in orbit: no crash, still above the ground */
				let crash = false; for (let k = 0; k < 120 && !crash; k++) crash = stepSpace(s, idle, 5).some((e) => e.type === 'crash');
				expect(crash, `${st.name} → ${d.id}: crash after arrival`).toBe(false);
				if (s.ref !== 'Sun') { const sf = surfaceOf(s); expect(sf ? sf.agl : norm(s.pos) - radiusOf(s.ref), `${st.name} → ${d.id} height`).toBeGreaterThan(1000); }
			}
		}, 300000);
	}
	it('every destination id resolves', () => { for (const d of DESTINATIONS) expect(destinationById(d.id)).not.toBeNull(); });
});

import { airDensity, bodyById } from '../worlds/bodies';
import { newSkin, skinFlux, stepSkin } from './reentry';
import { startJump as begin, stepJump as advance } from './quantum';
describe('the jump through the air (the death at 977 km, 242 km/s)', () => {
	const burn = (jumping: boolean) => {
		const h = HUBS[0]!, s = fromEarthFixed(geodeticToEcef(rad(h.lat), rad(h.lon), 3), [0, 0, 0], jd, { ...ship }), d = destinationById('orbit:Earth')!, j = begin(s, d);
		let skin = newSkin(), lost = 0, peakV = 0, done = false, t = 0;
		while (!done && t < 90) {
			done = advance(j, s, 1 / 20); t += 1 / 20; const v = norm(s.vel); peakV = Math.max(peakV, v);
			const alt = norm(s.pos) - radiusOf('Earth'), next = stepSkin(skin, skinFlux(airDensity(bodyById('Earth'), Math.max(0, alt)), v, jumping), 1 / 20, 0); if (next.hull < skin.hull) lost += skin.hull - next.hull; skin = next;
		}
		return { lost, peakV };
	};
	it('without the guard the old rule burns the hull away on the way up', () => { const r = burn(false); expect(r.peakV).toBeGreaterThan(50_000); expect(r.lost).toBeGreaterThan(0.5); });
	it('with the guard the drive costs no hull', () => { expect(burn(true).lost).toBe(0); });
});
