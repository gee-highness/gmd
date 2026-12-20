import { describe, expect, it } from 'vitest';
import { climbRate, easyEarth, easyLanding, sinkLimit, type EasyContext, type V3 } from './easy';
import { NO_INPUT } from './flight';
import { geoOf, spawnOnGround, stepEarth, type EarthState } from './earthflight';

const flat = { height: () => 0 };
const context = (s: EarthState, landing: boolean): EasyContext => {
	const g = geoOf(s.pos), up = g.up, v = s.vel;
	const vUp = v.x * up[0] + v.y * up[1] + v.z * up[2];
	const along = (a: { x: number; y: number; z: number }) => v.x * a.x + v.y * a.y + v.z * a.z;
	const fwd = s.pos.clone().set(1, 0, 0).applyQuaternion(s.q), right = s.pos.clone().set(0, 0, 1).applyQuaternion(s.q);
	return { agl: g.h - 2.03, vUp, vFwd: along(fwd), vRight: along(right), landed: s.landed, flightMode: s.flightMode, landing };
};
/** Fly `seconds` with the given keys held, through the same path the game uses. */
function fly(s: EarthState, keys: Partial<typeof NO_INPUT>, seconds: number, landing = false) {
	for (let t = 0; t < seconds; t += 1 / 30) {
		const c = easyEarth({ ...NO_INPUT, ...keys }, context(s, landing));
		s.flightMode = c.flightMode; landing = c.landing;
		stepEarth(s, c.input, 1 / 30, flat, { hoverAssist: true, levelAssist: true, climbRate: c.climbRate });
	}
	return { landing };
}

describe('simple controls on Earth', () => {
	const start = () => spawnOnGround(-1.3, 36.8, 90, 0);
	it('lifts off with Space and stops by itself when you let go of W', () => {
		const s = start();
		fly(s, { collective: 1 }, 6);
		expect(geoOf(s.pos).h).toBeGreaterThan(20);
		fly(s, { forward: 1 }, 3);
		expect(s.vel.length()).toBeGreaterThan(8);
		fly(s, {}, 20);
		expect(s.vel.length()).toBeLessThan(1);
	});
	it('holding Shift from height sets the ship down gently', () => {
		const s = start();
		fly(s, { collective: 1 }, 12);
		fly(s, {}, 4);
		fly(s, { collective: -1 }, 60);
		expect(s.landed).toBe(true);
		expect(s.event?.kind).toBe('landed');
	});
	it('L lands from a moving hover without any other key', () => {
		const s = start();
		fly(s, { collective: 1 }, 10);
		fly(s, { forward: 1 }, 4);
		Object.assign(s, { event: null });
		fly(s, {}, 90, true);
		expect(s.landed).toBe(true);
		expect(s.event?.kind).toBe('landed');
	});
	it('pressing a key takes back control from the auto-landing', () => {
		const c = easyEarth({ ...NO_INPUT, yaw: 1 }, { agl: 100, vUp: -3, vFwd: 0, vRight: 0, landed: false, flightMode: false, landing: true });
		expect(c.landing).toBe(false);
	});
	it('takes to its wings when fast and high, and pulls up before the ground', () => {
		const base = { agl: 300, vUp: 0, vFwd: 45, vRight: 0, landed: false, flightMode: false, landing: false };
		expect(easyEarth({ ...NO_INPUT, forward: 1 }, base).flightMode).toBe(true);
		expect(easyEarth(NO_INPUT, { ...base, flightMode: true, agl: 60, vUp: -30 }).input.pitch).toBe(1);
		expect(easyEarth({ ...NO_INPUT, forward: -1 }, { ...base, flightMode: true, vFwd: 60 }).flightMode).toBe(false);
	});
	it('limits shrink near the ground', () => {
		expect(sinkLimit(0)).toBeCloseTo(1.2);
		expect(sinkLimit(10)).toBeLessThanOrEqual(4.01);
		expect(climbRate(0)).toBe(8);
		expect(climbRate(5000)).toBe(60);
	});
});

describe('landing from space', () => {
	it('brakes from orbital speed and touches down softly on the Moon', () => {
		const mu = 4.9048e12, R = 1737400, accel = 30;
		let pos: V3 = [R + 20000, 0, 0], vel: V3 = [0, 1650, 0], t = 0;
		for (; t < 900; t += 0.1) {
			const r = Math.hypot(...pos), agl = r - R;
			if (agl <= 0.5) break;
			const c = easyLanding({ pos, vel, ground: [0, 0, 0], agl, mu, accel });
			const g = mu / r ** 3;
			vel = vel.map((v, i) => v + (c.dir[i]! * c.throttle * accel - pos[i]! * g) * 0.1) as V3;
			pos = pos.map((p, i) => p + vel[i]! * 0.1) as V3;
		}
		expect(Math.hypot(...pos) - R).toBeLessThanOrEqual(0.5);
		expect(Math.hypot(...vel)).toBeLessThan(5);
		expect(t).toBeLessThan(600);
	});
});

describe('flying fast', () => {
	it.each([[120, 0.6, 500], [250, 1, 1000], [500, 1, 3000]])('settles level at %i m/s instead of bobbing up and down', (v, throttle, alt) => {
		const s = spawnOnGround(0, 0, 90, 0), g0 = geoOf(s.pos);
		s.pos.multiplyScalar((s.pos.length() + alt) / s.pos.length()); s.landed = false; s.flightMode = true; s.throttle = throttle;
		s.vel.set(...g0.east).multiplyScalar(v);
		let worst = 0;
		for (let t = 0; t < 60; t += 1 / 30) {
			stepEarth(s, NO_INPUT, 1 / 30, flat, {});
			const up = geoOf(s.pos).up, vUp = s.vel.x * up[0] + s.vel.y * up[1] + s.vel.z * up[2];
			if (t > 30) worst = Math.max(worst, Math.abs(vUp));
		}
		expect(worst).toBeLessThan(1.5); /* the bobbing was ±10 m/s; a gentle drift back to the held height is fine */
	});
});
