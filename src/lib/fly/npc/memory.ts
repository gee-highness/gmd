// src/lib/fly/npc/memory.ts
// Persistent memory of the player's choices. Every NPC and every AI voice reads it, so the world remembers: who you helped, who you robbed,
// whether you paid on time. Plain data in the save; all updates are pure. Facts are flags/numbers/strings; the log is a capped history; rel is per person.
export interface Rel { trust: number; fear: number; fond: number; met: boolean; talks: number; lastDay: number }
export interface LogEntry { day: number; kind: string; who?: string; detail?: string; amount?: number }
export interface Memory { facts: Record<string, number | boolean | string>; log: LogEntry[]; rel: Record<string, Rel>; said: Record<string, string[]>; counts: Record<string, number> }
export const newMemory = (): Memory => ({ facts: {}, log: [], rel: {}, said: {}, counts: {} });
export const newRel = (): Rel => ({ trust: 0, fear: 0, fond: 0, met: false, talks: 0, lastDay: -1 });
export const relOf = (m: Memory, who: string): Rel => m.rel[who] ?? newRel();
const clamp = (x: number) => Math.max(-100, Math.min(100, x));
const LOG_CAP = 400;
/** Who reacts to what: [trust, fear, fond] per person; '*' is everyone who knows you (reputation travels). */
export const EVENT_EFFECTS: Record<string, Record<string, [number, number, number]>> = {
	deliver: { '*': [1, 0, 0], mateus: [3, 0, 1] }, late: { '*': [-1, 0, 0], mateus: [-3, 0, 0] },
	crime: { '*': [-3, 1, 0], jack: [-6, 0, 0], layla: [2, 0, 1], thandi: [-4, 0, 0] }, murder: { '*': [-8, 5, -2], jack: [-15, 0, 0], layla: [3, 3, 0] },
	rescue: { '*': [3, 0, 2], priya: [8, 0, 4], thandi: [4, 0, 2], jack: [3, 0, 1] }, salvage: { '*': [0, 0, 0], tama: [5, 0, 3], ivan: [2, 0, 1] },
	smuggle: { '*': [-1, 0, 0], layla: [5, 0, 2], jack: [-5, 0, 0] }, betrayed: { '*': [-4, 2, -3] }, paid_debt: { '*': [2, 0, 1], mateus: [4, 0, 1] },
	refused_job: { '*': [-1, 0, 0] }, donated: { '*': [1, 0, 2], thandi: [3, 0, 3], camille: [3, 0, 2] }, bought_ship: { '*': [0, 0, 0], amara: [4, 0, 3] },
	sold_ship: { amara: [-1, 0, -1] }, crashed: { '*': [-1, 0, 0], amara: [-3, 0, 0], li: [-2, 0, 0] }, heritage_fine: { '*': [-1, 0, 0], elena: [-4, 0, 0], hannah: [-3, 0, 0] },
	science: { '*': [0, 0, 0], elena: [4, 0, 2], hannah: [6, 0, 3] }, contract: { '*': [1, 0, 0], li: [2, 0, 0] }, crew_hired: { '*': [0, 0, 0] }, crew_fired: { '*': [-1, 0, 0] },
	loyalty_done: { '*': [2, 0, 3] }, bribed: { '*': [-2, 0, 0], layla: [3, 0, 1], jack: [-4, 0, 0] }, helped_npc: { '*': [2, 0, 3] }, ignored_mayday: { '*': [-4, 0, -3], priya: [-10, 0, -4] },
	raced: { '*': [0, 0, 1], kenji: [5, 0, 4] }, scanned: { '*': [0, 0, 0], elena: [3, 0, 1], hannah: [4, 0, 2] }, docked_well: { '*': [1, 0, 0], thandi: [2, 0, 1] },
};
/** Record something the player did. `witnesses` are the people who know about it (all cast if omitted). */
export function remember(m: Memory, e: LogEntry, witnesses?: string[], cast: string[] = []): Memory {
	const fx = EVENT_EFFECTS[e.kind] ?? {}, rel = { ...m.rel }, who = witnesses ?? cast;
	for (const id of who) { const base = rel[id] ?? newRel(), d = fx[id] ?? fx['*'] ?? [0, 0, 0], extra = fx[id] && fx['*'] ? fx['*'] : [0, 0, 0]; const dd = fx[id] ? [d[0] + extra[0], d[1] + extra[1], d[2] + extra[2]] : d; rel[id] = { ...base, trust: clamp(base.trust + dd[0]), fear: clamp(base.fear + dd[1]), fond: clamp(base.fond + dd[2]) }; }
	return { ...m, rel, log: [...m.log, e].slice(-LOG_CAP), counts: { ...m.counts, [e.kind]: (m.counts[e.kind] ?? 0) + 1 } };
}
export const setFact = (m: Memory, k: string, v: number | boolean | string = true): Memory => ({ ...m, facts: { ...m.facts, [k]: v } });
export const fact = (m: Memory, k: string) => m.facts[k];
export const count = (m: Memory, kind: string) => m.counts[kind] ?? 0;
export const lastOf = (m: Memory, kind: string) => [...m.log].reverse().find((e) => e.kind === kind);
export const daysSince = (m: Memory, kind: string, day: number) => { const e = lastOf(m, kind); return e ? day - e.day : Infinity; };
/** Nudge a person's relationship directly (from dialogue effects). */
export const bump = (m: Memory, who: string, d: Partial<Pick<Rel, 'trust' | 'fear' | 'fond'>>): Memory => { const r = relOf(m, who); return { ...m, rel: { ...m.rel, [who]: { ...r, trust: clamp(r.trust + (d.trust ?? 0)), fear: clamp(r.fear + (d.fear ?? 0)), fond: clamp(r.fond + (d.fond ?? 0)) } } }; };
/** Time heals: fear and anger fade, fondness and trust drift gently toward neutral (0.5%/day, never flipping sign). */
export function decay(m: Memory, days: number): Memory { if (days <= 0) return m; const k = Math.pow(0.995, days), kf = Math.pow(0.97, days); const rel: Record<string, Rel> = {}; for (const [id, r] of Object.entries(m.rel)) rel[id] = { ...r, fear: Math.round(r.fear * kf), trust: Math.round(r.trust * k), fond: Math.round(r.fond * k) }; return { ...m, rel }; }
export const tierOf = (r: Rel): 'stranger' | 'acquaintance' | 'friend' | 'trusted' | 'wary' | 'hostile' => (!r.met ? 'stranger' : r.trust <= -30 ? 'hostile' : r.fear >= 30 || r.trust < -8 ? 'wary' : r.trust >= 50 && r.fond >= 20 ? 'trusted' : r.trust >= 20 ? 'friend' : 'acquaintance');
/** A tiny summary line the player can read ("what do people think of me"). */
export const reputationLine = (m: Memory) => { const top = Object.entries(m.counts).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, n]) => `${k} ×${n}`).join(', '); return top || 'Nobody knows you yet.'; };
