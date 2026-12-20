// src/lib/fly/sim/spaceflight.ts
// ONE continuous ship state for the whole solar system (no scene switches, no loading): position and velocity in doubles, relative to whichever body's
// sphere of influence the ship is in (Sun frame between planets), ecliptic axes. Gravity from that body, thrust from the ship, drag in any atmosphere,
// terrain contact on any body (landing, resting on the surface and lift-off), automatic frame hand-over at sphere-of-influence crossings, and exact
// analytic coasting (universal-variable Kepler) so time warp across 40 AU stays accurate. The detailed Earth simulator hands over to this above 100 km.
import { airDensity, bodyById } from '../worlds/bodies';
import { type RefId, type V3, AU, SUN_MU, add, bodyFrame, childrenOf, cross, dot, groundVelocityOf, helioPos, mulMTV, mulMV, muOf, norm, parentOf, radiusOf, relState, scale, soiRadius, sub, unit } from '../worlds/frames';
import { J2, j2Accel, srpAccel } from '../physics/forces';
import { heightAt } from '../worlds/terrain';
import { earthSample } from '../worlds/earthMap';
import { EARTH } from '../earth/geo';
import { type Grade, type Ground, slopeAt, touchdown } from './touchdown';

export const G0 = 9.80665;
export interface SpaceShip { dryKg: number; fuelKg: number; thrustN: number; ispS: number; /** drag area × coefficient, m² */ cdA: number }
export interface SpaceState {
	/** Julian date (UT) of this state */ jd: number; ref: RefId; pos: V3; vel: V3; ship: SpaceShip;
	/** set while resting on the ground: body-fixed latitude/longitude, degrees; h is the roof's height when resting on a building */ landed: { lat: number; lon: number; h?: number } | null;
}
export type SpaceEvent = { type: 'soi'; from: RefId; to: RefId } | { type: 'landed'; speed: number; grade: Grade; down: number; side: number; slope: number; damage: number; why: string } | { type: 'bounce'; speed: number; damage: number; why: string } | { type: 'crash'; speed: number; cause: 'ground' | 'atmosphere' | 'sun' } | { type: 'liftoff' } | { type: 'out-of-fuel' };
export interface Command { /** unit thrust direction, ecliptic axes */ dir: V3; throttle: number; /** which way the ship's roof points, for judging a touchdown */ up?: V3 }
export const NO_COMMAND: Command = { dir: [1, 0, 0], throttle: 0 };
/** Touchdown faster than this (m/s) destroys the ship. */
export const CRASH_SPEED = 12;
export const shipMass = (s: SpaceShip) => s.dryKg + s.fuelKg;

/** Universal-variable Kepler propagation of (r, v) by dt seconds around a body of gravitational parameter mu (exact for the two-body problem). */
export function kepler(mu: number, r0: V3, v0: V3, dt: number): { r: V3; v: V3 } {
	const r = norm(r0), v2 = dot(v0, v0), vr = dot(r0, v0) / r, alpha = 2 / r - v2 / mu; // 1/a
	const stumpC = (z: number) => (Math.abs(z) < 1e-8 ? 0.5 - z / 24 : z > 0 ? (1 - Math.cos(Math.sqrt(z))) / z : (Math.cosh(Math.sqrt(-z)) - 1) / -z);
	const stumpS = (z: number) => (Math.abs(z) < 1e-8 ? 1 / 6 - z / 120 : z > 0 ? (Math.sqrt(z) - Math.sin(Math.sqrt(z))) / Math.pow(z, 1.5) : (Math.sinh(Math.sqrt(-z)) - Math.sqrt(-z)) / Math.pow(-z, 1.5));
	const sm = Math.sqrt(mu); let chi = sm * Math.abs(alpha) * dt; if (Math.abs(alpha) < 1e-12) chi = (sm * dt) / Math.max(r, 1);
	for (let i = 0; i < 80; i++) {
		const z = alpha * chi * chi, C = stumpC(z), S = stumpS(z);
		const F = ((r * vr) / sm) * chi * chi * C + (1 - alpha * r) * chi ** 3 * S + r * chi - sm * dt;
		const dF = ((r * vr) / sm) * chi * (1 - z * S) + (1 - alpha * r) * chi * chi * C + r;
		const step = F / dF; chi -= step; if (Math.abs(step) < 1e-9 * Math.max(1, Math.abs(chi))) break;
	}
	const z = alpha * chi * chi, C = stumpC(z), S = stumpS(z);
	const f = 1 - (chi * chi / r) * C, g = dt - (chi ** 3 / sm) * S;
	const rv = add(scale(r0, f), scale(v0, g)), rn = norm(rv);
	const fd = (sm / (rn * r)) * (z * S - 1) * chi, gd = 1 - (chi * chi / rn) * C;
	return { r: rv, v: add(scale(r0, fd), scale(v0, gd)) };
}

/** Velocity of the ground under the ship (rotation of the body): ω × r. */
export const groundVelocity = (ref: RefId, jd: number, pos: V3): V3 => (ref === 'Sun' ? [0, 0, 0] : groundVelocityOf(ref, jd, pos));
export interface Surface { lat: number; lon: number; radius: number; terrain: number; alt: number; agl: number; /** velocity relative to the ground, body-fixed axes */ vRel: V3; speed: number; vertical: number }
/** Where the ship is relative to the surface of its reference body. */
/** Flat roofs are ground too (the Earth scene's rule): the scene registers the drawn buildings here. Takes degrees and the highest roof to consider
 *  (metres above the mean radius), so a ship beside a tower is not lifted onto it. */
let roofQuery: ((latDeg: number, lonDeg: number, maxH: number) => number | null) | null = null;
export const setRoofQuery = (f: typeof roofQuery) => { roofQuery = f; };
export function surfaceOf(s: SpaceState): Surface | null {
	if (s.ref === 'Sun') return null;
	const m = bodyFrame(s.ref, s.jd), p = mulMTV(m, s.pos), r = norm(p), lat = Math.asin(p[2] / r) * 180 / Math.PI, lon = Math.atan2(p[1], p[0]) * 180 / Math.PI;
	const R = radiusOf(s.ref); let t = heightAt(s.ref, lat, lon);
	if (roofQuery && s.ref === 'Earth') { const roof = roofQuery(lat, lon, r - R + 2); if (roof !== null && roof > t) t = roof; }
	const vr = sub(s.vel, groundVelocity(s.ref, s.jd, s.pos)), vb = mulMTV(m, vr);
	return { lat, lon, radius: r, terrain: t, alt: r - R, agl: r - R - t, vRel: vb, speed: norm(vr), vertical: dot(vr, unit(s.pos)) };
}
/** Body-fixed → inertial position of a surface point (lat, lon, height above the mean radius). */
export function surfacePoint(ref: RefId, jd: number, lat: number, lon: number, h: number): V3 {
	if (ref === 'Sun') return [0, 0, 0];
	const R = radiusOf(ref) + h, f = lat * Math.PI / 180, l = lon * Math.PI / 180;
	return mulMV(bodyFrame(ref, jd), [R * Math.cos(f) * Math.cos(l), R * Math.cos(f) * Math.sin(l), R * Math.sin(f)]);
}

function gravity(ref: RefId, pos: V3): V3 { const r = norm(pos), mu = muOf(ref); return scale(pos, -mu / (r * r * r)); }
function dragAccel(s: SpaceState, mass: number): V3 {
	if (s.ref === 'Sun') return [0, 0, 0];
	const b = bodyById(s.ref), alt = norm(s.pos) - radiusOf(s.ref), rho = airDensity(b, alt);
	if (rho <= 0) return [0, 0, 0];
	const vr = sub(s.vel, groundVelocity(s.ref, s.jd, s.pos)), sp = norm(vr);
	return scale(vr, (-0.5 * rho * s.ship.cdA * sp) / mass);
}
/** J2 oblateness acceleration (inertial) inside 30 body radii: the pole is the body-frame z axis. Rotated into the pole-aligned frame and back. */
export function oblateAccel(s: SpaceState, pos: V3): V3 {
	if (s.ref === 'Sun') return [0, 0, 0]; const j = J2[s.ref] ?? 0; if (j === 0) return [0, 0, 0]; const R = radiusOf(s.ref); if (norm(pos) > 30 * R) return [0, 0, 0];
	const F = bodyFrame(s.ref, s.jd), local = mulMTV(F, pos), a = j2Accel(local, muOf(s.ref), R, j); return mulMV(F, a);
}
/** Third-body perturbation (direct minus indirect term) from the Sun, and from the Moon when orbiting Earth; plus solar radiation pressure on the ship's area. */
export function perturbAccel(s: SpaceState, pos: V3, mass: number): V3 {
	if (s.ref === 'Sun') return [0, 0, 0]; let a: V3 = [0, 0, 0];
	const sunRel = scale(helioPos(s.ref, s.jd), -1); // Sun position relative to the reference body
	const tb = (mu: number, rb: V3) => { const d = sub(rb, pos), d3 = Math.pow(norm(d), 3), r3 = Math.pow(norm(rb), 3); return add(scale(d, mu / d3), scale(rb, -mu / r3)); };
	a = add(a, tb(SUN_MU, sunRel)); if (s.ref === 'Earth') a = add(a, tb(muOf('Moon'), relState('Moon', 'Earth', s.jd).pos));
	const dSun = sub(sunRel, pos); a = add(a, srpAccel(scale(dSun, -1 / norm(dSun)), norm(add(helioPos(s.ref, s.jd), pos)) / AU, Math.max(1, s.ship.cdA), mass));
	return a;
}
const accelAt = (s: SpaceState, pos: V3, vel: V3, cmd: Command): V3 => {
	const tmp: SpaceState = { ...s, pos, vel }, m = shipMass(s.ship);
	let a = add(add(add(gravity(s.ref, pos), oblateAccel(s, pos)), perturbAccel(s, pos, m)), dragAccel(tmp, m));
	if (cmd.throttle > 0 && s.ship.fuelKg > 0) a = add(a, scale(unit(cmd.dir), (cmd.throttle * s.ship.thrustN) / m));
	/* Hovering low the ship holds its spot over the ground (the ground itself turns at hundreds of m/s, which would otherwise slide away under you): the sideways drift against the ground is trimmed out by the landing thrusters. */
	if (s.ref !== 'Sun' && norm(pos) - radiusOf(s.ref) < 12_000) { const sf = surfaceOf(tmp); if (sf && sf.agl < 200 && sf.speed < 60 && sf.agl > 0) { const up = unit(pos), vr = sub(vel, groundVelocity(s.ref, s.jd, pos)), side = sub(vr, scale(up, dot(vr, up))), k = Math.min(1, (200 - sf.agl) / 100); a = sub(a, scale(side, 0.8 * k)); } }
	return a;
};

/** Time until the ship could cross a sphere-of-influence boundary (s), a lower bound used to cap step sizes. */
function soiHorizon(s: SpaceState): number {
	let best = Infinity; const speed = Math.max(norm(s.vel), 1);
	for (const c of childrenOf(s.ref)) { const rel = relState(c, s.ref, s.jd), d = norm(sub(s.pos, rel.pos)) - soiRadius(c, s.jd); best = Math.min(best, Math.abs(d) / (speed + norm(rel.vel))); }
	if (s.ref !== 'Sun') { const par = parentOf(s.ref)!, out = soiRadius(s.ref as never, s.jd) - norm(s.pos); best = Math.min(best, Math.abs(out) / speed); void par; }
	return best;
}
/** Hand the state over if the ship is inside a child's sphere of influence or has left its own. Returns the event or null. */
function checkSoi(s: SpaceState): SpaceEvent | null {
	for (const c of childrenOf(s.ref)) {
		const rel = relState(c, s.ref, s.jd);
		if (norm(sub(s.pos, rel.pos)) < soiRadius(c, s.jd)) { const from = s.ref; s.pos = sub(s.pos, rel.pos); s.vel = sub(s.vel, rel.vel); s.ref = c; s.landed = null; return { type: 'soi', from, to: c }; }
	}
	if (s.ref !== 'Sun' && norm(s.pos) > soiRadius(s.ref as never, s.jd)) {
		const par = parentOf(s.ref)!, rel = relState(s.ref, par, s.jd), from = s.ref;
		s.pos = add(s.pos, rel.pos); s.vel = add(s.vel, rel.vel); s.ref = par; return { type: 'soi', from, to: par };
	}
	return null;
}

/** The ground round a spot, as heights at metres east and north of it (for slopes and finding flat places). */
export function groundAround(ref: Exclude<RefId, 'Sun'>, lat: number, lon: number): Ground {
	const perDeg = (radiusOf(ref) * Math.PI) / 180;
	return (east, north) => (heightAt(ref, lat + north / perDeg, lon + east / (perDeg * Math.max(0.05, Math.cos((lat * Math.PI) / 180)))));
}

/** The swell's height (m) at a place and time, the same as the Earth scene's (sim/earthflight waveAt); lat and lon in radians. */
const waveAt = (t: number, lat: number, lon: number): number => 0.28 * Math.sin(t * 0.9 + lon * 9000) + 0.16 * Math.sin(t * 1.7 + lat * 12000 + 1.3) + 0.05 * Math.sin(t * 3.1 + lon * 30000);
/** Open water on the Earth: the picture says sea and the physics ground is sea level there. */
export function isWater(ref: RefId, lat: number, lon: number): boolean {
	if (ref !== 'Earth') return false;
	const m = earthSample(lat, lon); return !!m && m.land < 0.45 && heightAt('Earth', lat, lon) <= 0.01;
}
/** The boat behaviour the Earth scene had: a ship resting on water rides the swell, is pushed by the flat part of its thrust, keeps its keel straight
 *  (sideways slip dies quickly) and glides on. Returns false when the thrust lifts it clear. Mutates `s` by one step of at most 0.1 s. */
function boatStep(s: SpaceState, cmd: Command, h: number): boolean {
	const up = unit(s.pos), mass = shipMass(s.ship), acc = s.ship.fuelKg > 0 ? (cmd.throttle * s.ship.thrustN) / mass : 0, dir = unit(cmd.dir), lift = acc * dot(dir, up), g = norm(gravity('Earth', s.pos));
	if (lift > g * 1.02) return false;
	const gv = groundVelocity('Earth', s.jd, s.pos); let rel = sub(s.vel, gv); rel = sub(rel, scale(up, dot(rel, up)));
	const flat = sub(dir, scale(up, dot(dir, up))), fl = norm(flat);
	if (acc > 0) { rel = add(rel, scale(flat, acc * h)); const used = ((cmd.throttle * s.ship.thrustN) / (s.ship.ispS * G0)) * h; s.ship.fuelKg = Math.max(0, s.ship.fuelKg - used); }
	const keel = fl > 0.2 ? scale(flat, 1 / fl) : norm(rel) > 1e-6 ? unit(rel) : [1, 0, 0] as V3, along = dot(rel, keel), across = sub(rel, scale(keel, along));
	rel = add(scale(keel, along * Math.exp(-0.12 * h)), scale(across, Math.exp(-1.6 * h)));
	/* the new spot is read in the ground's frame BEFORE time moves on, or the planet's spin would carry the boat ~400 m every second */ const next = add(s.pos, scale(rel, h));
	const m = bodyFrame('Earth', s.jd), p = mulMTV(m, next), r = norm(p); s.jd += h / 86400; const lat = (Math.asin(p[2] / r) * 180) / Math.PI, lon = (Math.atan2(p[1], p[0]) * 180) / Math.PI;
	s.pos = surfacePoint('Earth', s.jd, lat, lon, isWater('Earth', lat, lon) ? waveAt(s.jd * 86400, (lat * Math.PI) / 180, (lon * Math.PI) / 180) : heightAt('Earth', lat, lon));
	s.vel = add(groundVelocity('Earth', s.jd, s.pos), rel); s.landed = { lat, lon };
	return true;
}

/** Advance the ship by `dt` seconds (any size: it sub-steps for accuracy, coasts analytically when it can). Returns the events that happened. Mutates `s`. */
export function stepSpace(s: SpaceState, cmd: Command, dt: number): SpaceEvent[] {
	const ev: SpaceEvent[] = []; let left = dt;
	while (left > 1e-9) {
		if (s.landed && s.ref !== 'Sun') { // resting: ride the rotating ground unless thrust can lift us
			if (s.ref === 'Earth' && isWater('Earth', s.landed.lat, s.landed.lon)) { const h = Math.min(left, 0.1); if (boatStep(s, cmd, h)) { left -= h; continue; } s.landed = null; ev.push({ type: 'liftoff' }); continue; }
			const b = s.ref, step = Math.min(left, 30), g = norm(gravity(b, s.pos)), thrusting = cmd.throttle > 0 && s.ship.fuelKg > 0 && (cmd.throttle * s.ship.thrustN) / shipMass(s.ship) > g * 1.02;
			if (!thrusting) { s.jd += step / 86400; left -= step; const h = s.landed.h ?? heightAt(b, s.landed.lat, s.landed.lon); s.pos = surfacePoint(b, s.jd, s.landed.lat, s.landed.lon, h); s.vel = groundVelocity(b, s.jd, s.pos); continue; }
			s.landed = null; ev.push({ type: 'liftoff' });
		}
		const mass = shipMass(s.ship), burning = cmd.throttle > 0 && s.ship.fuelKg > 0, r = norm(s.pos), sf = s.ref === 'Sun' ? Infinity : r - radiusOf(s.ref);
		const atmo = s.ref !== 'Sun' && airDensity(bodyById(s.ref), sf) > 1e-12;
		let h: number;
		const dyn = Math.sqrt((r * r * r) / muOf(s.ref)); // dynamical timescale
		const clear = s.ref === 'Sun' ? true : sf > 5e3 + 0.02 * radiusOf(s.ref) && !atmo;
		const cap = Math.min(left, Math.max(1, soiHorizon(s) * 0.5));
		if (!burning && clear && (s.ref !== 'Sun' || r > 3e9)) { // coast on rails
			h = Math.min(cap, left); const k = kepler(muOf(s.ref), s.pos, s.vel, h); s.pos = k.r; s.vel = k.v; { const j = oblateAccel(s, s.pos); s.vel = add(s.vel, scale(j, h)); s.vel = add(s.vel, scale(perturbAccel(s, s.pos, shipMass(s.ship)), h)); }
		} else { // numerical: RK4
			h = Math.min(cap, left, Math.max(0.02, dyn * 0.01), burning ? (sf > 1e8 ? 300 : 20) : 1e9, atmo || !clear ? 0.5 : 1e9); if (sf < 5e3 + 0.02 * radiusOf(s.ref === 'Sun' ? 'Earth' : s.ref) && s.ref !== 'Sun') h = Math.min(h, 0.1);
			const p = s.pos, v = s.vel, a1 = accelAt(s, p, v, cmd);
			const p2 = add(p, scale(v, h / 2)), v2 = add(v, scale(a1, h / 2)), a2 = accelAt(s, p2, v2, cmd);
			const p3 = add(p, scale(v2, h / 2)), v3 = add(v, scale(a2, h / 2)), a3 = accelAt(s, p3, v3, cmd);
			const p4 = add(p, scale(v3, h)), v4 = add(v, scale(a3, h)), a4 = accelAt(s, p4, v4, cmd);
			s.pos = add(p, scale(add(add(v, scale(add(v2, v3), 2)), v4), h / 6)); s.vel = add(v, scale(add(add(a1, scale(add(a2, a3), 2)), a4), h / 6));
			if (burning) { const used = ((cmd.throttle * s.ship.thrustN) / (s.ship.ispS * G0)) * h; s.ship.fuelKg = Math.max(0, s.ship.fuelKg - used); if (s.ship.fuelKg === 0) ev.push({ type: 'out-of-fuel' }); }
		}
		s.jd += h / 86400; left -= h; void mass;
		const so = checkSoi(s); if (so) ev.push(so);
		if (s.ref === 'Sun' && norm(s.pos) < SUN_SAFE) { ev.push({ type: 'crash', speed: norm(s.vel), cause: 'sun' }); break; }
		const sf2 = surfaceOf(s);
		if (sf2) {
			const b = bodyById(s.ref as never);
			if (!b.landable) { if (airDensity(b, sf2.alt) > 40) { ev.push({ type: 'crash', speed: sf2.speed, cause: 'atmosphere' }); break; } }
			else if (sf2.agl <= 0) {
				const v = sf2.speed, upHere = unit(s.pos), down = Math.max(0, -sf2.vertical), side = Math.sqrt(Math.max(0, v * v - sf2.vertical * sf2.vertical));
				const onRoof = sf2.terrain > heightAt(s.ref as never, sf2.lat, sf2.lon) + 0.5, slope = onRoof ? 0 : slopeAt(groundAround(s.ref as never, sf2.lat, sf2.lon));
				const tilt = cmd.up ? (Math.acos(Math.min(1, Math.max(-1, dot(unit(cmd.up), upHere)))) * 180) / Math.PI : 0;
				const t = touchdown({ down, side, tilt, slope });
				if (v > CRASH_SPEED || t.grade === 'crash') { ev.push({ type: 'crash', speed: v, cause: 'ground' }); break; }
				if (t.bounce > 0.4 && down > 2.5) { /* a hard arrival comes back off the ground before it settles */
					s.pos = surfacePoint(s.ref, s.jd, sf2.lat, sf2.lon, sf2.terrain + 0.05); s.vel = add(groundVelocity(s.ref, s.jd, s.pos), scale(unit(s.pos), t.bounce)); ev.push({ type: 'bounce', speed: v, damage: t.damage, why: t.why }); continue;
				}
				s.landed = onRoof ? { lat: sf2.lat, lon: sf2.lon, h: sf2.terrain } : { lat: sf2.lat, lon: sf2.lon }; s.pos = surfacePoint(s.ref, s.jd, sf2.lat, sf2.lon, sf2.terrain); s.vel = groundVelocity(s.ref, s.jd, s.pos); ev.push({ type: 'landed', speed: v, grade: t.grade, down, side, slope, damage: t.damage, why: t.why });
			}
		}
	}
	return ev;
}
const SUN_SAFE = 1.2e9;

// ── hand-over with the detailed Earth simulator (ECEF, rotating frame) ───────────────────────────────────────────────────────────────────────────────
const OMEGA_E: V3 = [0, 0, EARTH.omega];
/** Detailed-sim Earth-fixed state → continuous space state (Earth-centred inertial, ecliptic axes). Exact inverse of `toEarthFixed`. */
export function fromEarthFixed(pos: V3, vel: V3, jd: number, ship: SpaceShip): SpaceState {
	const m = bodyFrame('Earth', jd), vi = add(vel, cross(OMEGA_E, pos));
	return { jd, ref: 'Earth', pos: mulMV(m, pos), vel: mulMV(m, vi), ship, landed: null };
}
export function toEarthFixed(s: SpaceState): { pos: V3; vel: V3 } {
	const m = bodyFrame('Earth', s.jd), p = mulMTV(m, s.pos), vi = mulMTV(m, s.vel);
	return { pos: p, vel: sub(vi, cross(OMEGA_E, p)) };
}
/** Altitude above the Earth (m) at which the detailed simulator hands over to this one, and back (with hysteresis so it cannot flicker). */
export const EARTH_HANDOVER_UP = 120_000, EARTH_HANDOVER_DOWN = 100_000;
void helioPos;

/** A sensible control step (s) for the current situation: long in deep space, short and speed-aware close to a surface so a fast ship cannot skip through the ground. */
export function suggestDt(s: SpaceState): number {
	if (s.ref === 'Sun') return 300;
	const sf = surfaceOf(s); if (!sf) return 60;
	return Math.min(60, Math.max(0.1, sf.agl / Math.max(sf.speed, 30) / 8));
}
