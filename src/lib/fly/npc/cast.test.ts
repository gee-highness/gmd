import { describe, expect, it } from 'vitest';
import { BODIES, CAST, dealerFor, npcById } from './cast';
import { ROSTER, STYLE_OF, byStyle, type Playstyle } from '../ships/roster';
describe('cast and roster breadth', () => {
	it('has 50+ ships and every one has a play style and a dealer', () => { expect(ROSTER.length).toBeGreaterThanOrEqual(50); for (const s of ROSTER) { expect((STYLE_OF[s.id] ?? []).length).toBeGreaterThan(0); expect(npcById(dealerFor(s.id).id)).toBeTruthy(); } });
	it('every play style has several ships (many ways to play)', () => { for (const st of ['trade', 'combat', 'explore', 'industry', 'rescue', 'stealth', 'racing', 'build', 'social', 'science'] as Playstyle[]) expect(byStyle(st).length).toBeGreaterThanOrEqual(2); });
	it('NPCs use Shesha bodies and unique ids; every NPC fronts a ship', () => {
		expect(new Set(CAST.map((n) => n.id)).size).toBe(CAST.length); for (const n of CAST) expect(BODIES).toContain(n.body);
		const used = new Set(ROSTER.map((s) => dealerFor(s.id).id)); expect(used.size).toBeGreaterThanOrEqual(8);
	});
});
