// src/lib/fly/sim/assists.ts - pure flight-assist controllers. Each returns a command the flight model can apply; none touch the world.
export type V3 = [number, number, number];
const len = (v: V3) => Math.hypot(v[0], v[1], v[2]), sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], scale = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
/** Limit a thrust command so speed does not exceed `limit` (m/s): thrust along velocity is cut as speed nears the limit. */
export function speedLimiter(vel: V3, thrust: V3, limit: number, margin = 0.1): V3 {
	const s = len(vel); if (limit <= 0) return [0, 0, 0]; if (s < limit * (1 - margin)) return thrust; const d = s > 0 ? scale(vel, 1 / s) : ([0, 0, 0] as V3); const along = thrust[0] * d[0] + thrust[1] * d[1] + thrust[2] * d[2]; if (along <= 0) return thrust;
	const k = s >= limit ? 0 : (limit - s) / (limit * margin); return [thrust[0] - d[0] * along * (1 - k), thrust[1] - d[1] * along * (1 - k), thrust[2] - d[2] * along * (1 - k)];
}
/** Match velocity: acceleration command (m/s^2, capped at `maxAccel`) that closes the relative velocity to `target` smoothly. */
export function matchVelocity(vel: V3, target: V3, maxAccel: number, dt: number): { accel: V3; done: boolean } { const dv = sub(target, vel), m = len(dv); if (m < 0.05) return { accel: [0, 0, 0], done: true }; const want = m / Math.max(dt, 1e-3), a = Math.min(maxAccel, want); return { accel: scale(dv, a / m), done: false }; }
/** Hold heading: angular rate command (rad/s, per axis) from heading error with a damped, rate-limited response. */
export function holdHeading(err: V3, rate: V3, kp: number, kd: number, maxRate: number): V3 { return [0, 1, 2].map((i) => clamp(kp * err[i] - kd * rate[i], -maxRate, maxRate)) as V3; }
/** Auto-level: roll/pitch command to bring the ship's "up" vector (ship frame) toward the local up. Inputs are unit vectors in ship frame. */
export function autoLevel(localUp: V3, maxRate: number, kp = 2): { pitch: number; roll: number } { return { pitch: clamp(-kp * localUp[2], -maxRate, maxRate), roll: clamp(kp * localUp[0], -maxRate, maxRate) }; }
/** Auto-land: vertical speed target (m/s, negative = down) from altitude; gentle near the ground, never exceeds `maxDescent`. Returns the throttle delta sign too. */
export function autoLand(altM: number, vSpeed: number, maxDescent = 60, touchdown = 1.5): { targetV: number; thrustUp: number; cut: boolean } {
	const targetV = altM <= 1 ? 0 : -clamp(Math.sqrt(2 * 0.5 * Math.max(altM - 1, 0)), touchdown, maxDescent); const err = targetV - vSpeed; return { targetV, thrustUp: clamp(err / 5, -1, 1), cut: altM <= 0.5 && Math.abs(vSpeed) < 2 };
}
/** Landing verdict from touchdown speeds (m/s) and tilt (rad). */
export function touchdown(vSpeed: number, hSpeed: number, tilt: number, legs: boolean): 'perfect' | 'ok' | 'hard' | 'crash' { const v = Math.abs(vSpeed); if (!legs && v > 2) return 'crash'; if (v > 12 || hSpeed > 15 || tilt > 0.6) return 'crash'; if (v > 6 || hSpeed > 6 || tilt > 0.3) return 'hard'; return v < 2 && hSpeed < 2 && tilt < 0.1 ? 'perfect' : 'ok'; }
/** Orbit guidance readout: periapsis/apoapsis altitude (m) from position/velocity around a body (mu in m^3/s^2, radius in m). Returns null for escape trajectories. */
export function orbitElements(pos: V3, vel: V3, mu: number, radius: number): { periAlt: number; apoAlt: number; period: number; ecc: number } | null {
	const r = len(pos), v2 = vel[0] ** 2 + vel[1] ** 2 + vel[2] ** 2, energy = v2 / 2 - mu / r; if (energy >= 0 || r === 0) return null; const a = -mu / (2 * energy), h: V3 = [pos[1] * vel[2] - pos[2] * vel[1], pos[2] * vel[0] - pos[0] * vel[2], pos[0] * vel[1] - pos[1] * vel[0]], hh = len(h), ecc = Math.sqrt(Math.max(0, 1 + (2 * energy * hh * hh) / (mu * mu)));
	return { periAlt: a * (1 - ecc) - radius, apoAlt: a * (1 + ecc) - radius, period: 2 * Math.PI * Math.sqrt((a * a * a) / mu), ecc };
}
/** Delta-v for the circularisation burn at apoapsis given the current elliptic orbit (m/s). */
export const circulariseDv = (apoR: number, a: number, mu: number) => Math.sqrt(mu / apoR) - Math.sqrt(mu * (2 / apoR - 1 / a));
