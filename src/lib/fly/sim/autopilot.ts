// src/lib/fly/sim/autopilot.ts
// Rendezvous autopilot for the continuous flight: "take me to <body / landing site>". One controller serves the whole trip: it flies the ship to a stand-off
// point above the target (or onto a landing site), steering the closing speed along a braking curve v = √(2·k·a·d) so the ship arrives at rest relative to
// the target, cancelling local gravity, and it is valid in every reference frame (Sun, planet, moon) because it works on relative state.
import { type RefId, type V3, add, cross, dot, muOf, norm, radiusOf, relState, scale, sub, unit } from '../worlds/frames';
import { siteById } from '../worlds/sites';
import { heightAt } from '../worlds/terrain';
import { type Command, type SpaceState, groundVelocity, shipMass, surfaceOf, surfacePoint } from './spaceflight';

/** Height (m) of the top of the landing funnel above a site. */
export const FUNNEL_TOP = 30_000;
export type Target = { kind: 'body'; id: RefId; standoffM: number } | { kind: 'site'; siteId: string };
export interface AutopilotOptions { /** fraction of the maximum acceleration used for braking (margin for gravity changes) */ brake: number; /** top speed, m/s */ vMax: number; /** final-approach speed floor, m/s */ vFloor: number }
export const DEFAULT_AP: AutopilotOptions = { brake: 0.7, vMax: 3e7, vFloor: 1.5 };

/** Target position/velocity in the ship's current reference frame at its time. */
export function targetState(s: SpaceState, t: Target): { pos: V3; vel: V3; bodyId: RefId } {
	if (t.kind === 'site') {
		const site = siteById(t.siteId)!, rel = relState(site.body, s.ref, s.jd), h = site.body === 'Earth' ? 0 : heightAt(site.body, site.lat, site.lon);
		const local = surfacePoint(site.body, s.jd, site.lat, site.lon, h);
		return { pos: add(rel.pos, local), vel: add(rel.vel, groundVelocityOf(site.body, s.jd, local)), bodyId: site.body };
	}
	const rel = relState(t.id, s.ref, s.jd); return { pos: rel.pos, vel: rel.vel, bodyId: t.id };
}
const groundVelocityOf = groundVelocity;
/** Distance the ship must still travel (m), measured to the stand-off sphere for a body target or to the landing point for a site. */
export function distanceToGo(s: SpaceState, t: Target): number {
	const ts = targetState(s, t), d = norm(sub(ts.pos, s.pos));
	return t.kind === 'site' ? d : Math.max(0, d - radiusOf(t.id) - t.standoffM);
}
/** Autopilot command (thrust direction and throttle) for the current state. */
export function autopilot(s: SpaceState, t: Target, maxAccel: number, opt: AutopilotOptions = DEFAULT_AP): Command {
	const ts = targetState(s, t);
	const here0 = t.kind === 'site' && s.ref !== 'Sun' && siteById(t.siteId)!.body === s.ref;
	let sitePoint = ts.pos;
	if (here0) { // descend down a funnel above the site: never skim in across the ground from the side
		const up = unit(ts.pos), off = sub(s.pos, ts.pos), dh = norm(sub(off, scale(up, dot(off, up))));
		sitePoint = add(ts.pos, scale(up, Math.min(FUNNEL_TOP, Math.max(-1, 4 * dh - 1))));
	}
	const goal = t.kind === 'site' ? sitePoint : add(ts.pos, scale(unit(sub(s.pos, ts.pos)), radiusOf(t.id) + t.standoffM)); // stand-off point on the near side
	const toG = sub(goal, s.pos), dg = norm(toG);
	let los = unit(toG);
	const here = s.ref !== 'Sun' && (t.kind === 'site' ? siteById(t.siteId)!.body === s.ref : t.id === s.ref);
	// never aim the burn through a world: when the straight line to the goal passes through (or skims) the body that rules us, bend it outward around the limb
	if (s.ref !== 'Sun' && norm(s.pos) < 60 * radiusOf(s.ref)) {
		const R = radiusOf(s.ref), rs = 1.25 * R + 150_000, tc = -dot(s.pos, los);
		if (tc > 0 && tc < dg * 0.98) {
			const cp = add(s.pos, scale(los, tc)), miss = norm(cp);
			if (miss < rs) { const perp = miss > 1 ? unit(cp) : unit(cross(los, [0, 0, 1])); los = unit(add(los, scale(perp, 3 * (1 - miss / rs) + 0.3))); }
		}
	}
	const g = s.ref === 'Sun' ? ([0, 0, 0] as V3) : scale(s.pos, -muOf(s.ref) / norm(s.pos) ** 3); // local gravity is always cancelled so the ship never sags while manoeuvring
	const aEff = Math.max(0.05 * maxAccel, maxAccel - (here ? norm(g) : 0));
	const vDes = Math.min(opt.vMax, Math.max(dg > 50 ? opt.vFloor : 0.4, Math.sqrt(2 * opt.brake * aEff * dg)));
	const soft = t.kind === 'site' && here0 ? 1 + 0.1 * dg : Infinity; // soft-landing profile: touchdown speed shrinks with the last few metres
	const vDes2 = Math.min(vDes, soft);
	let vWant = add(ts.vel, scale(los, vDes2));
	if (s.ref !== 'Sun') { // never plan to arrive at the ground faster than we can stop: cap the planned sink rate by the braking curve for our own height
		const up = unit(s.pos), alt = surfaceOf(s)?.agl ?? norm(s.pos) - radiusOf(s.ref), radial = dot(vWant, up), cap = Math.sqrt(2 * 0.6 * aEff * Math.max(0, alt - 300)) + 3;
		if (radial < -cap) vWant = sub(vWant, scale(up, radial + cap));
	}
	const tau = Math.max(1, Math.min(120, (dg / Math.max(1, vDes2)) * 0.2));
	let a = scale(sub(vWant, s.vel), 1 / tau);
	const closing = dot(sub(s.vel, ts.vel), los); // speed towards the goal
	if (vDes2 > 3 * opt.vFloor && vDes2 < opt.vMax) a = sub(a, scale(los, opt.brake * aEff * Math.max(0, Math.min(1, closing / vDes2)))); // ride the braking curve: its own deceleration is feed-forward, so the loop only corrects errors
	// feed gravity forward, but gravity comes first: shrink the manoeuvre part until thrust ≥ what holds the ship up (largest λ with |λa − g| ≤ maxAccel)
	const cc = dot(a, a), cg = dot(a, g), gg = dot(g, g), disc = cg * cg - cc * (gg - maxAccel * maxAccel);
	const lam = cc < 1e-12 ? 0 : disc < 0 ? 0 : Math.min(1, (cg + Math.sqrt(disc)) / cc);
	a = sub(scale(a, Math.max(0, lam)), g);
	const need = norm(a);
	if (need < 1e-6) return { dir: los, throttle: 0 };
	return { dir: unit(a), throttle: Math.min(1, need / maxAccel) };
}
export const maxAccelOf = (s: SpaceState) => (s.ship.fuelKg > 0 ? s.ship.thrustN / shipMass(s.ship) : 0);
export const targetBodyOf = (t: Target): RefId => (t.kind === 'site' ? siteById(t.siteId)!.body : t.id);

/** Circularise at the current radius: burn toward the circular-orbit velocity (horizontal, prograde). Returns the command and the remaining Δv (m/s). */
export function circularise(s: SpaceState, accel: number): { cmd: { dir: V3; throttle: number }; dv: number; done: boolean } {
	if (s.ref === 'Sun') return { cmd: { dir: [1, 0, 0], throttle: 0 }, dv: 0, done: true };
	const r = norm(s.pos), rh = unit(s.pos), vc = Math.sqrt(muOf(s.ref) / r);
	let vt: V3 = sub(s.vel, scale(rh, dot(s.vel, rh))); if (norm(vt) < 1) vt = cross([0, 0, 1], rh); if (norm(vt) < 1e-6) vt = cross([0, 1, 0], rh);
	const want = scale(unit(vt), vc), dvv = sub(want, s.vel), dv = norm(dvv);
	return { cmd: { dir: unit(dvv), throttle: dv < 1 ? 0 : Math.min(1, (dv * 0.5) / Math.max(1e-6, accel * 2)) }, dv, done: dv < 2 };
}
