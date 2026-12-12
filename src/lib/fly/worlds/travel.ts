// src/lib/fly/worlds/travel.ts
// Surface-to-surface travel between ANY two bodies, composed from the real engine data: ascent Δv from the origin, a Hohmann leg between their parent
// planets (real positions and launch window from game/transfers.ts), and a landing burn reduced by aerobraking where there is air.
import { type Transfer, gameJd, hohmann, lightMinutes, transfer, windowQuality } from '../game/transfers';
import { type BodyId, type HelioId, ascentDv, bodyById } from './bodies';
import { PLANETS, type PlanetId } from '../../astro/planets';
import { CLASS_RATE } from '../game/missions';

const planetOf = (id: BodyId): HelioId => (bodyById(id).parent ?? id) as HelioId;
const semiMajorAu = (id: HelioId) => (id === 'Pluto' ? 39.48 : PLANETS.find((p) => p.id === id)!.a);
/** Fraction of the landing Δv a ship still has to burn: airless 1, thin air (<1 kPa) 0.85, Mars-like 0.7, thick air 0.35. */
export const landingFactor = (id: BodyId) => { const p = bodyById(id).pressurePa; return p < 1 ? 1 : p < 1000 ? 0.85 : p < 20_000 ? 0.7 : 0.35; };

export interface Trip { from: BodyId; to: BodyId; legs: string[]; dvKmS: number; days: number; fuelUnits: number; playMinutes: number; payout: number; windowQuality: number; error?: string; light?: Transfer }
const FUEL_PER_KMS = 55;
/** Plan a trip surface → surface (or surface → orbit of a giant) on game day `day`. Giants can be visited in orbit only: landing there is refused. */
export function planTrip(from: BodyId, to: BodyId, day: number): Trip {
	const a = bodyById(from), b = bodyById(to), jd = gameJd(day), legs: string[] = [];
	const bad = (error: string): Trip => ({ from, to, legs, dvKmS: 0, days: 0, fuelUnits: 0, playMinutes: 0, payout: 0, windowQuality: 0, error });
	if (from === to) return bad('You are already there');
	if (!b.landable) return bad(`${b.name} has no surface: choose a moon or an orbital platform`);
	let dv = a.landable ? ascentDv(a) / 1000 : 0, days = 0, wq = 1, play = 8, light: Transfer | undefined;
	if (a.landable) legs.push(`Ascent from ${a.name} ${(ascentDv(a) / 1000).toFixed(1)} km/s`);
	const pa = planetOf(from), pb = planetOf(to);
	if (pa === pb) { // same planet system: parent ↔ moon or moon ↔ moon
		const local = from === pa || to === pb ? 3.9 : 2.6; dv += local; days += 3; legs.push(`Local transfer ${local.toFixed(1)} km/s`);
	} else {
		if (pa === 'Pluto' || pb === 'Pluto') { // Pluto is not in the /stars planet table: price its Hohmann leg from its mean distance (launch window is not modelled)
			const h = hohmann(semiMajorAu(pa), semiMajorAu(pb)), fuel = h.dvTotalKmS * FUEL_PER_KMS * 1.2, playMinutes = Math.round(18 + h.days / 12);
			light = { from: pa as never, to: pb as never, distanceKm: Math.abs(semiMajorAu(pa) - semiMajorAu(pb)) * 1.496e8, lightMin: lightMinutes(Math.abs(semiMajorAu(pa) - semiMajorAu(pb)) * 1.496e8), tripDays: Math.round(h.days), dvKmS: h.dvTotalKmS, fuelUnits: Math.round(fuel), windowQuality: 0.8, playMinutes, payout: Math.round(CLASS_RATE.cargo * playMinutes + fuel * 1.5) };
			wq = 0.8;
		} else { light = transfer(pa as PlanetId, pb as PlanetId, jd); wq = windowQuality(pa as PlanetId, pb as PlanetId, jd); }
		dv += light.dvKmS; days += light.tripDays; play += light.playMinutes; legs.push(`${pa} → ${pb} Hohmann ${light.dvKmS.toFixed(1)} km/s, ${light.tripDays} days, window ${Math.round(wq * 100)}%`);
		if (a.parent) { dv += 1.2; legs.push('Escape from the moon system 1.2 km/s'); } if (b.parent) { dv += 1.2; legs.push('Capture into the moon system 1.2 km/s'); }
	}
	const land = ascentDv(b) / 1000 * landingFactor(to); dv += land; legs.push(`Landing burn ${land.toFixed(1)} km/s${landingFactor(to) < 1 ? ' (aerobraking helps)' : ''}`);
	const fuel = dv * FUEL_PER_KMS * (1.6 - 0.6 * wq);
	return { from, to, legs, dvKmS: dv, days: Math.round(days), fuelUnits: Math.round(fuel), playMinutes: Math.round(play), payout: Math.round(CLASS_RATE.cargo * play * (1 + 0.15 * wq) + fuel * 1.5), windowQuality: wq, light };
}
