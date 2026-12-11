// src/lib/fly/game/transfers.ts
// Real orbital mechanics for the game, reusing the /stars solar-system engine (lib/astro: astronomy-engine positions, Mars seasons and dust storms).
// Earth-Moon and interplanetary jobs use the REAL distance on the game date (2185), Hohmann transfer time and delta-v, the launch-window phase
// angle, light delay, and Mars dust. Trip time is played under time warp, so the payout counts warped play minutes, not game days.
import { jdFromDecimalYear } from '../../astro/julian';
import { moonState, PLANETS, planetStates, type PlanetId } from '../../astro/planets';
import { dustLevel } from '../../astro/mars';
import { CLASS_RATE } from './missions';

export const KM_PER_AU = 149_597_870.7, AU_KM_S = 29.7847; // Earth's orbital speed ≈ 29.78 km/s
const MU_SUN_AU3_DAY2 = (0.01720209895) ** 2;
const LIGHT_S_PER_AU = 499.004784;

/** Julian date of a game day: day 0 is 1 Jan 2185. */
export const gameJd = (day: number) => jdFromDecimalYear(2185) + day;

export type Body = PlanetId | 'Moon';
const planetA = (id: PlanetId) => PLANETS.find((p) => p.id === id)!.a;

/** Real distance between two bodies in km on `jd` (planet to planet by heliocentric position; Earth–Moon from the lunar ephemeris). */
export function distanceKm(a: Body, b: Body, jd: number): number {
	if (a === b) return 0;
	if ((a === 'Moon' && b === 'Earth') || (a === 'Earth' && b === 'Moon')) return moonState(jd)?.distanceKm ?? 384_400;
	const st = planetStates(jd); if (!st) return NaN;
	const pos = (x: Body) => { const s = st.find((p) => p.id === (x === 'Moon' ? 'Earth' : x))!; return [s.x, s.y, s.z]; };
	const A = pos(a), B = pos(b);
	return Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]) * KM_PER_AU;
}
export const lightMinutes = (km: number) => (km / KM_PER_AU) * LIGHT_S_PER_AU / 60;

export interface Hohmann { days: number; dvDepartKmS: number; dvArriveKmS: number; dvTotalKmS: number; /** angle (deg) the target must lead the origin at departure */ leadDeg: number }
/** Hohmann transfer between circular coplanar orbits of radii r1, r2 (AU) around the Sun. */
export function hohmann(r1: number, r2: number): Hohmann {
	const a = (r1 + r2) / 2, days = Math.PI * Math.sqrt((a ** 3) / MU_SUN_AU3_DAY2);
	const v1 = AU_KM_S * Math.sqrt(1 / r1), v2 = AU_KM_S * Math.sqrt(1 / r2);
	const vt1 = AU_KM_S * Math.sqrt(2 * r2 / (r1 * (r1 + r2))), vt2 = AU_KM_S * Math.sqrt(2 * r1 / (r2 * (r1 + r2)));
	const dv1 = Math.abs(vt1 - v1), dv2 = Math.abs(v2 - vt2);
	const tDays = days, nTarget = 360 / (365.25 * Math.pow(r2, 1.5)); // target's mean motion, deg/day
	return { days, dvDepartKmS: dv1, dvArriveKmS: dv2, dvTotalKmS: dv1 + dv2, leadDeg: ((180 - nTarget * tDays) % 360 + 360) % 360 };
}

/** Launch-window quality 0…1 on `jd` from `origin` to `target` (outer or inner planet): 1 at the ideal phase angle, 0 when 90°+ off. */
export function windowQuality(origin: PlanetId, target: PlanetId, jd: number): number {
	const st = planetStates(jd); if (!st) return 0;
	const o = st.find((p) => p.id === origin)!, t = st.find((p) => p.id === target)!;
	let phase = (Math.atan2(t.y, t.x) - Math.atan2(o.y, o.x)) * 180 / Math.PI; phase = ((phase % 360) + 360) % 360;
	const ideal = hohmann(planetA(origin), planetA(target)).leadDeg;
	let err = Math.abs(phase - ideal); if (err > 180) err = 360 - err;
	return Math.max(0, 1 - err / 90);
}

export interface Transfer { from: Body; to: Body; distanceKm: number; lightMin: number; tripDays: number; dvKmS: number; fuelUnits: number; windowQuality: number; playMinutes: number; payout: number; dust?: number }
const FUEL_PER_KMS = 55; // fuel units per km/s of delta-v for a standard hauler
/** A priced transfer for the game: Moon runs and planet-to-planet runs, on the real geometry of `jd`. */
export function transfer(from: Body, to: Body, jd: number): Transfer {
	const km = distanceKm(from, to, jd);
	if (from === 'Moon' || to === 'Moon') {
		const days = 3.2, dv = 3.9; // trans-lunar injection + capture, low-orbit to low-orbit ≈ 3.9 km/s
		const playMinutes = 14, fuel = dv * FUEL_PER_KMS;
		return { from, to, distanceKm: km, lightMin: lightMinutes(km), tripDays: days, dvKmS: dv, fuelUnits: Math.round(fuel), windowQuality: 1, playMinutes, payout: Math.round(CLASS_RATE.cargo * playMinutes + fuel * 1.5) };
	}
	const h = hohmann(planetA(from as PlanetId), planetA(to as PlanetId)), wq = windowQuality(from as PlanetId, to as PlanetId, jd);
	const playMinutes = Math.round(18 + h.days / 12); // warp compresses the cruise; longer trips take a few more minutes
	const fuel = h.dvTotalKmS * FUEL_PER_KMS * (1.6 - 0.6 * wq); // off-window departures burn extra
	return { from, to, distanceKm: km, lightMin: lightMinutes(km), tripDays: Math.round(h.days), dvKmS: h.dvTotalKmS, fuelUnits: Math.round(fuel), windowQuality: wq, playMinutes,
		payout: Math.round((CLASS_RATE.cargo * playMinutes + fuel * 1.5) * (1 + 0.15 * wq)), dust: to === 'Mars' ? dustLevel(jd + h.days) : undefined };
}
