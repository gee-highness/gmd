// What hostile ships decide to do: close in, flank, fall back when hurt, call for help.
export type Tactic = 'approach' | 'flank' | 'retreat' | 'hold' | 'callBackup';
export interface TacticIn { hullFrac: number; rangeM: number; weaponRangeM: number; alliesNear: number; callsMade: number; t: number; id: number }

/** One decision for this moment. Hurt ships fall back, lone ships call help once, healthy pairs split to flank. */
export function decide(i: TacticIn): Tactic {
	if (i.hullFrac < 0.25) return 'retreat';
	if (i.hullFrac < 0.5 && i.alliesNear === 0 && i.callsMade === 0) return 'callBackup';
	if (i.rangeM > i.weaponRangeM * 1.5) return 'approach';
	if (i.alliesNear >= 1 && (Math.floor(i.t / 8) + i.id) % 2 === 0) return 'flank';
	return i.rangeM > i.weaponRangeM * 0.6 ? 'approach' : 'hold';
}
/** Unit offset direction to steer to flank: perpendicular to the line to the target, side chosen by id. */
export function flankDir(toTarget: [number, number, number], id: number): [number, number, number] {
	const [x, y, z] = toTarget, m = Math.hypot(x, y, z) || 1, s = id % 2 ? 1 : -1; return [(-z / m) * s, 0, (x / m) * s];
}
/** A capital ship's parts, each with its own health: you shoot the engines to stop it and the turrets to quieten it. */
export interface Subsystem { name: 'engines' | 'turrets' | 'reactor' | 'bridge'; hp: number; max: number }
export const capitalParts = (hull: number): Subsystem[] => [{ name: 'engines', hp: hull * 0.2, max: hull * 0.2 }, { name: 'turrets', hp: hull * 0.25, max: hull * 0.25 }, { name: 'bridge', hp: hull * 0.15, max: hull * 0.15 }, { name: 'reactor', hp: hull * 0.4, max: hull * 0.4 }];
export function damagePart(parts: Subsystem[], name: Subsystem['name'], dmg: number): { disabled: boolean; destroyed: boolean } {
	const p = parts.find((x) => x.name === name); if (p) p.hp = Math.max(0, p.hp - dmg);
	const reactor = parts.find((x) => x.name === 'reactor'); return { disabled: !!p && p.hp === 0, destroyed: !!reactor && reactor.hp === 0 };
}
