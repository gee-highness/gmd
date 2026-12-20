// Fires and leaks: heavy hits can start them, each does its own harm over time, and the crew (or cutting cabin air) deals with them.
export interface Hazards { fire: number; leak: number; cabinKpa: number }
export const newHazards = (): Hazards => ({ fire: 0, leak: 0, cabinKpa: 101 });
const clamp = (v: number) => Math.max(0, Math.min(1, v));
/** A hit that got through to the hull. `roll` is a 0..1 random number, so the sim stays deterministic when the caller's is. */
export function damageHazards(h: Hazards, hullLost: number, roll: number): Hazards {
	if (!(hullLost > 0.02)) return h;
	const size = clamp(hullLost * 3);
	return roll < 0.35 ? { ...h, fire: clamp(h.fire + size) } : roll < 0.7 ? { ...h, leak: clamp(h.leak + size) } : h;
}
/** Advance `dt` seconds. `vent` dumps the air (kills fire at once); `repair` is crew effort 0..1. Returns hull lost this step. */
export function stepHazards(h: Hazards, dt: number, repair = 0.25, vent = false): { h: Hazards; hullLost: number } {
	if (!(dt > 0)) return { h, hullLost: 0 };
	const air = h.cabinKpa / 101;
	const fire = clamp(vent || air < 0.2 ? h.fire - dt * 0.5 : h.fire + (h.fire > 0 ? (0.01 - repair * 0.13) * dt : 0));
	const leak = clamp(h.leak - (h.leak > 0 ? repair * 0.04 * dt : 0));
	const cabinKpa = Math.max(0, Math.min(101, h.cabinKpa - (leak * 1.5 + (vent ? 25 : 0)) * dt + (leak === 0 && !vent ? 4 * dt : 0)));
	return { h: { fire, leak, cabinKpa }, hullLost: h.fire * 0.004 * dt };
}
export const hazardText = (h: Hazards): string => [h.fire > 0 ? `FIRE ${Math.ceil(h.fire * 100)}%` : '', h.leak > 0 ? `LEAK ${Math.ceil(h.leak * 100)}%` : '', h.cabinKpa < 70 ? `CABIN ${Math.round(h.cabinKpa)} kPa` : ''].filter(Boolean).join(' · ');
