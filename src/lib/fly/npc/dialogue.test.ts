import { describe, expect, it } from 'vitest';
import { ALL_NODES, AMBIENT_ROLES, PEOPLE, byId } from './scripts';
import { NEUTRAL_CTX, allowed, choose, choicesOf, pick, say, test, topicsFor, type Ctx } from './script';
import { bump, count, decay, daysSince, fact, newMemory, relOf, remember, reputationLine, setFact, tierOf, type Memory } from './memory';
import { VOICES, csv, manifest, pythonScript, spoken, PROSODY } from './voice';
import { CAST } from './cast';
const MOODS = Object.keys(PROSODY);
const states = (): { m: Memory; c: Ctx }[] => { const out: { m: Memory; c: Ctx }[] = []; for (const met of [false, true]) for (const trust of [-60, -20, 0, 15, 40, 80]) for (const fear of [0, 40]) for (const fond of [0, 20, 40]) for (const wanted of [0, 1, 3]) { let m = newMemory(); for (const p of PEOPLE) m = { ...m, rel: { ...m.rel, [p]: { trust, fear, fond, met, talks: met ? 4 : 0, lastDay: 0 } } }; out.push({ m, c: { ...NEUTRAL_CTX, wanted, day: 5 } }); } return out; };
describe('script content', () => {
	it('has a large, unique, well-formed script', () => {
		expect(ALL_NODES.length).toBeGreaterThanOrEqual(250); expect(new Set(ALL_NODES.map((n) => n.id)).size).toBe(ALL_NODES.length);
		for (const n of ALL_NODES) { expect(n.text.trim().length, n.id).toBeGreaterThan(8); expect(n.text.split(/\s+/).length, n.id).toBeLessThanOrEqual(60); expect(MOODS, n.id).toContain(n.mood); expect(VOICES[n.npc], n.id).toBeTruthy(); expect(n.text, n.id).not.toMatch(/\s{2,}|--|…|—/); expect(n.id.startsWith(n.npc + '.'), n.id).toBe(true); }
	});
	it('every placeholder is one the voice kit can fill', () => { for (const n of ALL_NODES) for (const m of n.text.matchAll(/\{(\w+)\}/g)) expect(['callsign', 'pad', 'name']).toContain(m[1]); expect(spoken('{callsign}, hold.')).toBe('pilot, hold.'); expect(ALL_NODES.map((n) => spoken(n.text)).join(' ')).not.toMatch(/[{}]/); });
	it('every cast member is scripted and has enough to say', () => { for (const n of CAST) { expect(PEOPLE, n.id).toContain(n.id); expect(ALL_NODES.filter((x) => x.npc === n.id).length, n.id).toBeGreaterThanOrEqual(18); expect(ALL_NODES.some((x) => x.npc === n.id && x.topic === 'personal'), n.id).toBe(true); expect(ALL_NODES.some((x) => x.npc === n.id && x.topic === 'crew'), n.id).toBe(true); } expect(AMBIENT_ROLES.length).toBeGreaterThanOrEqual(12); });
	it('choices point to real lines and effects are valid', () => {
		const fxOk = /^((trust|fear|fond)[+-]\d+|\$credits[+-]\d+|f:[a-z_0-9]+(=.+)?|ev:[a-z_]+|job:[a-z0-9-]+|unlock:.+)$/i;
		for (const n of ALL_NODES) { for (const f of n.effects ?? []) expect(f, n.id).toMatch(fxOk); for (const ch of n.choices ?? []) { expect(ch.label.length, n.id).toBeGreaterThan(3); if (ch.to) expect(byId(ch.to), `${n.id} -> ${ch.to}`).toBeTruthy(); for (const f of ch.effects ?? []) expect(f, n.id).toMatch(fxOk); } }
	});
	it('a greeting and a farewell exist in EVERY memory state (no dead ends)', () => { for (const { m, c } of states()) for (const p of PEOPLE) { expect(pick(ALL_NODES, p, 'greet', m, c), p).not.toBeNull(); expect(pick(ALL_NODES, p, 'bye', m, c), p).not.toBeNull(); } });
	it('conditions never throw and unknown names are false', () => { for (const { m, c } of states().slice(0, 40)) for (const n of ALL_NODES) expect(() => allowed(n, m, c)).not.toThrow(); expect(test('nonsense>3', newMemory(), NEUTRAL_CTX, 'x')).toBe(false); expect(test('!f:nothing', newMemory(), NEUTRAL_CTX, 'x')).toBe(true); });
	it('ambient roles each cover their situations', () => { for (const role of AMBIENT_ROLES) expect(ALL_NODES.some((n) => n.npc === role), role).toBe(true); const m = newMemory(); expect(pick(ALL_NODES, 'tower', 'cleared', m, NEUTRAL_CTX)).not.toBeNull(); expect(pick(ALL_NODES, 'mayday', 'call', m, NEUTRAL_CTX)).not.toBeNull(); });
});
describe('memory of choices', () => {
	const cast = CAST.map((n) => n.id);
	it('events move relationships, specifically for the right people', () => { let m = remember(newMemory(), { day: 1, kind: 'rescue' }, undefined, cast); expect(relOf(m, 'priya').trust).toBeGreaterThan(relOf(m, 'ivan').trust); m = remember(m, { day: 2, kind: 'crime' }, undefined, cast); expect(relOf(m, 'jack').trust).toBeLessThan(relOf(m, 'layla').trust); expect(count(m, 'rescue')).toBe(1); expect(m.log).toHaveLength(2); expect(reputationLine(m)).toContain('rescue'); expect(reputationLine(newMemory())).toMatch(/Nobody/); });
	it('witnesses only: private acts are known only to those present', () => { const m = remember(newMemory(), { day: 1, kind: 'murder' }, ['layla'], cast); expect(relOf(m, 'layla').fear).toBeGreaterThan(0); expect(relOf(m, 'jack').fear).toBe(0); });
	it('the log is capped and tiers follow numbers', () => { let m = newMemory(); for (let i = 0; i < 500; i++) m = remember(m, { day: i, kind: 'deliver' }); expect(m.log).toHaveLength(400); expect(count(m, 'deliver')).toBe(500); expect(tierOf({ trust: 0, fear: 0, fond: 0, met: false, talks: 0, lastDay: -1 })).toBe('stranger'); expect(tierOf({ trust: 55, fear: 0, fond: 30, met: true, talks: 9, lastDay: 1 })).toBe('trusted'); expect(tierOf({ trust: -40, fear: 0, fond: 0, met: true, talks: 1, lastDay: 1 })).toBe('hostile'); expect(tierOf({ trust: 0, fear: 50, fond: 0, met: true, talks: 1, lastDay: 1 })).toBe('wary'); });
	it('time heals fear faster than it erodes trust', () => { const m = bump(bump(newMemory(), 'amara', { fear: 40 }), 'amara', { trust: 40 }); const d = decay(m, 60); expect(relOf(d, 'amara').fear).toBeLessThan(10); expect(relOf(d, 'amara').trust).toBeGreaterThan(25); expect(decay(m, 0)).toBe(m); });
	it('saying a line records it, marks you as met, and the next pick changes', () => {
		let m = newMemory(); const c = { ...NEUTRAL_CTX, day: 3 }; const first = pick(ALL_NODES, 'amara', 'greet', m, c)!; expect(first.id).toBe('amara.first'); const r = say(first, m, c); m = r.memory; expect(relOf(m, 'amara').met).toBe(true); expect(fact(m, 'met_amara')).toBe(true); expect(relOf(m, 'amara').lastDay).toBe(3);
		const second = pick(ALL_NODES, 'amara', 'greet', m, c)!; expect(second.id).not.toBe('amara.first'); expect(daysSince(m, 'zzz', 5)).toBe(Infinity);
	});
	it('choices carry consequences into memory and the world', () => {
		let m = newMemory(); const c = { ...NEUTRAL_CTX, day: 2 }; m = { ...m, rel: { ...m.rel, mateus: { trust: 25, fear: 0, fond: 5, met: true, talks: 3, lastDay: 1 } } };
		const n = pick(ALL_NODES, 'mateus', 'work', m, c)!; expect(n.id).toBe('mateus.jobs2'); expect(choicesOf(n, m, c)).toHaveLength(2);
		const yes = choose(n, 0, m, c); expect(yes.result.jobs).toEqual(['cold-chain']); expect(relOf(yes.result.memory, 'mateus').trust).toBe(27);
		const no = choose(n, 1, m, c); expect(count(no.result.memory, 'refused_job')).toBe(1);
		expect(say({ ...n, effects: ['$credits+500', 'f:favour=3', 'ev:donated'] }, m, c).deltas.credits).toBe(500);
		expect(fact(say({ ...n, effects: ['f:favour=3'] }, m, c).memory, 'favour')).toBe(3);
	});
	it('what you did changes what people say', () => {
		const base = newMemory(), c = { ...NEUTRAL_CTX, day: 9 }; const met = (m: Memory, id: string, trust: number) => ({ ...m, rel: { ...m.rel, [id]: { trust, fear: 0, fond: 0, met: true, talks: 3, lastDay: 8 } } });
		let m = met(base, 'priya', 10); expect(pick(ALL_NODES, 'priya', 'greet', m, c)!.id).toBe('priya.back'); m = remember(m, { day: 8, kind: 'rescue' }, ['priya']); expect(pick(ALL_NODES, 'priya', 'greet', m, c)!.id).toBe('priya.hero');
		let k = met(base, 'priya', -5); k = remember(k, { day: 8, kind: 'ignored_mayday' }, ['priya']); expect(pick(ALL_NODES, 'priya', 'greet', k, c)!.id).toBe('priya.cold');
		expect(pick(ALL_NODES, 'jack', 'greet', met(base, 'jack', 5), { ...c, wanted: 1 })!.id).toBe('jack.wanted'); expect(pick(ALL_NODES, 'amara', 'greet', met(base, 'amara', 5), { ...c, wanted: 3 })!.id).toBe('amara.hot');
		expect(topicsFor(ALL_NODES, 'amara', setFact(met(base, 'amara', 20), 'x'), c)).toContain('ships'); expect(topicsFor(ALL_NODES, 'amara', met(base, 'amara', 20), { ...c, extra: { crewmate: 1 } })).toContain('crew'); expect(topicsFor(ALL_NODES, 'amara', met(base, 'amara', 20), c)).not.toContain('crew');
	});
	it('lines are not repeated until the pool is used up', () => { let m = newMemory(); const c = { ...NEUTRAL_CTX }; const seen = new Set<string>(); for (let i = 0; i < 2; i++) { const n = pick(ALL_NODES, 'tower', 'hail', m, c, i)!; seen.add(n.id); m = say(n, m, c).memory; } expect(seen.size).toBe(1); const twice = pick(ALL_NODES, 'patrol', 'hail', m, c)!; expect(twice).toBeTruthy(); });
	it('memory survives a save round trip', () => { const m = remember(setFact(newMemory(), 'x', 7), { day: 1, kind: 'rescue' }, ['priya']); const again = JSON.parse(JSON.stringify(m)) as Memory; expect(again).toEqual(m); });
});
describe('voice kit', () => {
	it('one row per line, unique files, valid voices and prosody, csv and script', () => { const rows = manifest(); expect(rows).toHaveLength(ALL_NODES.length); expect(new Set(rows.map((r) => r.file)).size).toBe(rows.length); for (const r of rows) { expect(r.voice).toMatch(/^en-[A-Z]{2}-\w+Neural$/); expect(r.rate).toMatch(/^[+-]\d+%$/); expect(r.pitch).toMatch(/^[+-]\d+Hz$/); expect(r.file).toMatch(/\.mp3$/); } expect(csv(rows).split('\n')).toHaveLength(rows.length + 1); expect(pythonScript()).toContain('edge_tts'); expect(new Set(rows.map((r) => r.voice)).size).toBeGreaterThanOrEqual(20); });
});
