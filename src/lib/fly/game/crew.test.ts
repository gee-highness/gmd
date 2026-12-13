import { describe, expect, it } from 'vitest';
import type { CrewMember } from './crew';
import { afterTrip, completeLoyalty, fire, hire, hireCost, loyaltyMission, payWages, perks, seats, wageOf } from './crew';
describe('crew', () => {
	it('needs a free seat and the signing fee', () => {
		expect(seats('kestrel')).toBeGreaterThanOrEqual(0);
		const solo = hire([], 99999, 'hannah', 'kestrel'); if (seats('kestrel') === 0) expect(solo.error).toMatch(/solo/);
		const big = 'odyssey'; if (seats(big) > 0) { expect(hire([], 10, 'hannah', big).error).toMatch(/fee/); const h = hire([], 99999, 'hannah', big); expect(h.crew).toHaveLength(1); expect(h.credits).toBe(99999 - hireCost(5)); expect(hire(h.crew, h.credits, 'hannah', big).error).toMatch(/aboard/); }
	});
	const m: CrewMember = { id: 'hannah', role: 'scientist', skill: 5, loyalty: 20, trips: 0, missionDone: false, unpaid: 0 };
	it('wages: paid keeps loyalty; unpaid drops it and they quit at zero', () => {
		expect(payWages([m], 1000, 1).credits).toBe(1000 - wageOf(m));
		const r = payWages([{ ...m, loyalty: 6 }], 0, 1); expect(r.quit).toEqual(['hannah']); expect(r.crew).toHaveLength(0);
	});
	it('trips build loyalty, capped at 100, and unlock a personal mission at 50', () => {
		let c = [m]; for (let i = 0; i < 10; i++) c = afterTrip(c); expect(c[0].loyalty).toBeGreaterThanOrEqual(50); expect(loyaltyMission(c[0])?.id).toBe('loyal:hannah'); expect(loyaltyMission(m)).toBeNull();
		for (let i = 0; i < 100; i++) c = afterTrip(c); expect(c[0].loyalty).toBe(100);
	});
	it('completing the mission devotes the member', () => { const d = completeLoyalty([{ ...m, loyalty: 60, skill: 3 }], 'loyal:hannah')[0]; expect(d.loyalty).toBe(100); expect(d.skill).toBe(4); expect(d.missionDone).toBe(true); expect(loyaltyMission(d)).toBeNull(); });
	it('perks scale with skill and loyalty', () => { const lo = perks([m]).scanMul, hi = perks([{ ...m, loyalty: 100 }]).scanMul; expect(lo).toBeGreaterThan(1); expect(hi).toBeGreaterThan(lo); expect(perks([]).scanMul).toBe(1); });
	it('fire removes', () => expect(fire([m], 'hannah')).toEqual([]));
});
