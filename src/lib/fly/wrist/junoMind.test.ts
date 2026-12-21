import { describe, expect, it } from 'vitest';
import { advance, asked, fresh, greeting, habits, jobGoAndLand, load, mark, noticed, recall, save, startJob, suggest, type Now } from './junoMind';

const now: Now = { body: 'Earth', agl: 0, speed: 0, climb: 0, landed: true, inOrbit: false, fuel: 1, hull: 1, busy: false };

describe('Wren remembers', () => {
	it('keeps visits, the place before, and survives a reload', () => {
		let m = noticed(fresh(), now, 1000); m = noticed(m, { ...now, body: 'Mars' }, 2000); m = noticed(m, { ...now, body: 'Mars' }, 3000);
		expect(m.before).toBe('Earth');
		expect(m.visits['orbit:Mars']!.n).toBe(1);
		const bag = new Map<string, string>(), store = { getItem: (k: string) => bag.get(k) ?? null, setItem: (k: string, v: string) => void bag.set(k, v) };
		save(store, m);
		expect(load(store).visits['orbit:Mars']!.name).toBe('Mars');
	});
	it('starts clean from broken storage', () => { expect(load({ getItem: () => '{oops', setItem: () => {} }).sessions).toBe(0); });
	it('knows your habits and places, and says so', () => {
		let m = fresh(); for (const l of ['Land for me', 'Lift off', 'Land for me']) m = asked(m, l, {}, 1);
		m = mark(m, { name: 'the Moon', dest: 'orbit:Moon' }, 1);
		expect(habits(m)[0]!.label).toBe('Land for me');
		expect(recall(m)).toContain('the Moon');
		expect(greeting(noticed(m, now, 0), 3_600_000)).toContain('60 minutes ago');
	});
});

describe('Wren reads the moment', () => {
	it('puts danger first', () => {
		expect(suggest({ ...now, landed: false, agl: 300, climb: -80 }, fresh())[0]).toBe('Get me out of danger');
		expect(suggest(now, fresh())).toContain('Lift off');
		expect(suggest({ ...now, fuel: 0.1 }, fresh())[0]).toBe('Refuel');
	});
});

describe('jobs', () => {
	it('flies there, then lands, then stops', () => {
		let j = startJob(jobGoAndLand('orbit:Mars', 'Mars', 'Mars'), 0);
		expect(advance(j, { ...now, landed: false }, 1000).step).toBeUndefined();
		const a = advance(j, { ...now, body: 'Mars', landed: false, agl: 5000 }, 5000);
		expect(a.step!.act).toEqual({ type: 'land' });
		j = a.job!;
		expect(advance(j, { ...now, body: 'Mars' }, 6000).end).toBe('finished');
		expect(advance(j, { ...now, body: 'Mars', landed: false }, 500_000).end).toBe('gave up');
	});
});
