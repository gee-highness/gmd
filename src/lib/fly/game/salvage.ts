// src/lib/fly/game/salvage.ts
// Debris salvage and removal: match velocity with a piece of debris, close to grapple range and take it with a tool arm. Pays scrap value by kind and mass, a
// little science for rocket bodies and dead satellites (what failed and why), and counts toward "clear the orbit" contracts. Removed pieces stay removed.
import type { DebrisKind } from '../worlds/debris';
export const GRAPPLE_RANGE = 120;      // m, plus half the object's size
export const GRAPPLE_MAX_REL = 4;      // m/s relative speed
export interface Grapple { ok: boolean; reason: string }
/** `tools` = number of tool slots on the ship (arm / tractor / net). */
export function canGrapple(rangeM: number, sizeM: number, relSpeed: number, tools: number, kind: DebrisKind): Grapple {
	if (kind === 'paint-fleck') return { ok: false, reason: 'Too small to grapple' }; if (tools < 1) return { ok: false, reason: 'No tool arm fitted' };
	if (rangeM > GRAPPLE_RANGE + sizeM / 2) return { ok: false, reason: `Out of reach (${Math.round(rangeM)} m)` }; if (relSpeed > GRAPPLE_MAX_REL) return { ok: false, reason: `Closing too fast (${relSpeed.toFixed(1)} m/s)` };
	return { ok: true, reason: 'Grapple' };
}
export const scrapValue = (kind: DebrisKind, massKg: number) => kind === 'rocket-body' ? Math.round(1800 + massKg * 0.4) : kind === 'defunct-satellite' ? Math.round(1200 + massKg * 0.6) : kind === 'fragment' ? Math.round(80 + massKg * 25) : 0;
export const scienceValue = (kind: DebrisKind) => (kind === 'rocket-body' ? 3 : kind === 'defunct-satellite' ? 4 : 0);
export interface SalvageLog { removed: number[]; total: number }
export const newSalvage = (): SalvageLog => ({ removed: [], total: 0 });
export function take(log: SalvageLog, id: number, kind: DebrisKind, massKg: number): { credits: number; science: number } | null {
	if (log.removed.includes(id)) return null; log.removed.push(id); log.total++; return { credits: scrapValue(kind, massKg), science: scienceValue(kind) };
}
