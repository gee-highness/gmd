import { describe, expect, it } from 'vitest';
import { capitalParts, damagePart, decide, flankDir } from './tactics';

describe('enemy tactics', () => {
	const base = { hullFrac: 1, rangeM: 3000, weaponRangeM: 1000, alliesNear: 0, callsMade: 0, t: 0, id: 0 };
	it('closes in, falls back when hurt, and calls for help once', () => {
		expect(decide(base)).toBe('approach'); expect(decide({ ...base, hullFrac: 0.1 })).toBe('retreat'); expect(decide({ ...base, hullFrac: 0.4, rangeM: 500 })).toBe('callBackup'); expect(decide({ ...base, hullFrac: 0.4, callsMade: 1, rangeM: 300 })).toBe('hold');
	});
	it('pairs split to flank on alternate beats', () => { const a = decide({ ...base, rangeM: 900, alliesNear: 1, id: 0 }), b = decide({ ...base, rangeM: 900, alliesNear: 1, id: 1 }); expect([a, b]).toContain('flank'); expect(a).not.toBe(b); });
	it('flank direction is perpendicular and unit length', () => { const d = flankDir([100, 0, 0], 1); expect(d[0] * 100).toBeCloseTo(0, 6); expect(Math.hypot(...d)).toBeCloseTo(1, 6); });
	it('capital ship parts disable one by one and the reactor kills it', () => { const p = capitalParts(1000); expect(damagePart(p, 'engines', 500).disabled).toBe(true); expect(damagePart(p, 'turrets', 10).disabled).toBe(false); expect(damagePart(p, 'reactor', 1000).destroyed).toBe(true); });
});
