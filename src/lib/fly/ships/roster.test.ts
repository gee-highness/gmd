import { describe, expect, it } from 'vitest';
import { ROSTER, byCareer, qualifies, signatures, rosterById, CLASS_NEEDS } from './roster';
import { FLEET } from '../game/fleet';
describe('roster', () => {
	it('has unique ids and all six careers plus starters', () => {
		expect(new Set(ROSTER.map((s) => s.id)).size).toBe(ROSTER.length);
		for (const c of ['military', 'transport', 'exploration', 'industrial', 'support', 'competition'] as const) expect(byCareer(c).length).toBeGreaterThan(0);
	});
	it('covers every FLEET ship', () => { for (const f of FLEET) expect(rosterById(f.id), f.id).toBeTruthy(); });
	it('bigger size means more mass', () => { const a = rosterById('shrike')!, b = rosterById('frigate')!, c = rosterById('bulwark')!; expect(a.mass).toBeLessThan(b.mass); expect(b.mass).toBeLessThan(c.mass); });
	it('qualification', () => {
		expect(qualifies(rosterById('kestrel')!, CLASS_NEEDS.security)).not.toEqual([]);
		expect(qualifies(rosterById('harrier')!, CLASS_NEEDS.security)).toEqual([]);
		expect(qualifies(rosterById('scrapper')!, CLASS_NEEDS.salvage)).toEqual([]);
		expect(qualifies(rosterById('meridian')!, { cargoT: 1000 })).toEqual([]);
	});
	it('signatures grow with heat and size', () => {
		const s = rosterById('shrike')!, b = rosterById('bulwark')!;
		expect(signatures(s, 1, 0.2).ir).toBeGreaterThan(signatures(s, 0, 0.2).ir);
		expect(signatures(b, 0.5, 0.5).em).toBeGreaterThan(signatures(s, 0.5, 0.5).em);
	});
});
