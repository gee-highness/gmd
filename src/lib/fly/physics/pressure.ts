// src/lib/fly/physics/pressure.ts
// Cabin pressure: a hull breach vents through an orifice (choked flow while p > 1.9 p_out). Time to danger, suit timers, and objects flung out through the hole.
export interface Cabin { volume: number; pressure: number; temperature: number; /** breach area m² */ hole: number }
const R_AIR = 287.05, GAMMA = 1.4;
/** Mass flow (kg/s) through an orifice of area A, Cd 0.62, from cabin (p, T) to outside pressure pOut. */
export function massFlow(p: number, T: number, A: number, pOut: number, cd = 0.62): number {
	if (p <= pOut || A <= 0) return 0; const r = pOut / p, crit = Math.pow(2 / (GAMMA + 1), GAMMA / (GAMMA - 1));
	if (r <= crit) return cd * A * p * Math.sqrt(GAMMA / (R_AIR * T)) * Math.pow(2 / (GAMMA + 1), (GAMMA + 1) / (2 * (GAMMA - 1)));
	return cd * A * p * Math.sqrt((2 * GAMMA) / ((GAMMA - 1) * R_AIR * T) * (Math.pow(r, 2 / GAMMA) - Math.pow(r, (GAMMA + 1) / GAMMA)));
}
/** Isentropic blow-down step. */
export function stepCabin(c: Cabin, pOut: number, dt: number): Cabin { const m = (c.pressure * c.volume) / (R_AIR * c.temperature); const dm = Math.min(m, massFlow(c.pressure, c.temperature, c.hole, pOut) * dt); const m2 = m - dm; const p2 = Math.max(pOut, c.pressure * Math.pow(m2 / m, GAMMA)); if (!(m > 0) || !(c.pressure > 0)) return { ...c, pressure: Math.max(0, pOut) }; return { ...c, pressure: p2, temperature: Math.max(120, c.temperature * Math.pow(p2 / c.pressure, (GAMMA - 1) / GAMMA)) }; } // floors keep a vented cabin from reaching 0 K and then NaN
/** Time (s) until the cabin falls under `pMin` (Pa), by stepping; Infinity if it never does. */
export function timeToPressure(c: Cabin, pOut: number, pMin: number, dt = 0.05, max = 3600): number { let x = c, t = 0; while (x.pressure > pMin && t < max) { x = stepCabin(x, pOut, dt); t += dt; if (x.pressure <= pOut + 1) return x.pressure <= pMin ? t : Infinity; } return t >= max ? Infinity : t; }
/** Useful consciousness: roughly 15 s at near-vacuum, minutes above 8 kPa, unlimited above 60 kPa. Suit gives its own time when worn. */
export const consciousness = (p: number) => (p > 60e3 ? Infinity : p > 20e3 ? 600 : p > 8e3 ? 120 : 15);
/** Pressure force on a loose object of cross-section A near the hole (N): (p - pOut) A, which flings small objects out. */
export const holeForce = (p: number, pOut: number, A: number) => Math.max(0, p - pOut) * A;
