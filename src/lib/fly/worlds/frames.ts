// src/lib/fly/worlds/frames.ts
// One continuous coordinate system for the whole solar system, so a ship can fly from an Earth dock to Pluto without any scene switch.
// Everything is SI (metres, m/s, seconds) in the ecliptic J2000 axes. Planet and Pluto positions come from astronomy-engine (same engine as the
// /stars view); moons other than ours use circular orbits from the table below (UNVERIFIED typed values, gameplay accuracy), the Moon uses GeoMoon.
// Velocities are central differences of the positions. Patched-conic spheres of influence decide which body's gravity rules the ship.
import * as Astronomy from 'astronomy-engine';
import { unixMsOrNaN } from '../../astro/clock';
import { BODIES, type BodyId, type HelioId, bodyById } from './bodies';

export type V3 = [number, number, number];
export type Mat3 = [number, number, number, number, number, number, number, number, number]; // row-major
export const AU = 1.495978707e11, G = 6.6743e-11, SUN_MASS = 1.98847e30, SUN_MU = 1.32712440018e20;
export const SUN_RADIUS = 6.957e8;
export type RefId = BodyId | 'Sun';

export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = (a: V3) => Math.hypot(a[0], a[1], a[2]);
export const unit = (a: V3): V3 => { const n = norm(a) || 1; return [a[0] / n, a[1] / n, a[2] / n]; };
export const mulMV = (m: Mat3, v: V3): V3 => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
export const mulMTV = (m: Mat3, v: V3): V3 => [m[0] * v[0] + m[3] * v[1] + m[6] * v[2], m[1] * v[0] + m[4] * v[1] + m[7] * v[2], m[2] * v[0] + m[5] * v[1] + m[8] * v[2]];

/** Circular moon orbits around their planet: semi-major axis km, period days (negative = retrograde), phase at J2000 (rad). */
const MOON_ORBITS: Partial<Record<BodyId, { aKm: number; days: number; phase: number }>> = {
	Io: { aKm: 421_800, days: 1.769, phase: 0.3 }, Europa: { aKm: 671_100, days: 3.551, phase: 1.7 }, Ganymede: { aKm: 1_070_400, days: 7.155, phase: 3.1 },
	Callisto: { aKm: 1_882_700, days: 16.689, phase: 4.4 }, Titan: { aKm: 1_221_870, days: 15.945, phase: 2.2 }, Triton: { aKm: 354_759, days: -5.877, phase: 0.9 },
	Charon: { aKm: 19_591, days: 6.3872, phase: 1.1 },
};
const J2000 = 2451545;
const jdToDate = (jd: number) => { const ms = unixMsOrNaN(jd); if (Number.isNaN(ms)) throw new Error('date out of range'); return new Date(ms); };
let eclRot: Astronomy.RotationMatrix | null = null;
const toEcl = (v: Astronomy.Vector): V3 => { eclRot ??= Astronomy.Rotation_EQJ_ECL(); const e = Astronomy.RotateVector(eclRot, v); return [e.x * AU, e.y * AU, e.z * AU]; };
const astroBody = (id: HelioId) => Astronomy.Body[id];

/** Heliocentric ecliptic position (m) of a body at Julian date jd. */
const POS_CACHE = new Map<string, V3>();
/** Heliocentric position (m); memoised on a 5 s time grid (≪ any orbital timescale; the ephemeris is smooth there) so per-frame sphere-of-influence checks stay cheap. */
export function helioPos(id: BodyId | 'Sun', jd: number): V3 {
	if (id === 'Sun') return [0, 0, 0];
	const q = Math.round((jd * 86400) / 5), key = id + q, hit = POS_CACHE.get(key); if (hit) return hit;
	const v = helioPosRaw(id, (q * 5) / 86400); if (POS_CACHE.size > 20000) POS_CACHE.clear(); POS_CACHE.set(key, v); return v;
}
/** Uncached position (smooth in time); `helioPos` is the 5 s-grid memoised version. */
function helioPosRaw(id: BodyId | 'Sun', jd: number): V3 {
	if (id === 'Sun') return [0, 0, 0];
	const b = bodyById(id);
	if (!b.parent) return toEcl(Astronomy.HelioVector(astroBody(id as HelioId), jdToDate(jd)));
	const pp = helioPosRaw(b.parent, jd);
	if (id === 'Moon') { const g = toEcl(Astronomy.GeoMoon(jdToDate(jd))); return add(pp, g); }
	const o = MOON_ORBITS[id]!; const ang = o.phase + (2 * Math.PI * (jd - J2000)) / o.days; const r = o.aKm * 1000;
	return add(pp, [r * Math.cos(ang), r * Math.sin(ang), 0]);
}
const DV = 30; // s, half-step of the central difference (a multiple of the 5 s cache grid)
/** Heliocentric position and velocity (m, m/s). */
export function helioState(id: RefId, jd: number): { pos: V3; vel: V3 } {
	if (id === 'Sun') return { pos: [0, 0, 0], vel: [0, 0, 0] };
	const a = helioPos(id, jd - DV / 86400), b = helioPos(id, jd + DV / 86400);
	return { pos: helioPos(id, jd), vel: scale(sub(b, a), 1 / (2 * DV)) };
}
/** State of `id` relative to `ref` (same axes). */
export function relState(id: RefId, ref: RefId, jd: number) { const a = helioState(id, jd), b = helioState(ref, jd); return { pos: sub(a.pos, b.pos), vel: sub(a.vel, b.vel) }; }

export const muOf = (id: RefId) => (id === 'Sun' ? SUN_MU : G * bodyById(id).massKg);
export const radiusOf = (id: RefId) => (id === 'Sun' ? SUN_RADIUS : bodyById(id).radiusKm * 1000);
export const parentOf = (id: RefId): RefId | null => (id === 'Sun' ? null : bodyById(id).parent ?? 'Sun');
export const childrenOf = (id: RefId): BodyId[] => BODIES.filter((b) => (b.parent ?? 'Sun') === id).map((b) => b.id);

/** Sphere-of-influence radius (m) of `id` around its parent, from the Laplace formula a·(m/M)^(2/5). */
export function soiRadius(id: BodyId, jd: number): number {
	const par = parentOf(id)!, a = norm(relState(id, par, jd).pos), M = par === 'Sun' ? SUN_MASS : bodyById(par).massKg;
	return a * Math.pow(bodyById(id).massKg / M, 0.4);
}
/** Which body's gravity rules a point given in the Sun frame? Smallest enclosing sphere of influence wins. */
export function dominantAt(helio: V3, jd: number): RefId {
	let cur: RefId = 'Sun';
	for (;;) {
		let next: RefId | null = null;
		for (const c of childrenOf(cur)) { const p = helioPos(c, jd); if (norm(sub(helio, p)) < soiRadius(c, jd)) { next = c; break; } }
		if (!next) return cur;
		cur = next;
	}
}

/** Pole tilt used for the spin axis: the table gives obliquity, and a negative rotation with a prograde-looking tilt means the pole points south. */
export function poleTiltDeg(id: BodyId): number { const b = bodyById(id); return b.rotationH < 0 && b.tiltDeg < 90 ? 180 - b.tiltDeg : b.tiltDeg; }
const LOCKED: Partial<Record<BodyId, BodyId>> = { Moon: 'Earth', Io: 'Jupiter', Europa: 'Jupiter', Ganymede: 'Jupiter', Callisto: 'Jupiter', Titan: 'Saturn', Triton: 'Neptune', Pluto: 'Charon', Charon: 'Pluto' };
/** Spin angular velocity (rad/s) of the body about its pole. */
export const spinRate = (id: BodyId) => (2 * Math.PI) / (Math.abs(bodyById(id).rotationH) * 3600);

/** Rotation matrix body-fixed → ecliptic inertial at jd (columns are the body axes: x through lon 0, z the north pole). Earth uses real sidereal time so it
 *  matches the Earth-fixed frame of the detailed flight simulator exactly; tidally locked moons keep lon 0 facing their partner; the rest spin at their period. */
export function bodyFrame(id: BodyId, jd: number): Mat3 {
	let z: V3, x: V3;
	if (id === 'Earth') {
		eclRot ??= Astronomy.Rotation_EQJ_ECL();
		const gst = (Astronomy.SiderealTime(jdToDate(jd)) * 15 * Math.PI) / 180, c = Math.cos(gst), s = Math.sin(gst);
		const m = eclRot.rot; // m[col][row]: ecliptic = M · equatorial
		const col = (i: number): V3 => [m[i][0], m[i][1], m[i][2]];
		x = add(scale(col(0), c), scale(col(1), s)); const y = add(scale(col(0), -s), scale(col(1), c)); z = col(2);
		return [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]];
	}
	const locked = LOCKED[id];
	if (locked) { // direction to the partner is taken unquantised: the frame must be smooth for ground-speed maths
		 z = bodyById(id).rotationH < 0 ? [0, 0, -1] : [0, 0, 1]; const d = unit(sub(helioPosRaw(locked, jd), helioPosRaw(id, jd))); x = unit(sub(d, scale(z, dot(d, z)))); }
	else {
		const t = (poleTiltDeg(id) * Math.PI) / 180; z = [0, -Math.sin(t), Math.cos(t)]; // ecliptic north tipped about the x axis
		const th = spinRate(id) * (jd - J2000) * 86400, ref: V3 = [1, 0, 0], ey: V3 = cross(z, ref);
		x = add(scale(ref, Math.cos(th)), scale(ey, Math.sin(th)));
	}
	const y = cross(z, x);
	return [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]];
}
/** Spin axis of the body in inertial axes and its angular-velocity vector (rad/s). */
export function spinVector(id: BodyId, jd: number): V3 { const m = bodyFrame(id, jd); return scale([m[2], m[5], m[8]], spinRate(id)); }

/** Velocity (inertial, m/s) of a point that is fixed to the ground at inertial position `pos` relative to the body centre: exact for the real, slightly uneven rotation of locked moons. */
export function groundVelocityOf(id: BodyId, jd: number, pos: V3): V3 {
	const d = 10 / 86400, p = mulMTV(bodyFrame(id, jd), pos);
	return scale(sub(mulMV(bodyFrame(id, jd + d), p), mulMV(bodyFrame(id, jd - d), p)), 1 / 20);
}
