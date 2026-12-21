// Orbit insertion the way it is really done: coast to the right point of the orbit (the high point to lift the low side, the low point to
// capture or drop the high side), start the burn half its length BEFORE that point so it is centred on it, and ease off at the end.
// (The older circularise burns at once wherever the ship is, which wastes a great deal of fuel.)
import { type V3, cross, dot, norm, scale, sub, unit } from '../worlds/frames';
import { circularise } from './autopilot';
import type { SpaceState } from './spaceflight';
import { muOf } from '../worlds/frames';

export interface Timing { /** eccentricity */ e: number; /** semi-major axis (negative when unbound), m */ a: number; /** seconds to the next high point (null if unbound) */ toApo: number | null; /** seconds to the next low point (null once it is behind an unbound path) */ toPeri: number | null; rApo: number | null; rPeri: number }

/** Where the ship is on its orbit: the eccentricity and the times to the next apsides. */
export function orbitTiming(mu: number, pos: V3, vel: V3): Timing {
	const r = norm(pos), v2 = dot(vel, vel), h = cross(pos, vel), ev = sub(scale(cross(vel, h), 1 / mu), scale(pos, 1 / r)), e = norm(ev), energy = v2 / 2 - mu / r, a = -mu / (2 * energy);
	const vr = dot(pos, vel) / r, rPeri = e < 1e-9 ? r : (norm(h) ** 2 / mu) / (1 + e);
	let nu = e < 1e-9 ? 0 : Math.acos(Math.max(-1, Math.min(1, dot(ev, pos) / (e * r)))); if (vr < 0) nu = -nu;
	if (energy < 0) {
		const n = Math.sqrt(mu / a ** 3), E = 2 * Math.atan2(Math.sqrt(1 - e) * Math.sin(nu / 2), Math.sqrt(1 + e) * Math.cos(nu / 2)), M = E - e * Math.sin(E), T = 2 * Math.PI;
		const wrap = (x: number) => ((x % T) + T) % T;
		return { e, a, toApo: wrap(Math.PI - M) / n, toPeri: wrap(-M) / n, rApo: a * (1 + e), rPeri };
	}
	if (e <= 1) return { e, a, toApo: null, toPeri: null, rApo: null, rPeri };
	const n = Math.sqrt(mu / (-a) ** 3), F = 2 * Math.atanh(Math.sqrt((e - 1) / (e + 1)) * Math.tan(nu / 2)), M = e * Math.sinh(F) - F;
	return { e, a, toApo: null, toPeri: M < 0 ? -M / n : null, rApo: null, rPeri };
}

export interface Insertion { cmd: { dir: V3; throttle: number }; done: boolean; /** remaining Δv, m/s */ dv: number; /** seconds until the burn starts (0 when burning) */ waitS: number; where: 'high point' | 'low point' | 'here' }

/** One step of the insertion autopilot. */
export function insertion(s: SpaceState, accel: number, burning: boolean): Insertion {
	const mu = muOf(s.ref), t = orbitTiming(mu, s.pos, s.vel), now = circularise(s, accel);
	if (now.done) return { ...now, waitS: 0, where: 'here' };
	if (t.e < 0.004) return { ...now, waitS: 0, where: 'here' }; // already nearly round: just trim it
	const bound = t.toApo !== null, toApsis = bound ? t.toApo! : t.toPeri, where = bound ? 'high point' as const : 'low point' as const;
	if (toApsis === null) return { ...now, waitS: 0, where: 'here' };
	const rAt = bound ? t.rApo! : t.rPeri, vAt = Math.sqrt(mu * (2 / rAt - 1 / t.a)), dvPlan = Math.abs(Math.sqrt(mu / rAt) - vAt), burn = dvPlan / Math.max(1e-6, accel);
	if (!burning && toApsis > burn / 2 + 1) { const dir = unit(s.vel); return { cmd: { dir, throttle: 0 }, done: false, dv: dvPlan, waitS: toApsis - burn / 2, where }; }
	return { ...now, waitS: 0, where };
}
