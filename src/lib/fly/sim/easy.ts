// Simple controls (on by default). The pilot says where to go; the ship looks after the rest:
//   W go · S slow and stop · A D turn · Space up · Shift down · L land for me
// Let go and it stops and holds its height. Coming down, the sink rate shrinks with height so holding Shift sets you down
// gently. It takes to its wings by itself when you keep going fast, and returns to hovering when you slow down.
import type { FlightInput } from './flight';

const clamp = (v: number, lo = -1, hi = 1) => Math.min(hi, Math.max(lo, v));

/** Climb/descent speed the up and down keys ask for: gentle near the ground, quick high up (m/s). */
export const climbRate = (agl: number) => Math.min(60, 8 + Math.max(0, agl) * 0.12);
/** Fastest the ship lets itself sink at this height above what is below it (m/s): never too fast to stop. */
export const sinkLimit = (agl: number) => Math.min(60, Math.max(1.2, Math.sqrt(1.6 * Math.max(0, agl))));

export interface EasyContext {
	/** Height of the feet above the ground or roof below, m. */ agl: number;
	/** Speed up (negative = sinking), along the nose, and to the right, m/s. */ vUp: number; vFwd: number; vRight: number;
	landed: boolean; flightMode: boolean;
	/** The pilot asked to be landed (L). */ landing: boolean;
}
export interface EasyCommand { input: FlightInput; flightMode: boolean; landing: boolean; climbRate: number }

/** What the pilot pressed (in simple-control terms) → what the flight model should do. */
export function easyEarth(pilot: FlightInput, c: EasyContext): EasyCommand {
	const rate = climbRate(c.agl), sink = sinkLimit(c.agl);
	// any push on the controls takes over from the auto-landing
	const pushing = pilot.forward !== 0 || pilot.yaw !== 0 || pilot.strafe !== 0 || pilot.collective > 0 || pilot.pitch !== 0;
	const landing = c.landing && !pushing && !c.landed;
	let flightMode = c.flightMode && !c.landed;
	if (!flightMode && !landing && !c.landed && pilot.forward > 0.5 && c.agl > 60 && c.vFwd > 38) flightMode = true;
	if (flightMode && (((landing || pilot.forward < 0) && c.vFwd < 75) || c.vFwd < 30)) flightMode = false; // slow again: hover

	const input: FlightInput = { ...pilot, roll: 0 };
	if (flightMode) {
		// on the wings: up and down point the nose, W and S move the throttle
		input.pitch = clamp(pilot.pitch + pilot.collective); input.collective = 0;
		if (landing) { input.forward = -1; input.pitch = 0; input.yaw = 0; }
		// do not fly into the ground: pull up when the next few seconds would reach it
		else if (c.agl < 500 && c.agl + Math.min(0, c.vUp) * 6 < 45) input.pitch = 1;
		return { input, flightMode, landing, climbRate: rate };
	}
	// hovering: with nothing pressed the ship stops where it is
	if (!c.landed) {
		if (pilot.forward === 0) input.forward = Math.abs(c.vFwd) < 0.1 ? 0 : clamp(-c.vFwd * 0.3);
		if (pilot.strafe === 0) input.strafe = Math.abs(c.vRight) < 0.1 ? 0 : clamp(-c.vRight * 0.5);
	}
	if (landing) {
		const stillMoving = Math.hypot(c.vFwd, c.vRight) > 6 && c.agl < 120;
		input.collective = stillMoving ? 0 : -clamp(sink / rate, 0, 1);
		input.pitch = 0; input.yaw = 0;
	} else if (pilot.collective < 0) input.collective = -Math.min(-pilot.collective, sink / rate);
	return { input, flightMode, landing, climbRate: rate };
}

// ---- landing from space ------------------------------------------------------------------------------------------

export type V3 = [number, number, number];
export interface Fall {
	/** Position and velocity about the body's centre, m and m/s (any non-rotating axes). */ pos: V3; vel: V3;
	/** Velocity of the ground below, same axes. */ ground: V3;
	/** Height above the ground, m. */ agl: number;
	/** Gravitational parameter of the body, m³/s². */ mu: number;
	/** What the drive can give, m/s². */ accel: number;
	/** A side speed to keep for now, m/s, to edge over to flatter ground. */ toward?: V3;
}
/** Thrust direction and throttle that stop the sideways motion and set the ship down gently. */
export function easyLanding(f: Fall): { dir: V3; throttle: number; done: boolean } {
	const r = Math.hypot(...f.pos), up: V3 = [f.pos[0] / r, f.pos[1] / r, f.pos[2] / r], g = f.mu / (r * r);
	const spare = Math.max(0.5, f.accel - g);
	const rel: V3 = [f.vel[0] - f.ground[0], f.vel[1] - f.ground[1], f.vel[2] - f.ground[2]];
	const vr = rel[0] * up[0] + rel[1] * up[1] + rel[2] * up[2];
	const aim = f.agl > 12 ? (f.toward ?? [0, 0, 0]) : [0, 0, 0];
	const side: V3 = [rel[0] - up[0] * vr - aim[0], rel[1] - up[1] * vr - aim[1], rel[2] - up[2] * vr - aim[2]], vs = Math.hypot(...side);
	// come down along a braking curve; while still sliding fast near the ground, hold off
	/* never put the legs down while still drifting: stop first, a few metres up */
	const down = (vs > 40 && f.agl < 3000) || (vs > 1.5 && f.agl < 8) ? 0 : Math.max(1.2, Math.min(1200, Math.sqrt(2 * 0.3 * spare * Math.max(0, f.agl - 2)), 0.2 * f.agl));
	const tau = f.agl < 200 ? 0.6 : 2;
	// hold the ship up first; whatever the drive has left goes into stopping the slide
	const lift = clamp(g + (-down - vr) / tau, 0, f.accel), brake = vs > 1e-6 ? Math.min(vs / Math.max(tau, 3), Math.sqrt(Math.max(0, f.accel * f.accel - lift * lift))) / vs : 0;
	const a: V3 = [0, 1, 2].map((i) => up[i]! * lift - side[i]! * brake) as V3;
	const need = Math.hypot(...a);
	if (need < 1e-6) return { dir: up, throttle: 0, done: false };
	return { dir: [a[0] / need, a[1] / need, a[2] / need], throttle: Math.min(1, need / Math.max(1e-6, f.accel)), done: f.agl < 0.5 && Math.hypot(...rel) < 2 };
}

// a landing asked for in space carries on when the Earth's own flight takes over
let carried = false;
export const carryLanding = (on: boolean) => { carried = on; };
export const takeLanding = () => { const c = carried; carried = false; return c; };
