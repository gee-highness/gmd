// src/lib/fly/game/science.ts
// Kerbal-style science, contracts and tech tree. Experiments pay science points by body and situation with diminishing returns; points unlock tech
// nodes (roster ships and equipment); contracts pay credits and reputation for orbiting, landing and reaching places. Pure data and rules, no UI.
import type { BodyId } from '../worlds/bodies';

export type Situation = 'landed' | 'flying-low' | 'space-low' | 'space-high';
export interface Experiment { id: string; name: string; /** points for the first run at multiplier 1 */ base: number; situations: Situation[]; /** share kept when transmitted instead of recovered */ transmit: number }
export const EXPERIMENTS: Experiment[] = [
	{ id: 'thermo', name: 'Thermometer', base: 6, situations: ['landed', 'flying-low', 'space-low', 'space-high'], transmit: 0.5 },
	{ id: 'baro', name: 'Barometer', base: 8, situations: ['landed', 'flying-low'], transmit: 0.5 },
	{ id: 'grav', name: 'Gravimeter', base: 12, situations: ['landed', 'space-low', 'space-high'], transmit: 0.6 },
	{ id: 'mag', name: 'Magnetometer', base: 14, situations: ['space-low', 'space-high'], transmit: 0.7 },
	{ id: 'seis', name: 'Seismometer', base: 20, situations: ['landed'], transmit: 0.4 },
	{ id: 'sample', name: 'Surface sample', base: 40, situations: ['landed'], transmit: 0 },
	{ id: 'spec', name: 'Spectrometer', base: 25, situations: ['space-low', 'space-high', 'flying-low'], transmit: 0.8 },
];
/** Body multipliers: harder-to-reach worlds pay more (Kerbin = 1 equivalent is Earth, 0.3). */
export const BODY_MULT: Partial<Record<BodyId, number>> = { Earth: 0.3, Moon: 1, Mars: 2.5, Mercury: 3, Venus: 3, Io: 5, Europa: 6, Ganymede: 5, Callisto: 5, Titan: 7, Jupiter: 6, Saturn: 8, Uranus: 9, Neptune: 10, Triton: 11, Pluto: 12, Charon: 12 };
const SIT_MULT: Record<Situation, number> = { landed: 1, 'flying-low': 0.7, 'space-low': 1.3, 'space-high': 1.6 };
export interface ScienceState { points: number; /** `${exp}|${body}|${situation}` -> number of times already run (each repeat pays half as much) */ done: Record<string, number>; unlocked: string[] }
export const newScience = (): ScienceState => ({ points: 0, done: {}, unlocked: ['t0'] });

/** Situation from altitude above the ground and whether the body has an atmosphere / where its sphere of influence's low space ends. */
export function situationOf(landed: boolean, agl: number, atmoTopM: number, lowSpaceM: number): Situation {
	if (landed) return 'landed'; if (agl < atmoTopM) return 'flying-low'; return agl < lowSpaceM ? 'space-low' : 'space-high';
}
export const valueOf = (e: Experiment, body: BodyId, sit: Situation) => e.base * (BODY_MULT[body] ?? 2) * SIT_MULT[sit];
/** Run an experiment: returns points gained (0 when unsuitable or exhausted). Repeats give half of what is left, as in KSP's diminishing returns. */
export function runExperiment(sc: ScienceState, expId: string, body: BodyId, sit: Situation, mode: 'recover' | 'transmit'): { gained: number; note: string } {
	const e = EXPERIMENTS.find((x) => x.id === expId); if (!e) return { gained: 0, note: 'Unknown experiment' };
	if (!e.situations.includes(sit)) return { gained: 0, note: `${e.name} cannot run ${sit.replace('-', ' ')}` };
	const key = `${e.id}|${body}|${sit}`, n = sc.done[key] ?? 0, share = mode === 'recover' ? 1 : e.transmit, f = 0.5 ** n;
	if (share <= 0) return { gained: 0, note: `${e.name}: must be recovered, not transmitted` };
	if (f < 0.05) return { gained: 0, note: `${e.name}: nothing new to learn here` };
	const gained = Math.round(valueOf(e, body, sit) * f * share * 10) / 10; sc.done[key] = n + 1; sc.points += gained; return { gained, note: `${e.name}: +${gained} science` };
}

export interface TechNode { id: string; name: string; cost: number; requires: string[]; /** roster ship ids this node unlocks */ ships: string[]; perks: string[] }
export const TECH: TechNode[] = [
	{ id: 't0', name: 'Basic rocketry', cost: 0, requires: [], ships: ['kestrel'], perks: ['Thermometer', 'Barometer'] },
	{ id: 't1', name: 'Orbital survey', cost: 30, requires: ['t0'], ships: [], perks: ['Gravimeter', 'Maneuver nodes'] },
	{ id: 't2', name: 'Surface science', cost: 90, requires: ['t1'], ships: ['miner'], perks: ['Seismometer', 'Surface sample'] },
	{ id: 't3', name: 'Heavy lift', cost: 250, requires: ['t2'], ships: ['hauler-ps4', 'tanker'], perks: ['Larger tanks'] },
	{ id: 't4', name: 'Deep space', cost: 600, requires: ['t3'], ships: ['frigate'], perks: ['Spectrometer', 'Outer-system contracts'] },
];
export const canUnlock = (sc: ScienceState, id: string) => { const n = TECH.find((t) => t.id === id); return !!n && !sc.unlocked.includes(id) && sc.points >= n.cost && n.requires.every((r) => sc.unlocked.includes(r)); };
export function unlock(sc: ScienceState, id: string): boolean { if (!canUnlock(sc, id)) return false; sc.points -= TECH.find((t) => t.id === id)!.cost; sc.unlocked.push(id); return true; }
export const shipsUnlocked = (sc: ScienceState) => new Set(TECH.filter((t) => sc.unlocked.includes(t.id)).flatMap((t) => t.ships));

export type ContractKind = 'orbit' | 'land' | 'altitude' | 'science' | 'dock' | 'salvage';
export interface Contract { id: string; kind: ContractKind; body: BodyId; title: string; /** altitude (m) or science points, where relevant */ goal: number; /** salvage count when accepted */ base?: number; credits: number; science: number; rep: number }
const PLACES: BodyId[] = ['Moon', 'Mars', 'Venus', 'Mercury', 'Europa', 'Titan', 'Pluto'];
/** Deterministic offer list for a day, widening to farther worlds as the tech tree grows. */
export function offers(seed: number, unlocked: string[]): Contract[] {
	const rnd = (i: number) => { const x = Math.sin(seed * 97.13 + i * 12.9898) * 43758.5453; return x - Math.floor(x); };
	const reach = Math.min(PLACES.length, 2 + unlocked.length * 1), out: Contract[] = [];
	for (let i = 0; i < 4; i++) {
		const body = PLACES[Math.floor(rnd(i) * reach)], mult = BODY_MULT[body] ?? 2, k = (['orbit', 'land', 'altitude', 'science'] as const)[Math.floor(rnd(i + 9) * 4)];
		const title = k === 'orbit' ? `Establish a stable orbit around ${body}` : k === 'land' ? `Land on ${body} and return safe` : k === 'altitude' ? `Reach ${Math.round(80 + rnd(i + 3) * 400)} km above ${body}` : `Gather ${Math.round(20 * mult)} science at ${body}`;
		out.push({ id: `c${seed}-${i}`, kind: k, body, title, goal: k === 'altitude' ? Math.round(80 + rnd(i + 3) * 400) * 1000 : k === 'science' ? Math.round(20 * mult) : 0, credits: Math.round(3000 * mult * (k === 'land' ? 1.5 : 1)), science: Math.round(6 * mult), rep: Math.round(1 + mult / 3) });
	}
	const n = 3 + Math.floor(rnd(31) * 5); out.push({ id: `c${seed}-5`, kind: 'salvage', body: 'Earth', title: `Clear ${n} pieces of orbital debris from Earth orbit`, goal: n, credits: 900 * n, science: n, rep: 2 });
	return out;
}
export interface Progress { body: BodyId; landed: boolean; apoM: number; periM: number; altM: number; scienceOnBody: number; bound: boolean; returned: boolean; salvaged?: number }
/** Does the player's situation meet the contract? (landing contracts also need to be back safe, i.e. `returned`) */
export function met(c: Contract, p: Progress, atmoTopM = 0): boolean {
	if (p.body !== c.body) return false;
	switch (c.kind) {
		case 'orbit': return p.bound && !p.landed && p.periM > atmoTopM + 10_000;
		case 'land': return p.landed && p.returned;
		case 'altitude': return p.altM >= c.goal;
		case 'science': return p.scienceOnBody >= c.goal;
		case 'salvage': return (p.salvaged ?? 0) - (c.base ?? 0) >= c.goal;
		default: return false;
	}
}
