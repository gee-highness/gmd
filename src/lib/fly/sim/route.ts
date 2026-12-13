// src/lib/fly/sim/route.ts
// Route plotter (Elite galaxy-map style, for a solar system): pick several worlds, get each leg's Δv, travel time and fuel burn from the real orbit radii at the
// date, whether the tanks cover it, and where you must stop to refuel. Estimates are patched-conic Hohmann transfers plus capture/escape burns at the ends.
import { type BodyId, bodyById } from '../worlds/bodies';
import { SUN_MU, muOf, norm, radiusOf, relState, helioPos } from '../worlds/frames';
import { G0 } from './spaceflight';
export interface RouteShip { ispS: number; dryKg: number; fuelKg: number; /** m/s² at full tanks: a torch-class ship (≥ 0.05) flies brachistochrone, others Hohmann */ accel?: number }
export interface Leg { from: BodyId; to: BodyId; dv: number; days: number; fuelKg: number; ok: boolean; note: string }
export interface RoutePlan { legs: Leg[]; totalDv: number; totalDays: number; feasible: boolean; refuelAt: BodyId[] }
const rootOf = (b: BodyId): BodyId => (bodyById(b).parent ?? b) as BodyId;
const parkR = (b: BodyId) => radiusOf(b) * 1.15 + 100_000;
/** Hohmann between two circular orbits about mu: [Δv total, seconds]. */
export function hohmann(mu: number, r1: number, r2: number): [number, number] {
	const a = (r1 + r2) / 2, v1 = Math.sqrt(mu / r1), v2 = Math.sqrt(mu / r2), va = Math.sqrt(mu * (2 / r1 - 1 / a)), vb = Math.sqrt(mu * (2 / r2 - 1 / a));
	return [Math.abs(va - v1) + Math.abs(v2 - vb), Math.PI * Math.sqrt(a ** 3 / mu)];
}
/** Burn from a circular parking orbit at rp to a hyperbolic excess speed vinf (or the reverse for capture). */
export const hyperbolicBurn = (mu: number, rp: number, vinf: number) => Math.sqrt(vinf * vinf + (2 * mu) / rp) - Math.sqrt(mu / rp);
const orbitRadius = (b: BodyId, jd: number) => (bodyById(b).parent ? norm(relState(b, bodyById(b).parent as BodyId, jd).pos) : norm(helioPos(b, jd)));
/** Δv (m/s) and time (s) between two worlds. Same system: transfer in the parent's frame. Different systems: Hohmann about the Sun plus escape and capture. */
/** Straight-line distance (m) between two worlds' systems at the date, for brachistochrone timing. */
export function separation(from: BodyId, to: BodyId, jd: number): number { const a = helioPos(from, jd), b = helioPos(to, jd); return Math.max(1e6, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])); }
export function transfer(from: BodyId, to: BodyId, jd: number): [number, number] {
	if (from === to) return [0, 0];
	const rf = rootOf(from), rt = rootOf(to);
	if (rf === rt) { // moon <-> planet <-> moon in one system
		const mu = muOf(rf), r1 = from === rf ? parkR(rf) : orbitRadius(from, jd), r2 = to === rt ? parkR(rt) : orbitRadius(to, jd), [dv, t] = hohmann(mu, r1, r2);
		return [dv, t];
	}
	const r1 = norm(helioPos(rf, jd)), r2 = norm(helioPos(rt, jd)), [dvh, th] = hohmann(SUN_MU, r1, r2);
	const a = (r1 + r2) / 2, vinf1 = Math.abs(Math.sqrt(SUN_MU * (2 / r1 - 1 / a)) - Math.sqrt(SUN_MU / r1)), vinf2 = Math.abs(Math.sqrt(SUN_MU / r2) - Math.sqrt(SUN_MU * (2 / r2 - 1 / a)));
	void dvh; let dv = hyperbolicBurn(muOf(rf), parkR(rf), vinf1) + hyperbolicBurn(muOf(rt), parkR(rt), vinf2), t = th;
	if (from !== rf) { const [d, tt] = transfer(from, rf, jd); dv += d; t += tt; }
	if (to !== rt) { const [d, tt] = transfer(rt, to, jd); dv += d; t += tt; }
	return [dv, t];
}
/** Plan a route through `stops` (the first is the start). Fuel is replenished at every stop (stations at each world), so each leg is judged from full tanks. */
export function planRoute(stops: BodyId[], jd: number, ship: RouteShip): RoutePlan {
	const legs: Leg[] = [], ve = ship.ispS * G0, full = ship.dryKg + ship.fuelKg, budget = ve * Math.log(full / ship.dryKg); let t = jd;
	for (let i = 0; i + 1 < stops.length; i++) {
		let [dv, sec] = transfer(stops[i], stops[i + 1], t); const accel = ship.accel ?? 0; if (accel >= 0.05) { sec = 2 * Math.sqrt(separation(stops[i], stops[i + 1], t) / accel); dv = accel * sec; }
		const fuel = ship.dryKg * (Math.exp(dv / ve) - 1), ok = dv <= budget;
		legs.push({ from: stops[i], to: stops[i + 1], dv, days: sec / 86400, fuelKg: fuel, ok, note: ok ? (fuel > ship.fuelKg * 0.8 ? 'tanks nearly empty on arrival' : 'ok') : `needs ${(dv / 1000).toFixed(1)} km/s, tanks give ${(budget / 1000).toFixed(1)}` });
		t += sec / 86400;
	}
	return { legs, totalDv: legs.reduce((a, l) => a + l.dv, 0), totalDays: legs.reduce((a, l) => a + l.days, 0), feasible: legs.every((l) => l.ok), refuelAt: stops.slice(1, -1) };
}
