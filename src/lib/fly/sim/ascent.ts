// src/lib/fly/sim/ascent.ts
// The ascent drive (docs/fly/28 and 29). The pilot points the nose and holds W; the drive carries the weight, a magnetic
// shield holds the air off, and the ship bends into a real orbit near the top. How long that takes depends on the world
// (its orbit speed and air) and the ship's loaded mass. Works about any body: the caller says which way is up, east and
// north, and how fast the ground itself is moving under the ship.

export type V3 = [number, number, number];

export interface World {
	/** gravitational parameter, m³/s² */ mu: number; /** mean radius, m */ radius: number; /** air density at the ground, kg/m³ */ rho0: number;
}

/** Height of the parking orbit the drive aims for, metres. */
export const orbitAlt = (w: World) => (w.rho0 > 20 ? 200_000 : w.rho0 > 0.5 ? 130_000 : w.rho0 > 0.001 ? 60_000 : 20_000);
/** The quantum drive will not light below this height, metres. */
export const jumpFloor = (w: World) => (w.rho0 > 20 ? 150_000 : w.rho0 > 0.5 ? 100_000 : w.rho0 > 0.001 ? 40_000 : 10_000);

export const circularSpeed = (w: World, alt: number) => Math.sqrt(w.mu / (w.radius + alt));

const EARTH_ORBIT_SPEED = 7800;
/** Seconds from lighting the drive to orbit that this ship should take on this world. */
export function climbSeconds(massKg: number, w: World): number {
	const heavy = Math.min(1, Math.max(0, Math.log10(Math.max(1, massKg) / 8000) / Math.log10(1370 / 8)));
	const earth = 120 + 180 * heavy, world = Math.pow(circularSpeed(w, orbitAlt(w)) / EARTH_ORBIT_SPEED, 0.6) * (w.rho0 > 20 ? 1.5 : 1);
	return Math.min(300, Math.max(40, earth * world));
}
/** What the drive pushes with, m/s²: enough to be in orbit in `climbSeconds`, air and climb included. */
export const driveAccel = (massKg: number, w: World) => (1.4 * circularSpeed(w, orbitAlt(w))) / climbSeconds(massKg, w) + 2;

/** Fastest speed through air of this density that keeps the hull cool (Sutton–Graves, 40 W/cm²). */
export const speedCap = (rho: number) => (rho < 1e-9 ? 1e5 : Math.cbrt(400_000 / (1.7415e-4 * Math.sqrt(rho / 1.5))));

export interface DriveState {
	/** velocity over the ground, m/s, in the caller's axes */ vel: V3;
	/** nose above the horizon and compass bearing, radians */ pitch: number; heading: number;
}
export interface DriveControls { go: boolean; brake: boolean; /** + nose up */ pitch: number; /** + turn right */ yaw: number }
export interface DriveEnv {
	up: V3; east: V3; north: V3;
	/** velocity of the ground itself at the ship (the world's spin), same axes */ spin: V3;
	/** distance from the world's centre, height above its reference radius and above the ground, m */ r: number; alt: number; agl: number;
	rho: number; accel: number; world: World;
}
export type Phase = 'climb' | 'insertion' | 'orbit' | 'cruise' | 'braking';
export interface DriveResult extends DriveState { nose: V3; phase: Phase; /** seconds until in orbit, or 0 */ toOrbit: number; /** what the crew feel, g */ g: number }

const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
const scale = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
/** move `from` toward `to` by at most `step` */
const toward = (from: V3, to: V3, step: number): V3 => { const d = add(to, from, -1), l = len(d); return l <= step ? to : add(from, d, step / l); };

export const noseOf = (pitch: number, heading: number, env: Pick<DriveEnv, 'up' | 'east' | 'north'>): V3 =>
	add(add(scale(env.east, Math.cos(pitch) * Math.sin(heading)), env.north, Math.cos(pitch) * Math.cos(heading)), env.up, Math.sin(pitch));

export function driveStep(s: DriveState, c: DriveControls, env: DriveEnv, dt: number): DriveResult {
	const { world: w, accel } = env, top = orbitAlt(w), floor = jumpFloor(w);
	let pitch = clamp(s.pitch + clamp(c.pitch, -1, 1) * 0.5 * dt, -1.0, 1.55), heading = s.heading + clamp(c.yaw, -1, 1) * 0.4 * dt;
	const vUp = dot(s.vel, env.up), speed = len(s.vel);
	const inertial = add(s.vel, env.spin), iUp = dot(inertial, env.up), iSide = add(inertial, env.up, -iUp);
	const vc = Math.sqrt(w.mu / env.r), short = Math.max(0, vc - len(iSide));
	/* near the top the ship turns level and builds orbit speed by itself, unless the pilot is pushing the nose down */
	const insertion = !c.brake && c.pitch >= 0 && pitch > -0.1 && env.alt > (c.go ? floor * 0.8 : floor * 0.9);
	let target: V3, turn = accel, phase: Phase;
	if (insertion) {
		const bearing = add(scale(env.east, Math.sin(heading)), env.north, Math.cos(heading));
		const err = top - env.alt, rise = Math.sign(err) * Math.min(1500, Math.sqrt(0.7 * accel * Math.abs(err)), Math.abs(err) / 8);
		target = add(add(scale(bearing, vc), env.spin, -1), env.up, rise);
		if (c.pitch === 0) pitch += (0 - pitch) * Math.min(1, dt * 0.6);
		phase = env.alt > top - 8000 && Math.abs(iUp) < 40 && short < 50 ? 'orbit' : 'insertion';
	} else if (c.go) {
		target = scale(noseOf(pitch, heading, env), Math.min(speedCap(env.rho), speed + accel));
		turn = accel * 1.6; phase = 'climb';
		/* do not arrive at the top still going up fast */
		const over = dot(target, env.up) - Math.sqrt(0.5 * accel * Math.max(0, top - env.alt)) - 50; if (over > 0) { /* what is not spent going up is spent going forward: the speed never sags */
			const full = len(target); target = add(target, env.up, -over);
			const keep = Math.min(full, Math.max(len(target), speed)); /* hold the speed you have, gain no faster than before */
			const tUp = dot(target, env.up), flat = add(target, env.up, -tUp), fl = len(flat);
			if (fl > 1) target = add(scale(flat, Math.sqrt(Math.max(0, keep * keep - tUp * tUp)) / fl), env.up, tUp);
		}
	} else if (c.brake) {
		target = scale(s.vel, Math.max(0, speed - accel) / Math.max(1, speed)); phase = 'braking';
	} else if (pitch < -0.08) {
		target = scale(noseOf(pitch, heading, env), Math.min(speedCap(env.rho), Math.max(150, speed * 0.98))); phase = 'braking';
	} else {
		target = add(scale(add(s.vel, env.up, -vUp), 1 - 0.02), env.up, 0); phase = 'cruise'; // hands off: hold the height
	}
	let vel = toward(s.vel, target, turn * dt);
	if (insertion) { /* height and speed are steered separately, so one cannot starve the other */
		const tUp = dot(target, env.up), hNow = add(s.vel, env.up, -vUp), hWant = add(target, env.up, -tUp);
		vel = add(toward(hNow, hWant, accel * dt), env.up, vUp + clamp(tUp - vUp, -accel * dt, accel * dt));
	}
	/* never faster than the hull can take in this air */
	const cap = speedCap(env.rho); if (len(vel) > cap) vel = toward(vel, scale(vel, cap / len(vel)), accel * 3 * dt);
	/* never into the ground */
	const sink = -dot(vel, env.up);
	if (sink > 0 && env.agl < 200 + sink * 8) { vel = add(vel, env.up, Math.min(sink + 20, accel * 3 * dt)); pitch = Math.max(pitch, 0.1); }
	const a = len(add(vel, s.vel, -1)) / Math.max(dt, 1e-6);
	return { vel, pitch, heading, nose: noseOf(pitch, heading, env), phase, g: 1 + a / 70, toOrbit: phase === 'orbit' ? 0 : Math.max(Math.max(0, top - 8000 - env.alt) / Math.max(150, vUp), short / accel) };
}

/** Should the drive be lit? Lit by holding go with the nose well up (or already fast or high); put out when slow and low. */
export function driveEngaged(on: boolean, c: DriveControls, d: { pitch: number; speed: number; alt: number; agl: number; rho: number; landed: boolean; landing: boolean }, w: World): boolean {
	if (d.landed) return false;
	if (!on) return (c.go && d.pitch > 0.42 && d.agl > 150) || d.speed > Math.min(700, 0.9 * speedCap(d.rho)) || d.alt > jumpFloor(w) * 0.6;
	return !(d.speed < 220 && d.agl < 8000 && d.alt < jumpFloor(w) * 0.5 && (!c.go || d.landing || d.pitch < 0.2));
}

/** Where a ship left in orbit is `seconds` later: the same circle, with the world turned underneath. Earth-fixed axes, spin about z. */
export function coastOrbit(pos: V3, vel: V3, seconds: number, omega: number): { pos: V3; vel: V3 } {
	const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
	const spin: V3 = [0, 0, omega], vi = add(vel, cross(spin, pos)), h = cross(pos, vi), hl = len(h);
	if (hl < 1) return { pos, vel };
	const k = scale(h, 1 / hl), th = (hl / dot(pos, pos)) * seconds;
	const turn = (v: V3, axis: V3, a: number): V3 => add(add(scale(v, Math.cos(a)), cross(axis, v), Math.sin(a)), axis, dot(axis, v) * (1 - Math.cos(a)));
	const p = turn(turn(pos, k, th), [0, 0, 1], -omega * seconds), v = turn(turn(vi, k, th), [0, 0, 1], -omega * seconds);
	return { pos: p, vel: add(v, cross(spin, p), -1) };
}

export const EARTH_WORLD: World = { mu: 3.986004418e14, radius: 6_371_000, rho0: 1.225 };
