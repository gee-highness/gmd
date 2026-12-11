// src/lib/fly/game/missions.ts
// Seeded mission generator + job boards. Classes (docs/fly/13-world-game-plan.md §13), planet-surface jobs (possible, but gravity makes
// them cost more fuel per km than orbit hops), payout tuned so every class earns a similar credits/min (exploit band ≤ 25 %), and the
// progression targets (§14): 5,000 cr start, 30k @45 min, hauler @~3 h, 2M @~12 h, 25M @~45 h.
import { hash01 } from '../earth/future/styles';
import { COMMODITIES, commodity } from './economy';
import { type FactionId } from './factions';

export type MissionClass = 'cargo' | 'surface' | 'satellite' | 'construction' | 'rescue' | 'salvage' | 'security' | 'crime' | 'tourism' | 'exploration';
export const CLASS_FACTION: Record<MissionClass, FactionId> = { cargo: 'guild', surface: 'haulers', satellite: 'helios', construction: 'combine', rescue: 'authority', salvage: 'combine', security: 'authority', crime: 'syndicate', tourism: 'haulers', exploration: 'helios' };
/** Target income per minute of play by class (credits/min at "typical" skill); crime pays more per minute but carries risk (heat + fines). */
export const CLASS_RATE: Record<MissionClass, number> = { cargo: 600, surface: 560, satellite: 620, construction: 640, rescue: 600, salvage: 650, security: 610, crime: 700, tourism: 540, exploration: 600 };

export interface Mission { id: string; class: MissionClass; title: string; from: string; to: string; cargo?: { id: string; qty: number }; distanceKm: number; minutes: number; payout: number; fuelUnits: number; faction: FactionId; minRep: number; legal: boolean; seed: number }

/** Gravity by body (m/s²). Surface-to-surface hops cost fuel ∝ g × distance; orbit hops depend on Δv, much cheaper per km at long range. */
export const GRAVITY = { earth: 9.81, moon: 1.62, mars: 3.71 } as const;
/** Fuel units for a trip: surface hops fly in gravity the whole way (g·km); orbital hops pay a fixed launch cost then coast. */
export function fuelCost(distanceKm: number, mode: 'surface' | 'orbit', body: keyof typeof GRAVITY = 'earth'): number {
	return mode === 'surface' ? 0.6 * GRAVITY[body] * distanceKm / 10 : 40 + 0.004 * distanceKm;
}
const FUEL_PRICE = 1.5; // credits per fuel unit

const TITLES: Record<MissionClass, string[]> = {
	cargo: ['Haul {c} to {to}', 'Rush {c}: {from} → {to}'], surface: ['Ground run: {c} to {to}', 'Surface freight to {to}'], satellite: ['Deploy a satellite over {to}', 'Refuel a relay near {to}'],
	construction: ['Weld trusses at {to}', 'Align the mass driver at {to}'], rescue: ['Medevac to {to}', 'Search and rescue near {to}'], salvage: ['Salvage a derelict near {to}', 'Recover a black box at {to}'],
	security: ['Patrol {to}', 'Escort a convoy to {to}'], crime: ['Quiet delivery to {to}', 'Intercept a courier near {to}'], tourism: ['Sightseeing tour from {from}', 'Scenic flight to {to}'], exploration: ['Survey {to}', 'Place a beacon at {to}'],
};

/** All mission classes in the order the generator cycles. */
/** 'city-sao-paulo-dock' → 'Sao Paulo' for display. */
export const prettyPlace = (id: string) => id.replace(/^city-|-dock(-\d)?$/g, '').split('-').map((w) => w[0]?.toUpperCase() + w.slice(1)).join(' ');
export const CLASSES = Object.keys(CLASS_RATE) as MissionClass[];

/** The deterministic job board for a place on a given game day: same inputs → same jobs. */
export function generateJobs(boardId: string, places: { id: string; distanceKm: number }[], day: number, count = 8): Mission[] {
	const base = [...boardId].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) ^ Math.imul(day, 2654435761);
	const out: Mission[] = [];
	for (let i = 0; i < count; i++) {
		const seed = (base + i * 7919) | 0, r = (k: number) => hash01(seed * 31 + k);
		const cls = CLASSES[Math.floor(r(1) * CLASSES.length)], dest = places[Math.floor(r(2) * places.length)];
		if (!dest || dest.id === boardId) continue;
		const mode = cls === 'surface' ? 'surface' : 'orbit', dist = dest.distanceKm;
		const minutes = Math.max(4, Math.round(dist / 800 + 6 + r(3) * 6));
		const cargoable = cls === 'cargo' || cls === 'surface' || cls === 'crime';
		const legalPool = COMMODITIES.filter((c) => (cls === 'crime' ? c.legality !== 'legal' : c.legality === 'legal'));
		const c = cargoable ? legalPool[Math.floor(r(4) * legalPool.length)] : undefined;
		const fuel = fuelCost(dist, mode);
		// Payout covers the fuel plus the class's target rate for the time it takes, with ±8% seeded variation.
		const payout = Math.round((CLASS_RATE[cls] * minutes + fuel * FUEL_PRICE) * (0.92 + 0.16 * r(5)));
		out.push({ id: `${boardId}:${day}:${i}`, class: cls, title: TITLES[cls][Math.floor(r(6) * TITLES[cls].length)].replace('{c}', c?.name ?? 'cargo').replace('{to}', prettyPlace(dest.id)).replace('{from}', prettyPlace(boardId)), from: boardId, to: dest.id,
			cargo: c ? { id: c.id, qty: Math.max(1, Math.round(5 + r(7) * 40)) } : undefined, distanceKm: dist, minutes, payout, fuelUnits: Math.round(fuel), faction: CLASS_FACTION[cls], minRep: cls === 'security' || cls === 'crime' ? 10 : 0, legal: cls !== 'crime', seed });
	}
	return out;
}
/** Net credits per minute of a mission (payout minus the fuel it burns). */
export const ratePerMinute = (m: Mission) => (m.payout - m.fuelUnits * FUEL_PRICE) / m.minutes;
export { commodity };

// ---- Progression (§14) ----
export const START_CREDITS = 5000;
/** Targets the balance harness must hit: [elapsed minutes of play, credits owned by a typical player]. */
export const PROGRESSION_TARGETS: [number, number][] = [[45, 30_000], [180, 400_000], [720, 2_000_000], [2700, 25_000_000]];
/** Income per minute of a typical player after `minutes` of play: grows as better ships/rigs unlock (piecewise log-linear through the targets). */
export function typicalIncomePerMin(minutes: number): number {
	const pts: [number, number][] = [[0, 0], ...PROGRESSION_TARGETS];
	for (let i = 1; i < pts.length; i++) if (minutes <= pts[i][0]) return (pts[i][1] - pts[i - 1][1]) / (pts[i][0] - pts[i - 1][0]);
	return 0;
}
/** Wealth after `minutes` of play for the typical player (start credits + integral of income). */
export function typicalWealth(minutes: number): number { let w = START_CREDITS, t = 0; while (t < minutes) { const dt = Math.min(1, minutes - t); w += typicalIncomePerMin(t) * dt; t += dt; } return w; }
