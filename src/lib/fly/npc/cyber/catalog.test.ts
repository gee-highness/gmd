import { describe, expect, it } from 'vitest';
import { BASE_STATS, OPTIONS, SLOTS, combinations, defaultCyber, optionOf, rollCyber, sanitizeCyber, statsOf } from './catalog';
import { drawable, isApproved, pendingCount, setApproved } from './approval';

describe('cyborg catalogue', () => {
	it('has well over a thousand bodies and every slot has choices', () => {
		expect(combinations()).toBeGreaterThan(1000);
		for (const s of SLOTS) expect(OPTIONS[s].length).toBeGreaterThanOrEqual(4);
	});
	it('has unique option ids per slot', () => {
		for (const s of SLOTS) expect(new Set(OPTIONS[s].map((o) => o.id)).size).toBe(OPTIONS[s].length);
	});
	it('sanitises junk to a valid body', () => {
		const c = sanitizeCyber({ head: 'nope', legs: 7, plate: 'zzz' });
		for (const s of SLOTS) expect(OPTIONS[s].some((o) => o.id === c[s])).toBe(true);
		expect(c.plate).toMatch(/^#?[0-9a-f]{6}$/i);
	});
	it('rolls are deterministic and differ between seeds', () => {
		expect(rollCyber(7)).toEqual(rollCyber(7));
		const seen = new Set(Array.from({ length: 200 }, (_, i) => JSON.stringify(rollCyber(i * 977 + 3))));
		expect(seen.size).toBeGreaterThan(190);
	});
	it('parts change how the body plays', () => {
		const base = statsOf({ ...defaultCyber(), legs: 'sleek', back: 'none' }), jets = statsOf({ ...defaultCyber(), legs: 'jets' });
		expect(base.stats.speed).toBeGreaterThan(0);
		expect(jets.stats.jets).toBeGreaterThan(base.stats.jets);
		expect(jets.abilities.length).toBeGreaterThan(base.abilities.length - 1);
		expect(statsOf(defaultCyber()).stats.mass).toBeGreaterThanOrEqual(BASE_STATS.mass);
	});
	it('an unknown id is an empty option', () => {
		const o = optionOf('legs', 'ghost');
		expect(o.abilities ?? []).toEqual([]);
	});
});

describe('approval gate', () => {
	it('shows nothing that is not approved, blank options need no approval', () => {
		const c = { ...defaultCyber(), chest: 'reactor', legs: 'jets' };
		const none = drawable(c, {});
		expect(none.chest).toBe('');
		expect(none.legs).toBe('');
		expect(isApproved('head', 'clean', {})).toBe(true);
		let a = setApproved({}, 'chest', 'reactor', true);
		expect(drawable(c, a).chest).toBe('reactor');
		expect(drawable(c, a).legs).toBe('');
		a = setApproved(a, 'chest', 'reactor', false);
		expect(drawable(c, a).chest).toBe('');
	});
	it('rolls only draw approved parts when asked', () => {
		const a = setApproved(setApproved({}, 'chest', 'plate', true), 'legs', 'sleek', true);
		const c = rollCyber(5, (s, id) => isApproved(s, id, a));
		expect(['plate']).toContain(c.chest === '' ? 'plate' : c.chest);
		expect(['sleek']).toContain(c.legs === '' ? 'sleek' : c.legs);
	});
	it('counts what is waiting for a decision', () => {
		expect(pendingCount({})).toBeGreaterThan(50);
		let a = {};
		for (const s of SLOTS) for (const o of OPTIONS[s]) a = setApproved(a, s, o.id, true);
		expect(pendingCount(a)).toBe(0);
	});
});
