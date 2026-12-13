// src/lib/fly/sim/scoop.ts
// Fuel scooping (Elite-style): skim a gas giant's upper atmosphere and the intake gathers hydrogen. Intake ∝ density × speed × scoop area; the same
// airflow heats the ship, so you scoop in a thin band: too high gathers nothing, too low cooks you (and drags you down). The flow is scaled by
// SCOOP_GAME so a pass takes a minute, not a week.
import { airDensity, type BodyId, bodyById } from '../worlds/bodies';
import { rosterById } from '../ships/roster';
export const SCOOP_GAME = 1500;
export const SCOOP_BODIES: BodyId[] = ['Jupiter', 'Saturn', 'Uranus', 'Neptune'];
/** Intake area m²: dedicated scoop ships collect far more than a fitted hose. */
export function scoopArea(shipId: string): number {
	if (shipId === 'gleaner') return 60; const s = rosterById(shipId); if (!s) return 2; if (shipId === 'tanker' || shipId === 'pump') return 14; return 1.5 + 1.5 * (s.slots.tool ?? 0);
}
export interface ScoopState { kgPerS: number; heatPerS: number; inBand: boolean; note: string }
const RHO_MIN = 1e-8, RHO_MAX = 3e-4;
export function scoop(body: BodyId, altM: number, speed: number, shipId: string, cooler: number): ScoopState {
	if (!SCOOP_BODIES.includes(body)) return { kgPerS: 0, heatPerS: 0, inBand: false, note: 'Nothing to scoop here' };
	const rho = airDensity(bodyById(body), Math.max(0, altM));
	if (rho < RHO_MIN) return { kgPerS: 0, heatPerS: 0, inBand: false, note: 'Too high: descend into the upper atmosphere' };
	const flow = rho * speed, kg = flow * scoopArea(shipId) * SCOOP_GAME, heat = Math.max(0, (flow * speed * 1e-3) / (1 + 0.5 * cooler)) * 0.0004;
	if (rho > RHO_MAX) return { kgPerS: kg * 0.3, heatPerS: heat * 4, inBand: false, note: 'Too deep: climb out before you burn up' };
	return { kgPerS: kg, heatPerS: heat, inBand: true, note: 'Scooping' };
}
