// Data validators for ships, commodities, missions, factions and sounds (docs/fly/TODO P0). Tiny and dependency-free: each returns a list of problems.
import { ROSTER } from './ships/roster';
export type Check = (v: unknown) => string[];
const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const isStr = (x: unknown): x is string => typeof x === 'string' && x.length > 0;
export function shape(name: string, fields: Record<string, (x: unknown) => boolean>): Check {
	return (v) => { if (!v || typeof v !== 'object') return [`${name}: not an object`]; const o = v as Record<string, unknown>; return Object.entries(fields).filter(([k, f]) => !f(o[k])).map(([k]) => `${name}.${k} invalid`); };
}
const pos = (x: unknown) => isNum(x) && x > 0, nonneg = (x: unknown) => isNum(x) && x >= 0;
export const checkShip = shape('ship', { id: isStr, name: isStr, career: isStr, role: isStr, size: (x) => isNum(x) && x >= 0 && x <= 4, crew: (x) => isNum(x) && x >= 1, cargoT: nonneg, mass: pos });
export const checkCommodity = shape('commodity', { id: isStr, name: isStr, basePrice: pos });
export const checkMission = shape('mission', { id: isStr, from: isStr, to: isStr, reward: pos });
export const checkFaction = shape('faction', { id: isStr, name: isStr });
export const checkSound = shape('sound', { id: isStr, gain: (x) => isNum(x) && x >= 0 && x <= 1 });
/** Validate a whole list; also catches duplicate ids. */
export function checkAll(list: unknown[], one: Check): string[] { const seen = new Set<string>(), out: string[] = []; list.forEach((v, i) => { out.push(...one(v).map((e) => `[${i}] ${e}`)); const id = (v as { id?: string })?.id; if (id) { if (seen.has(id)) out.push(`[${i}] duplicate id ${id}`); seen.add(id); } }); return out; }
export const checkRoster = () => checkAll(ROSTER, checkShip);
