// src/lib/fly/sim/ascent.test.ts
// Climbing to orbit by hand, on every ship and several worlds.
import { describe, expect, it } from 'vitest';
import { FLEET } from '../game/fleet';
import { deepSpaceShip } from './handoff';
import { airAt } from '../earth/atmosphere';
import { climbSeconds, coastOrbit, driveAccel, driveEngaged, driveStep, jumpFloor, orbitAlt, speedCap, type DriveControls, type DriveEnv, type DriveState, type V3, type World } from './ascent';

const EARTH: World = { mu: 3.986004418e14, radius: 6_371_000, rho0: 1.225 };
const MOON: World = { mu: 4.9048695e12, radius: 1_737_400, rho0: 0 };
const MARS: World = { mu: 4.282837e13, radius: 3_389_500, rho0: 0.02 };

/** A real round world: position and velocity about its centre, "up" turning as the ship travels. */
function fly(world: World, massKg: number, controls: (alt: number, t: number) => DriveControls, secs: number, dt = 1 / 30, startPitch = 0.8) {
	let pos: V3 = [world.radius + 200, 0, 0], s: DriveState = { vel: [40, 60, 0], pitch: startPitch, heading: Math.PI / 2 }, t = 0, reached = -1, peakHeat = 0, low = Infinity, alt = 200;
	while (t < secs) {
		const r0 = Math.hypot(...pos), up: V3 = [pos[0] / r0, pos[1] / r0, pos[2] / r0], el = Math.hypot(up[0], up[1]), east: V3 = [-up[1] / el, up[0] / el, 0];
		const north: V3 = [up[1] * east[2] - up[2] * east[1], up[2] * east[0] - up[0] * east[2], up[0] * east[1] - up[1] * east[0]];
		alt = r0 - world.radius;
		const rho = world === EARTH ? airAt(alt).density : world.rho0 * Math.exp(-alt / 11_000);
		const r = driveStep(s, controls(alt, t), { up, east, north, spin: [0, 0, 0], r: r0, alt, agl: alt, rho, accel: driveAccel(massKg, world), world }, dt);
		s = { vel: r.vel, pitch: r.pitch, heading: r.heading };
		pos = [pos[0] + r.vel[0] * dt, pos[1] + r.vel[1] * dt, pos[2] + r.vel[2] * dt]; t += dt; low = Math.min(low, alt);
		peakHeat = Math.max(peakHeat, 1.7415e-4 * Math.sqrt(rho / 1.5) * Math.hypot(...r.vel) ** 3);
		if (reached < 0 && r.phase === 'orbit') reached = t;
	}
	return { reached, alt, speed: Math.hypot(...s.vel), peakHeat, low };
}
const hold = (): DriveControls => ({ go: true, brake: false, pitch: 0, yaw: 0 });

describe('climb times', () => {
	it('grow with the ship and shrink on small worlds', () => {
		expect(climbSeconds(8000, EARTH)).toBeCloseTo(120, -1);
		expect(climbSeconds(1_370_000, EARTH)).toBeCloseTo(300, -1);
		expect(climbSeconds(140_000, EARTH)).toBeGreaterThan(200);
		expect(climbSeconds(8000, MOON)).toBeLessThan(60);
		expect(climbSeconds(8000, MARS)).toBeLessThan(climbSeconds(8000, EARTH));
	});

	it.each(FLEET.map((f) => f.id))('%s: nose up and hold W reaches Earth orbit near its own time, hull cool', (id) => {
		const sp = deepSpaceShip(id), mass = sp.dryKg + sp.fuelKg, want = climbSeconds(mass, EARTH), r = fly(EARTH, mass, hold, want * 1.6 + 30);
		expect(r.reached).toBeGreaterThan(want * 0.75);
		expect(r.reached).toBeLessThan(want * 1.3);
		expect(r.reached).toBeGreaterThan(100); expect(r.reached).toBeLessThan(330);
		expect(r.alt).toBeGreaterThan(orbitAlt(EARTH) - 10_000);
		expect(r.peakHeat).toBeLessThan(450_000); // damage starts at 600 kW/m²
	});

	it.each([['Moon', MOON], ['Mars', MARS]] as const)('%s: orbit in its own, shorter time', (_n, w) => {
		const want = climbSeconds(8000, w), r = fly(w, 8000, hold, want * 2 + 30);
		expect(r.reached).toBeGreaterThan(0);
		expect(r.reached).toBeLessThan(want * 1.5);
		expect(r.alt).toBeGreaterThan(jumpFloor(w));
	});

	it('gives the same climb at 30 and 144 frames a second', () => {
		const a = fly(EARTH, 8000, hold, 220, 1 / 30).reached, b = fly(EARTH, 8000, hold, 220, 1 / 144).reached;
		expect(Math.abs(a - b)).toBeLessThan(3);
	});

	it('holds its height when let go, and never flies into the ground', () => {
		const go = fly(EARTH, 8000, (_a, t) => ({ go: t < 25, brake: false, pitch: 0, yaw: 0 }), 90);
		const later = fly(EARTH, 8000, (_a, t) => ({ go: t < 25, brake: false, pitch: 0, yaw: 0 }), 150);
		expect(Math.abs(later.alt - go.alt)).toBeLessThan(1500);
		const dive = fly(EARTH, 8000, (_a, t) => ({ go: true, brake: false, pitch: t > 15 ? -1 : 0, yaw: 0 }), 80);
		expect(dive.low).toBeGreaterThan(0);
	});

	it('lights only when asked, and goes out when slow and low', () => {
		const d = { pitch: 0.7, speed: 80, alt: 500, agl: 500, rho: 1.2, landed: false, landing: false };
		expect(driveEngaged(false, hold(), d, EARTH)).toBe(true);
		expect(driveEngaged(false, hold(), { ...d, pitch: 0.1 }, EARTH)).toBe(false);
		expect(driveEngaged(false, hold(), { ...d, landed: true }, EARTH)).toBe(false);
		expect(driveEngaged(true, { go: false, brake: false, pitch: 0, yaw: 0 }, d, EARTH)).toBe(false);
		expect(driveEngaged(true, { go: false, brake: false, pitch: 0, yaw: 0 }, { ...d, alt: 90_000, agl: 90_000 }, EARTH)).toBe(true);
		expect(speedCap(1.225)).toBeLessThan(speedCap(0.01));
	});
});

describe('left in orbit', () => {
	it('keeps going round while you are away', () => {
		const r = EARTH.radius + 130_000, om = 7.292115e-5, v = Math.sqrt(EARTH.mu / r) - om * r, a = coastOrbit([r, 0, 0], [0, v, 0], 600, om);
		expect(Math.hypot(...a.pos)).toBeCloseTo(r, 0);
		expect(Math.hypot(a.pos[0] - r, a.pos[1])).toBeGreaterThan(1_000_000);
		const day = coastOrbit([r, 0, 0], [0, v, 0], 86_400 * 3, om);
		expect(Math.hypot(...day.vel)).toBeCloseTo(v, 0);
	});
});
