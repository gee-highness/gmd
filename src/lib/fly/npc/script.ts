// src/lib/fly/npc/script.ts
// The dialogue engine. Every spoken line in the game is a Node: who says it, on what topic, when it is allowed (a condition on memory and the world), what it changes (effects),
// and how it should sound (mood). Selection is deterministic, picks the most specific line the player has not heard, and everything the player chooses goes into Memory.
import { type Memory, bump, relOf, remember, setFact, count, fact, tierOf } from './memory';
export type Mood = 'neutral' | 'warm' | 'cold' | 'tense' | 'excited' | 'sad' | 'angry' | 'amused' | 'urgent' | 'calm';
export interface Choice { label: string; to?: string; effects?: string[]; when?: string }
export interface Node { id: string; npc: string; topic: string; text: string; when?: string; pri: number; once?: boolean; mood: Mood; effects?: string[]; choices?: Choice[]; ambient?: boolean }
export interface Ctx { day: number; wanted: number; credits: number; tier: number; crew: number; aboard: boolean; paragon: number; renegade: number; hour: number; shipId?: string; place?: string; extra?: Record<string, number> }
export const NEUTRAL_CTX: Ctx = { day: 0, wanted: 0, credits: 0, tier: 0, crew: 0, aboard: false, paragon: 0, renegade: 0, hour: 12 };
/** Builder used by the content files. `o.when` is the condition, `o.p` the priority (more specific = higher). */
export const line = (npc: string, local: string, topic: string, text: string, o: { when?: string; p?: number; once?: boolean; mood?: Mood; fx?: string[]; choices?: Choice[]; ambient?: boolean } = {}): Node => ({ id: `${npc}.${local}`, npc, topic, text, when: o.when, pri: o.p ?? 1, once: o.once, mood: o.mood ?? 'neutral', effects: o.fx, choices: o.choices, ambient: o.ambient });
// ---- Conditions: clauses joined by '&'. Examples: "trust>=20 & ev:rescue>=1 & !f:rival", "wanted>=2", "tier:friend", "said:amara.first"
const NUM = (m: Memory, c: Ctx, npc: string, name: string): number | undefined => { const r = relOf(m, npc); switch (name) { case 'trust': return r.trust; case 'fear': return r.fear; case 'fond': return r.fond; case 'talks': return r.talks; case 'day': return c.day; case 'since': return r.lastDay < 0 ? 9999 : c.day - r.lastDay; case 'wanted': return c.wanted; case 'credits': return c.credits; case 'tier': return c.tier; case 'crew': return c.crew; case 'paragon': return c.paragon; case 'renegade': return c.renegade; case 'hour': return c.hour; default: return c.extra?.[name]; } };
export function test(cond: string | undefined, m: Memory, c: Ctx, npc: string): boolean {
	if (!cond) return true;
	return cond.split('&').map((s) => s.trim()).filter(Boolean).every((cl) => {
		let neg = false, s = cl; if (s.startsWith('!')) { neg = true; s = s.slice(1); }
		const r = ((): boolean => {
			if (s === 'met') return relOf(m, npc).met; if (s === 'aboard') return c.aboard; if (s === 'night') return c.hour >= 21 || c.hour < 5; if (s === 'day') return c.hour >= 5 && c.hour < 21;
			if (s.startsWith('tier:')) return tierOf(relOf(m, npc)) === s.slice(5); if (s.startsWith('said:')) return (m.said[npc] ?? []).includes(s.slice(5)) || Object.values(m.said).some((a) => a.includes(s.slice(5))); if (s.startsWith('place:')) return c.place === s.slice(6); if (s.startsWith('ship:')) return c.shipId === s.slice(5);
			const mt = /^(ev:|f:)?([a-z_0-9]+)(>=|<=|>|<|==|=)?(-?[\d.]+)?$/i.exec(s); if (!mt) return false; const [, pre, name, op, val] = mt;
			if (pre === 'f:') { const f = fact(m, name); if (!op) return !!f && f !== 0; return compare(Number(f ?? 0), op, Number(val)); }
			if (pre === 'ev:') return compare(count(m, name), op ?? '>=', op ? Number(val) : 1);
			const n = NUM(m, c, npc, name); if (n === undefined) return false; return op ? compare(n, op, Number(val)) : n > 0;
		})(); return neg ? !r : r;
	});
}
const compare = (a: number, op: string, b: number) => (op === '>=' ? a >= b : op === '<=' ? a <= b : op === '>' ? a > b : op === '<' ? a < b : a === b);
export const allowed = (n: Node, m: Memory, c: Ctx) => test(n.when, m, c, n.npc) && !(n.once && (m.said[n.npc] ?? []).includes(n.id));
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
/** Pick the line for (npc, topic): the highest-priority allowed line; among equals prefer ones not yet said, then a stable pick by seed. */
export function pick(nodes: Node[], npc: string, topic: string, m: Memory, c: Ctx, seed = 0): Node | null {
	const ok = nodes.filter((n) => n.npc === npc && n.topic === topic && allowed(n, m, c)); if (!ok.length) return null;
	const top = Math.max(...ok.map((n) => n.pri)), best = ok.filter((n) => n.pri === top), said = m.said[npc] ?? [], fresh = best.filter((n) => !said.includes(n.id)), pool = fresh.length ? fresh : best;
	return pool[hash(`${npc}|${topic}|${seed}|${m.counts.talk ?? 0}`) % pool.length];
}
export interface Result { memory: Memory; deltas: { credits: number }; jobs: string[]; unlocks: string[] }
/** Say a line: mark it said, count the talk, apply every effect. Effects: trust+5 fear-2 fond+1 | f:name f:name=3 | ev:kind | $credits+500 | job:id | unlock:id | morals via ev:*. */
export function say(n: Node, m: Memory, c: Ctx, extraFx: string[] = []): Result {
	let mem: Memory = { ...m, said: { ...m.said, [n.npc]: [...new Set([...(m.said[n.npc] ?? []), n.id])] }, counts: { ...m.counts, talk: (m.counts.talk ?? 0) + 1 } };
	if (!n.ambient) { const r = relOf(mem, n.npc); mem = { ...mem, rel: { ...mem.rel, [n.npc]: { ...r, met: true, talks: r.talks + 1, lastDay: c.day } } }; }
	const out: Result = { memory: mem, deltas: { credits: 0 }, jobs: [], unlocks: [] };
	for (const fx of [...(n.effects ?? []), ...extraFx]) apply(fx, n.npc, c, out);
	return out;
}
function apply(fx: string, npc: string, c: Ctx, out: Result) {
	let mt: RegExpExecArray | null;
	if ((mt = /^(trust|fear|fond)([+-])(\d+)$/.exec(fx))) out.memory = bump(out.memory, npc, { [mt[1]]: (mt[2] === '-' ? -1 : 1) * Number(mt[3]) });
	else if ((mt = /^\$credits([+-])(\d+)$/.exec(fx))) out.deltas.credits += (mt[1] === '-' ? -1 : 1) * Number(mt[2]);
	else if ((mt = /^f:([a-z_0-9]+)(?:=(.+))?$/i.exec(fx))) out.memory = setFact(out.memory, mt[1], mt[2] === undefined ? true : Number.isNaN(Number(mt[2])) ? mt[2] : Number(mt[2]));
	else if ((mt = /^ev:([a-z_]+)$/.exec(fx))) out.memory = remember(out.memory, { day: c.day, kind: mt[1], who: npc }, [npc]);
	else if ((mt = /^job:(.+)$/.exec(fx))) out.jobs.push(mt[1]);
	else if ((mt = /^unlock:(.+)$/.exec(fx))) out.unlocks.push(mt[1]);
}
/** Choices the player may pick right now. */
export const choicesOf = (n: Node, m: Memory, c: Ctx) => (n.choices ?? []).filter((ch) => test(ch.when, m, c, n.npc));
/** Take a choice: its effects land in memory, and it names the next line (by id) if any. */
export const choose = (n: Node, i: number, m: Memory, c: Ctx): { result: Result; next: string | null } => { const ch = choicesOf(n, m, c)[i]; if (!ch) return { result: { memory: m, deltas: { credits: 0 }, jobs: [], unlocks: [] }, next: null }; const r: Result = { memory: m, deltas: { credits: 0 }, jobs: [], unlocks: [] }; for (const fx of ch.effects ?? []) apply(fx, n.npc, c, r); return { result: r, next: ch.to ?? null }; };
/** The topics an NPC currently has something to say about (for the conversation menu). */
export const topicsFor = (nodes: Node[], npc: string, m: Memory, c: Ctx): string[] => [...new Set(nodes.filter((n) => n.npc === npc && !n.ambient && n.topic !== 'greet' && n.topic !== 'bye' && allowed(n, m, c)).map((n) => n.topic))];
