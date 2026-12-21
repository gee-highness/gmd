// How a ship FEELS to be in: the cabin leans on its mounts under acceleration (you are pushed into the seat, then it eases off), the
// airframe buffets in dense fast air (worst near the speed of sound), the engines hum through the hull. Pure maths, no three.js:
// the flight scene adds the result to the camera and the hull.
export type V3 = [number, number, number];

/** What a person aboard feels: the ship's acceleration minus gravity's pull (free fall, in orbit or falling, feels like nothing). Inertial axes. */
export function properAccel(vel: V3, lastVel: V3, dt: number, pos: V3, mu: number): V3 {
	if (!(dt > 1e-4)) return [0, 0, 0];
	const r = Math.hypot(pos[0], pos[1], pos[2]) || 1, g = mu / (r * r);
	const a: V3 = [(vel[0] - lastVel[0]) / dt + (pos[0] / r) * g, (vel[1] - lastVel[1]) / dt + (pos[1] / r) * g, (vel[2] - lastVel[2]) / dt + (pos[2] / r) * g];
	const m = Math.hypot(...a), cap = 14 * 9.80665;
	return m > cap ? [(a[0] * cap) / m, (a[1] * cap) / m, (a[2] * cap) / m] : a;
}

/** Strength 0…1 of airframe buffeting: grows with dynamic pressure, with a spike through the sound barrier. */
export function buffet(rho: number, speed: number, soundSpeed = 340): number {
	if (rho <= 1e-6 || speed < 30) return 0;
	const q = 0.5 * rho * speed * speed, base = Math.min(1, q / 60_000), mach = speed / soundSpeed, transonic = Math.exp(-(((mach - 1) / 0.22) ** 2));
	return Math.min(1, base * 0.55 + transonic * Math.min(1, q / 8_000) * 0.7);
}

/** A cheap smooth random: a low-passed noise in -1…1 (so buffeting is a heave, not static). */
export class Wobble {
	private v = 0; private t = 0;
	step(dt: number, rate: number): number { this.t += dt; this.v += (Math.random() * 2 - 1 - this.v) * Math.min(1, dt * rate); return this.v; }
}

export interface CabinPose { /** metres, ship axes (x right, y up, z forward) */ off: V3; /** radians */ pitch: number; yaw: number; roll: number }

/** The cabin on its mounts: a spring and damper that lags the acceleration, plus buffet and engine hum on top. */
export class CabinMotion {
	private o: V3 = [0, 0, 0]; private v: V3 = [0, 0, 0]; private wx = new Wobble(); private wy = new Wobble(); private wz = new Wobble(); private hum = 0;
	/** `aLocal`: proper acceleration in ship axes, m/s²; `buf`: 0…1 buffeting; `thrust`: 0…1 engine output. */
	step(dt: number, aLocal: V3, buf: number, thrust: number): CabinPose {
		const h = Math.min(dt, 0.05), K = 55, C = 8;
		const tx = Math.max(-0.07, Math.min(0.07, -aLocal[0] * 0.0045)), ty = Math.max(-0.06, Math.min(0.06, -(aLocal[1] - 9.80665 * 0) * 0.0022)), tz = Math.max(-0.1, Math.min(0.1, -aLocal[2] * 0.006));
		const t: V3 = [tx, ty, tz];
		for (let i = 0; i < 3; i++) { this.v[i] = this.v[i]! + (K * (t[i]! - this.o[i]!) - C * this.v[i]!) * h; this.o[i] = this.o[i]! + this.v[i]! * h; }
		this.hum += dt * (60 + 40 * thrust); const hz = Math.sin(this.hum) * 0.0006 * thrust;
		const bx = this.wx.step(dt, 14) * buf * 0.012, by = this.wy.step(dt, 14) * buf * 0.016, bz = this.wz.step(dt, 10) * buf * 0.01;
		return { off: [this.o[0]! + hz + bx * 0.5, this.o[1]! + hz + by * 0.5, this.o[2]!], pitch: this.o[1]! * 0.25 + by * 0.6 + thrust * 0.0004 * Math.sin(this.hum * 1.3), yaw: -this.o[0]! * 0.25 + bx * 0.6, roll: -this.o[0]! * 0.4 + bz };
	}
}
