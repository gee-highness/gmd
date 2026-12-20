import { describe, expect, it } from 'vitest';
import { marketOf, newSave } from './career';
import { passTime } from './warp';

describe('travel time', () => {
	it('advances the day, restores markets and cools the wanted level', () => {
		const s = newSave(), m = marketOf(s, 'moon-tycho'), id = Object.keys(m.stock)[0];
		m.stock[id] = 0; s.wanted.heat = 50;
		expect(passTime(s, 10)).toBe(true);
		expect(s.day).toBe(10); expect(m.stock[id]).toBeGreaterThan(m.eq[id] * 0.5); expect(s.wanted.heat).toBeLessThan(50);
		expect(passTime(s, 0.001)).toBe(false); expect(passTime(s, -5)).toBe(false); expect(passTime(s, NaN)).toBe(false);
	});
});
