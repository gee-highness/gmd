// src/lib/fly/game/crew.ts
// Crew: hire the cast, pay wages, earn loyalty over trips, and unlock one personal loyalty mission each (built on the contract system). Skills have real effects in flight.
import { CAST, npcById } from '../npc/cast';
import { rosterById as rosterOf } from '../ships/roster';
import type { Contract } from './science';
export type CrewRole = 'pilot' | 'engineer' | 'gunner' | 'medic' | 'scientist';
export interface CrewMember { id: string; role: CrewRole; skill: number; loyalty: number; trips: number; missionDone: boolean; unpaid: number }
export const ROLE_OF: Record<string, CrewRole> = { amara: 'pilot', mateus: 'pilot', priya: 'medic', ivan: 'engineer', elena: 'scientist', kenji: 'pilot', layla: 'gunner', jack: 'gunner', hannah: 'scientist', li: 'engineer', camille: 'engineer', tama: 'engineer', thandi: 'medic' };
export const SKILL_OF: Record<string, number> = { amara: 2, mateus: 2, priya: 4, ivan: 4, elena: 3, kenji: 4, layla: 3, jack: 4, hannah: 5, li: 3, camille: 2, tama: 3, thandi: 3 };
export const wageOf = (m: Pick<CrewMember, 'skill'>) => 40 * m.skill;
export const hireCost = (skill: number) => 600 * skill;
export const LOYAL_AT = 50;
/** Seats beyond the pilot's own. */
export const seats = (shipId: string) => Math.max(0, (rosterOf(shipId)?.crew ?? 1) - 1);
export const pool = (hired: CrewMember[]) => CAST.filter((n) => ROLE_OF[n.id] && !hired.some((h) => h.id === n.id));
export function hire(crew: CrewMember[], credits: number, id: string, shipId: string): { crew: CrewMember[]; credits: number; error?: string } {
	if (!npcById(id) || !ROLE_OF[id]) return { crew, credits, error: 'Nobody by that name' };
	if (crew.some((c) => c.id === id)) return { crew, credits, error: 'Already aboard' };
	if (crew.length >= seats(shipId)) return { crew, credits, error: seats(shipId) ? 'No free seat: fire someone or pick a bigger ship' : 'This ship flies solo' };
	const skill = SKILL_OF[id] ?? 2, cost = hireCost(skill); if (credits < cost) return { crew, credits, error: `Signing fee ${cost} cr` };
	return { crew: [...crew, { id, role: ROLE_OF[id], skill, loyalty: 20, trips: 0, missionDone: false, unpaid: 0 }], credits: credits - cost };
}
export const fire = (crew: CrewMember[], id: string) => crew.filter((c) => c.id !== id);
/** Daily wages; a crew member who is not paid loses loyalty and walks out at zero. */
export function payWages(crew: CrewMember[], credits: number, days: number): { crew: CrewMember[]; credits: number; quit: string[] } {
	let c = credits; const quit: string[] = [], out: CrewMember[] = [];
	for (const m of crew) { const due = wageOf(m) * days + m.unpaid; if (c >= due) { c -= due; out.push({ ...m, unpaid: 0 }); } else { out.push({ ...m, unpaid: due, loyalty: Math.max(0, m.loyalty - 8 * days) }); } }
	return { crew: out.filter((m) => (m.loyalty > 0 ? true : (quit.push(m.id), false))), credits: c, quit };
}
/** A safe landing together builds trust; slower as it grows. */
export const afterTrip = (crew: CrewMember[]): CrewMember[] => crew.map((m) => ({ ...m, trips: m.trips + 1, loyalty: Math.min(100, m.loyalty + (m.loyalty < 60 ? 4 : 2)) }));
export interface Perks { scanMul: number; salvageMul: number; scienceMul: number; repairPerS: number; coolMul: number; aimMul: number; healPerS: number }
/** Real effects: skill counts fully for the matching role, loyalty adds up to +50%. */
export function perks(crew: CrewMember[]): Perks {
	const p: Perks = { scanMul: 1, salvageMul: 1, scienceMul: 1, repairPerS: 0, coolMul: 1, aimMul: 1, healPerS: 0 };
	for (const m of crew) { const k = m.skill * (1 + m.loyalty / 200);
		if (m.role === 'scientist') { p.scanMul += 0.08 * k; p.scienceMul += 0.05 * k; }
		if (m.role === 'engineer') { p.repairPerS += 0.04 * k; p.coolMul += 0.03 * k; p.salvageMul += 0.05 * k; }
		if (m.role === 'gunner') p.aimMul += 0.04 * k;
		if (m.role === 'pilot') { p.coolMul += 0.01 * k; p.scanMul += 0.02 * k; }
		if (m.role === 'medic') p.healPerS += 0.02 * k; }
	return p;
}
const MISSIONS: Record<string, Omit<Contract, 'id' | 'science' | 'rep'>> = {
	elena: { kind: 'science', body: 'Mars', title: 'Elena wants survey data from Mars', goal: 30, credits: 4000 },
	hannah: { kind: 'orbit', body: 'Europa', title: 'Dr Lindqvist: orbit Europa for her ice study', goal: 0, credits: 9000 },
	jack: { kind: 'land', body: 'Moon', title: 'Marshal Mitchell: land on the Moon and come home', goal: 0, credits: 3000 },
	kenji: { kind: 'altitude', body: 'Moon', title: 'Kenji: fly a record low pass over the Moon', goal: 2000, credits: 3500 },
	tama: { kind: 'salvage', body: 'Earth', title: 'Tama: recover five wrecks for her yard', goal: 5, credits: 5000 },
	priya: { kind: 'land', body: 'Mars', title: 'Priya: deliver a medical team to Mars', goal: 0, credits: 6000 },
	ivan: { kind: 'orbit', body: 'Venus', title: 'Ivan: put a survey in orbit around Venus', goal: 0, credits: 6500 },
};
const FALLBACK: Omit<Contract, 'id' | 'science' | 'rep'> = { kind: 'orbit', body: 'Moon', title: 'A personal favour: orbit the Moon', goal: 0, credits: 2500 };
/** The loyalty mission is offered once loyalty reaches LOYAL_AT; accept it from the crew tab. */
export function loyaltyMission(m: CrewMember): Contract | null {
	if (m.missionDone || m.loyalty < LOYAL_AT) return null; const t = MISSIONS[m.id] ?? FALLBACK; const n = npcById(m.id)?.name ?? m.id;
	return { ...t, title: t.title.includes(n.split(' ')[0]) ? t.title : `${n}: ${t.title}`, id: `loyal:${m.id}`, science: 20, rep: 5 };
}
/** Finish a loyalty contract: big loyalty gain, the member becomes devoted (skill +1, max 5). */
export function completeLoyalty(crew: CrewMember[], contractId: string): CrewMember[] {
	if (!contractId.startsWith('loyal:')) return crew; const id = contractId.slice(6);
	return crew.map((m) => (m.id === id ? { ...m, missionDone: true, loyalty: 100, skill: Math.min(5, m.skill + 1) } : m));
}
