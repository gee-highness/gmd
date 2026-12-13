import { describe, expect, it } from 'vitest';
import * as V from './voiceplay';
import { ALL_NODES } from './scripts';
const L = (id: string, p = 1, text = 'Hello there pilot.'): V.Line => ({ id, npc: 'tower', text, priority: p });
describe('voice files and cues', () => {
	it('every script line maps to a unique mp3 path', () => { const urls = ALL_NODES.map((n) => V.voiceUrl(n)); expect(new Set(urls).size).toBe(urls.length); for (const u of urls) expect(u).toMatch(/^\/fly\/voice\/[a-z0-9_-]+\/.+\.mp3$/); });
	it('cues cover the clip without gaps and respect max length', () => { const text = 'Tower to freighter, you are cleared to land on pad four. Mind the crosswind, it has been rough all morning and the pad lights are flickering again.'; const cs = V.cues(text, 9); expect(cs[0].from).toBe(0); expect(cs[cs.length - 1].to).toBeCloseTo(9); for (let i = 1; i < cs.length; i++) expect(cs[i].from).toBeCloseTo(cs[i - 1].to); for (const c of cs) expect(c.text.length).toBeLessThanOrEqual(75); });
	it('cue lookup', () => { const cs = V.cues('One. Two.', 4); expect(V.cueAt(cs, 1)!.text).toBe('One.'); expect(V.cueAt(cs, 3)!.text).toBe('Two.'); expect(V.cueAt(cs, 5)).toBeNull(); });
	it('estimates scale with length', () => { expect(V.estimate('Hi')).toBeGreaterThanOrEqual(1.2); expect(V.estimate('word '.repeat(75))).toBeGreaterThan(30 - 1); });
});
describe('lip sync', () => { it('is closed outside the clip, bounded, and moves while talking', () => { const text = 'Welcome back, pilot. Fuel is cheap today.', d = V.estimate(text); expect(V.mouth(-1, d, text)).toBe(0); expect(V.mouth(d + 1, d, text)).toBe(0); const vals = Array.from({ length: 40 }, (_, i) => V.mouth(i * d / 40 + 0.01, d, text)); for (const v of vals) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); } expect(Math.max(...vals) - Math.min(...vals)).toBeGreaterThan(0.2); }); });
describe('queue', () => {
	it('plays, advances and ends', () => { let q = V.say(V.newQueue(), { ...L('a'), dur: 2 }); q = V.say(q, { ...L('b'), dur: 1 }); expect(q.now!.line.id).toBe('a'); q = V.tick(q, 2.1); expect(q.now!.line.id).toBe('b'); q = V.tick(q, 1.1); expect(q.now).toBeNull(); });
	it('urgent lines interrupt and the interrupted important line resumes', () => { let q = V.say(V.newQueue(), { ...L('calm', 3), dur: 10 }); q = V.tick(q, 4); q = V.say(q, L('mayday', 9)); expect(q.now!.line.id).toBe('mayday'); expect(q.waiting[0].id).toBe('calm'); expect(q.waiting[0].dur).toBeCloseTo(6); });
	it('low priority chatter is dropped when interrupted', () => { let q = V.say(V.newQueue(), { ...L('chat', 1), dur: 10 }); q = V.say(q, L('mayday', 9)); expect(q.waiting).toHaveLength(0); });
	it('duplicates are ignored, waiting is sorted and capped', () => { let q = V.say(V.newQueue(), L('a', 2)); q = V.say(q, L('a', 2)); for (let i = 0; i < 10; i++) q = V.say(q, L(`w${i}`, i % 3)); expect(q.waiting.length).toBe(q.maxWait); const p = q.waiting.map((w) => w.priority); expect(p).toEqual([...p].sort((a, b) => b - a)); });
	it('ducking, captions, mute', () => { let q = V.say(V.newQueue(), { ...L('a', 1, 'Fuel is cheap today.'), dur: 2 }); expect(V.duck(q)).toBeLessThan(1); expect(V.caption(q)!.text).toBe('Fuel is cheap today.'); q = { ...q, subtitles: false }; expect(V.caption(q)).toBeNull(); q = { ...q, muted: true }; expect(V.gain(q)).toBe(0); expect(V.duck(q)).toBe(1); });
});
