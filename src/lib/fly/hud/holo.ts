// src/lib/fly/hud/holo.ts
// The sums behind the holographic map: where on a world a point is, a "land exactly here" destination, and what a
// wished-for orbit looks like before anything is burnt.
import { bodyFrame } from '../worlds/frames';
import type { BodyId } from '../worlds/bodies';
import type { V3 } from '../worlds/frames';
import { kepler } from '../sim/spaceflight';

const R2D = 180 / Math.PI;
const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);

/** Latitude and longitude under a point given relative to the world's centre, in ecliptic axes. */
export function latLonOf(body: BodyId, jd: number, rel: V3): { lat: number; lon: number } {
	const M = bodyFrame(body, jd), r = len(rel) || 1, u: V3 = [rel[0] / r, rel[1] / r, rel[2] / r];
	const x = u[0] * M[0]! + u[1] * M[3]! + u[2] * M[6]!, y = u[0] * M[1]! + u[1] * M[4]! + u[2] * M[7]!, z = u[0] * M[2]! + u[1] * M[5]! + u[2] * M[8]!;
	return { lat: Math.asin(Math.max(-1, Math.min(1, z))) * R2D, lon: Math.atan2(y, x) * R2D };
}

/** Where a ray from `from` along unit `dir` first meets a ball at the origin, or null. */
export function rayBall(from: V3, dir: V3, radius: number): V3 | null {
	const b = from[0] * dir[0] + from[1] * dir[1] + from[2] * dir[2], c = from[0] ** 2 + from[1] ** 2 + from[2] ** 2 - radius * radius, d = b * b - c;
	if (d < 0) return null;
	const t = -b - Math.sqrt(d);
	return t < 0 ? null : [from[0] + dir[0] * t, from[1] + dir[1] * t, from[2] + dir[2] * t];
}

/** A closed orbit in the plane of the present one, with these low and high radii. P points at the low point, Q a quarter turn on. */
export function ellipse(P: V3, Q: V3, low: number, high: number, n = 96): V3[] {
	const lo = Math.min(low, high), hi = Math.max(low, high), e = (hi - lo) / (hi + lo), p = (2 * lo * hi) / (lo + hi), out: V3[] = [];
	for (let i = 0; i <= n; i++) {
		const a = (2 * Math.PI * i) / n, r = p / (1 + e * Math.cos(a)), c = r * Math.cos(a), s = r * Math.sin(a);
		out.push([P[0] * c + Q[0] * s, P[1] * c + Q[1] * s, P[2] * c + Q[2] * s]);
	}
	return out;
}

/** How long one trip round takes, and when the sun next rises or sets on the ship (the world's shadow as a plain cylinder). */
export function orbitTimes(mu: number, pos: V3, vel: V3, radius: number, sun: V3): { period: number; lit: boolean; change: number | null } | null {
	const r = len(pos), v2 = len(vel) ** 2, a = 1 / (2 / r - v2 / mu);
	if (!(a > 0)) return null; // leaving: it never comes round again
	const period = 2 * Math.PI * Math.sqrt(a ** 3 / mu), s: V3 = [sun[0] / len(sun), sun[1] / len(sun), sun[2] / len(sun)];
	const litAt = (p: readonly number[]) => { const k = p[0]! * s[0] + p[1]! * s[1] + p[2]! * s[2]; return k >= 0 || Math.hypot(p[0]! - s[0] * k, p[1]! - s[1] * k, p[2]! - s[2] * k) > radius; };
	const lit = litAt(pos), step = period / 180;
	for (let i = 1; i <= 180; i++) if (litAt(kepler(mu, pos, vel, i * step).r) !== lit) return { period, lit, change: i * step };
	return { period, lit, change: null };
}
