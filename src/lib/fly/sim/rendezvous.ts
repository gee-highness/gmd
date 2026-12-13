// src/lib/fly/sim/rendezvous.ts
// Rendezvous aids (Kerbal-style): range, closing speed, closest approach, a match-velocity burn and a full approach guidance that brakes onto the target.
// `rp` = target position minus ship position, `rv` = target velocity minus ship velocity (m, m/s, same axes).
import { type V3, dot, norm, scale, unit } from '../worlds/frames';
export interface Approach { range: number; /** > 0 closing */ closing: number; /** seconds to closest approach (0 when already receding) */ tca: number; /** miss distance at closest approach, m */ miss: number; relSpeed: number }
export function approach(rp: V3, rv: V3): Approach {
	const range = norm(rp), v2 = dot(rv, rv), relSpeed = Math.sqrt(v2); if (range < 1e-9) return { range: 0, closing: 0, tca: 0, miss: 0, relSpeed };
	const closing = -dot(rp, rv) / range; if (v2 < 1e-12 || closing <= 0) return { range, closing, tca: 0, miss: range, relSpeed };
	const tca = -dot(rp, rv) / v2, m: V3 = [rp[0] + rv[0] * tca, rp[1] + rv[1] * tca, rp[2] + rv[2] * tca]; return { range, closing, tca, miss: norm(m), relSpeed };
}
export interface Burn { dir: V3; throttle: number; done: boolean }
/** Cancel the relative velocity: thrust toward `rv` (the ship has to speed up to the target's velocity), gentle at the end. */
export function matchVelocity(rv: V3, accel: number): Burn {
	const v = norm(rv); if (v < 0.05 || accel <= 0) return { dir: [1, 0, 0], throttle: 0, done: true };
	return { dir: unit(rv), throttle: Math.min(1, Math.max(0.03, v / (accel * 1.5))), done: false };
}
/** Safe closing speed for a given range: brake at half the available acceleration, creeping in under 40 m. */
export const approachSpeed = (range: number, accel: number) => Math.min(0.02 * range + 0.5, Math.sqrt(Math.max(0, accel * Math.max(0, range - 40))), 250);
/** Full approach: steer the ship's relative velocity to `approachSpeed` straight at the target. */
export function rendezvous(rp: V3, rv: V3, accel: number): Burn {
	const range = norm(rp); if (range < 1e-6 || accel <= 0) return { dir: [1, 0, 0], throttle: 0, done: true };
	const want = scale(unit(rp), approachSpeed(range, accel)), dv: V3 = [want[0] + rv[0], want[1] + rv[1], want[2] + rv[2]], m = norm(dv);
	if (range < 30 && norm(rv) < 0.5) return { dir: unit(rp), throttle: 0, done: true };
	if (m < 0.05) return { dir: unit(rp), throttle: 0, done: false };
	return { dir: unit(dv), throttle: Math.min(1, Math.max(0.03, m / (accel * 1.5))), done: false };
}
