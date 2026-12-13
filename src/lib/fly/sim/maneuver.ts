// src/lib/fly/sim/maneuver.ts
// Kerbal-style maneuver planning: place a node on the current orbit, dial prograde / normal / radial Δv, read the predicted orbit (apoapsis, periapsis,
// period), the burn time from the rocket equation and the Δv left in the tanks, then fly the node (aim at the burn vector, start half the burn early).
import { type V3, add, cross, dot, muOf, norm, scale, unit } from '../worlds/frames';
import { G0, type SpaceState, kepler, shipMass } from './spaceflight';

export interface Node { /** seconds from now */ inS: number; prograde: number; normal: number; radial: number }
export interface OrbitInfo { a: number; e: number; apo: number; peri: number; period: number; inc: number; bound: boolean }
export const dvOf = (n: Node) => Math.hypot(n.prograde, n.normal, n.radial);
/** Δv the tanks can still deliver (Tsiolkovsky). */
export const dvLeft = (s: SpaceState) => (s.ship.fuelKg <= 0 ? 0 : s.ship.ispS * G0 * Math.log(shipMass(s.ship) / s.ship.dryKg));
/** Seconds to burn `dv` at full throttle (exact: mass flow = F / (Isp·g0)). */
export function burnTime(s: SpaceState, dv: number): number {
	if (dv <= 0 || s.ship.thrustN <= 0) return 0;
	const m0 = shipMass(s.ship), mdot = s.ship.thrustN / (s.ship.ispS * G0), m1 = m0 / Math.exp(dv / (s.ship.ispS * G0));
	return (m0 - m1) / mdot;
}
/** Conic elements of the current (pos, vel) about the reference body; apo/peri are radii (m) from the body centre. */
export function orbitInfo(mu: number, pos: V3, vel: V3): OrbitInfo {
	const r = norm(pos), v2 = dot(vel, vel), h = cross(pos, vel), hm = norm(h), energy = v2 / 2 - mu / r, bound = energy < 0;
	const a = bound ? -mu / (2 * energy) : Infinity, ev = add(scale(pos, v2 / mu - 1 / r), scale(vel, -dot(pos, vel) / mu)), e = norm(ev);
	const p = (hm * hm) / mu, peri = p / (1 + e), apo = bound ? p / (1 - e) : Infinity;
	return { a, e, apo, peri, period: bound ? 2 * Math.PI * Math.sqrt((a * a * a) / mu) : Infinity, inc: Math.acos(Math.max(-1, Math.min(1, h[2] / Math.max(hm, 1e-9)))), bound };
}
/** Orbit-frame axes at a state: prograde, normal (orbit-normal), radial-out. */
export function frameAxes(pos: V3, vel: V3): { pro: V3; nor: V3; rad: V3 } {
	const pro = unit(vel), nor = unit(cross(pos, vel)), rad = unit(cross(pro, nor)); return { pro, nor, rad };
}
/** Δv vector (ecliptic axes) of a node, given the state at the node. */
export function nodeVector(n: Node, pos: V3, vel: V3): V3 {
	const f = frameAxes(pos, vel); return add(add(scale(f.pro, n.prograde), scale(f.nor, n.normal)), scale(f.rad, n.radial));
}
/** State at the node (coast by `inS`) and the orbit after the burn is applied as an impulse. */
export function planNode(s: SpaceState, n: Node): { at: { pos: V3; vel: V3 }; before: OrbitInfo; after: OrbitInfo; dv: V3 } {
	const mu = muOf(s.ref), at = n.inS > 0 ? kepler(mu, s.pos, s.vel, n.inS) : { r: s.pos, v: s.vel }, dv = nodeVector(n, at.r, at.v);
	return { at: { pos: at.r, vel: at.v }, before: orbitInfo(mu, at.r, at.v), after: orbitInfo(mu, at.r, add(at.v, dv)), dv };
}
/** Hohmann-style presets so a player can start from a sensible node: raise apoapsis / periapsis to `targetR` (m). */
export function presetRaise(s: SpaceState, at: 'apo' | 'peri', targetR: number): Node {
	const mu = muOf(s.ref), o = orbitInfo(mu, s.pos, s.vel), rn = at === 'apo' ? o.peri : o.apo, a2 = (rn + targetR) / 2;
	const vNow = Math.sqrt(mu * (2 / rn - 1 / o.a)), vNew = Math.sqrt(mu * (2 / rn - 1 / a2));
	const n = norm(s.pos), vr = dot(s.pos, s.vel) / n, ta = Math.atan2(vr * n, 1); void ta;
	// time to reach the burn point on the current ellipse: mean-anomaly step (coarse scan over one period)
	let best = 0, bd = Infinity; const T = o.period; for (let i = 0; i < 720; i++) { const t = (i / 720) * T, st = kepler(mu, s.pos, s.vel, t), d = Math.abs(norm(st.r) - rn); if (d < bd) { bd = d; best = t; } }
	return { inS: best, prograde: vNew - vNow, normal: 0, radial: 0 };
}
/** Steering for a node: [direction, throttle]. Burn starts half the burn time early and ends when the Δv is delivered. */
export function flyNode(s: SpaceState, n: Node, dvDone: number): { dir: V3; throttle: number; done: boolean } {
	const total = dvOf(n), tb = burnTime(s, total), vec = nodeVector(n, s.pos, s.vel), left = total - dvDone;
	if (left <= 0.05) return { dir: unit(vec), throttle: 0, done: true };
	if (n.inS > tb / 2) return { dir: unit(vec), throttle: 0, done: false };
	return { dir: unit(vec), throttle: left < 3 ? Math.max(0.05, left / 3) : 1, done: false };
}

export interface MapFrame { xh: V3; yh: V3 }
export interface MapPath { frame: MapFrame; pts: [number, number][]; ship: [number, number]; peri: [number, number]; apo: [number, number] | null; bound: boolean }
/** Orbit drawn in its own plane: x toward periapsis, y 90° ahead. `n` points; hyperbolas are cut at ±(true anomaly limit). Metres. */
export function orbitPath(mu: number, pos: V3, vel: V3, n = 120, at?: V3, frame?: MapFrame): MapPath {
	const h = cross(pos, vel), hm = norm(h), hn = unit(h), r = norm(pos), ev = add(scale(pos, dot(vel, vel) / mu - 1 / r), scale(vel, -dot(pos, vel) / mu)), e = norm(ev);
	const xh = e > 1e-6 ? unit(ev) : unit(pos), yh = cross(hn, xh), p = (hm * hm) / mu, lim = e >= 1 ? Math.acos(-1 / e) * 0.98 : Math.PI;
	const F = frame ?? { xh, yh }, proj = (v: V3): [number, number] => [dot(v, F.xh), dot(v, F.yh)];
	const pts: [number, number][] = []; for (let i = 0; i <= n; i++) { const nu = -lim + (2 * lim * i) / n, rr = p / (1 + e * Math.cos(nu)); const a = rr * Math.cos(nu), b = rr * Math.sin(nu); pts.push(proj(add(scale(xh, a), scale(yh, b)))); }
	return { frame: F, pts, ship: proj(at ?? pos), peri: proj(scale(xh, p / (1 + e))), apo: e < 1 ? proj(scale(xh, -p / (1 - e))) : null, bound: e < 1 };
}
