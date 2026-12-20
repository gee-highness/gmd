import { describe, expect, it } from 'vitest';
import { createMemory, saveFelt } from './rewind';
import { logLine, markSeen, nextTour, seen, siteNear, TOURS } from './tours';
import { siteById } from '../worlds/sites';

const store = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } }; };

describe('rewind', () => {
	it('goes back ten seconds and forgets what came after', () => {
		const m = createMemory<{ t: number }>();
		for (let t = 0; t <= 40; t += 0.25) m.record(t, () => ({ t }));
		expect(m.all().length).toBeLessThanOrEqual(31);
		expect(m.back(40, 10)).toEqual({ t: 30 });
		expect(m.all().at(-1)!.state.t).toBeLessThan(30);
	});
	it('gives the oldest it has when asked for more, and nothing when empty', () => {
		const m = createMemory<number>();
		expect(m.back(0, 10)).toBeNull();
		m.record(5, () => 5);
		expect(m.back(6, 10)).toBe(5);
	});
	it('keeps copies, not the live object', () => {
		const m = createMemory<{ p: number[] }>(), live = { p: [1] };
		m.record(0, () => live); live.p[0] = 9;
		expect(m.back(1, 0)).toEqual({ p: [1] });
	});
	it('keeps the last five "that felt wrong" reports', () => {
		const s = store();
		for (let i = 0; i < 7; i++) saveFelt({ when: String(i), note: '', scene: 'space', moments: [] }, s);
		expect(JSON.parse(s.getItem('fly.felt.v1')!).map((r: { when: string }) => r.when)).toEqual(['2', '3', '4', '5', '6']);
	});
});

describe('places to see', () => {
	it('every one is a real site', () => { for (const t of TOURS) expect(siteById(t.id), t.id).toBeTruthy(); });
	it('logs a place once and offers the next', () => {
		const s = store();
		expect(siteNear('Moon', 0.7, 23.5, 1_737_400)).toBe('moon-tranquility');
		expect(siteNear('Mars', 0.7, 23.5, 3_389_500)).toBeNull();
		expect(markSeen('moon-tranquility', s)).toBe(true);
		expect(markSeen('moon-tranquility', s)).toBe(false);
		expect(nextTour(seen(s))!.id).toBe(TOURS[1]!.id);
		expect(logLine(seen(s))).toContain('Tranquility');
	});
});
