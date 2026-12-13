// src/lib/fly/ship/systems.ts
// Ship systems: power pips, heat, quadrant shields, hull and component damage (docs/fly/15-16). Pure and deterministic; the scene just calls `stepSystems`.
import type { RosterShip } from '../ships/roster';
export type Quad = 'front' | 'back' | 'left' | 'right';
export interface Systems { heat: number; shield: Record<Quad, number>; shieldMax: number; hull: number; engineDamage: number; scannerDamage: number; overheated: boolean; shieldDown: number }
export const newSystems = (s: RosterShip): Systems => { const m = (s.slots.shield ?? 0) * 100 * (1 + s.size); return { heat: 0, shield: { front: m, back: m, left: m, right: m }, shieldMax: m, hull: 1, engineDamage: 0, scannerDamage: 0, overheated: false, shieldDown: 0 }; };
/** Power pips (engines, systems, shields) 0-4 each. */
export type Pips = [number, number, number];
/** Heat per second from throttle and engine pips, minus cooling from coolers and the systems pips. */
export function stepSystems(sys: Systems, s: RosterShip, pips: Pips, throttle: number, dt: number): Systems {
	throttle = Number.isFinite(throttle) ? Math.max(0, Math.min(1.5, throttle)) : 0; dt = Number.isFinite(dt) && dt > 0 ? dt : 0; if (!Number.isFinite(sys.heat)) sys = { ...sys, heat: 0 }; // one bad number must never poison the ship for good
	if (dt > 0.5) { const n = Math.min(60, Math.ceil(dt / 0.5)); let o = sys; for (let i = 0; i < n; i++) o = stepSystems(o, s, pips, throttle, dt / n); return o; } // big steps (time warp, tests) are integrated in slices so they stay stable
	const out: Systems = { ...sys, shield: { ...sys.shield } };
	const gen = 0.05 * (0.05 + throttle) * (0.6 + 0.2 * pips[0]) + 0.01 * pips[1] + 0.01 * pips[2];
	const cool = (0.03 * (s.slots.cooler ?? 0) + 0.075) * (0.6 + 0.2 * pips[1]); // radiators: a sustained full burn settles below 1 at default power, so only extra load overheats you
	out.heat = Math.max(0, Math.min(1.2, sys.heat + (gen - cool * (0.4 + sys.heat)) * dt));
	if (out.heat >= 1 && !out.overheated) out.overheated = true; if (out.overheated && out.heat < 0.6) out.overheated = false;
	const regen = out.shieldMax * 0.02 * (0.4 + 0.3 * pips[2]) * (out.overheated ? 0.3 : 1) * (sys.shieldDown > 0 ? 0 : 1);
	for (const q of ['front', 'back', 'left', 'right'] as Quad[]) out.shield[q] = Math.min(out.shieldMax, out.shield[q] + regen * dt);
	out.shieldDown = Math.max(0, sys.shieldDown - dt);
	if (out.heat > 1) out.hull = Math.max(0, out.hull - 0.01 * (out.heat - 1) * Math.min(dt, 1)); // slow, survivable damage; you get minutes to react, never seconds
	return out;
}
/** Damage from a hit on a quadrant: shield absorbs first (and goes down for 3 s if broken), the rest hits hull; heavy hull damage wears components. */
export function hit(sys: Systems, quad: Quad, dmg: number, hullPoints = 1000): Systems {
	const out: Systems = { ...sys, shield: { ...sys.shield } }; const absorbed = Math.min(out.shield[quad], dmg); out.shield[quad] -= absorbed; const rest = dmg - absorbed;
	if (out.shield[quad] <= 0 && absorbed > 0) out.shieldDown = 3;
	if (rest > 0) { out.hull = Math.max(0, out.hull - rest / hullPoints); out.engineDamage = Math.min(1, out.engineDamage + rest / hullPoints * 0.6); out.scannerDamage = Math.min(1, out.scannerDamage + rest / hullPoints * 0.4); }
	return out;
}
/** Which quadrant a hit from direction `d` (ship frame, +z nose, +x right) lands on. */
export function quadOf(d: [number, number, number]): Quad { return Math.abs(d[2]) >= Math.abs(d[0]) ? (d[2] >= 0 ? 'front' : 'back') : (d[0] >= 0 ? 'right' : 'left'); }
export const engineFactor = (sys: Systems) => (sys.overheated ? 0.5 : 1) * (1 - 0.7 * sys.engineDamage);
export const repair = (sys: Systems): Systems => ({ ...sys, hull: 1, engineDamage: 0, scannerDamage: 0, heat: 0, overheated: false });
