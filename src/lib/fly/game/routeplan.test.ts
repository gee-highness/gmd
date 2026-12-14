import { describe, expect, it } from 'vitest';
import { feasible, plan, type Leg } from './routeplan';
const L: Leg[] = [{ from: 'earth', to: 'leo', dv: 9400, hours: 0.2 }, { from: 'leo', to: 'moon', dv: 3900, hours: 72 }, { from: 'earth', to: 'moon', dv: 15000, hours: 80 }, { from: 'leo', to: 'geo', dv: 3800, hours: 5 }, { from: 'geo', to: 'moon', dv: 1500, hours: 90 }];
describe('routeplan', () => {
	it('cheapest by dv', () => { const p = plan(L, 'earth', 'moon')!; expect(p.path).toEqual(['earth', 'leo', 'moon']); expect(p.dv).toBe(13300); });
	it('fastest by hours', () => { expect(plan(L, 'earth', 'moon', 'hours')!.path).toEqual(['earth', 'leo', 'moon']); expect(plan(L, 'earth', 'moon', 'hours')!.hours).toBeCloseTo(72.2); });
	it('no route and same node', () => { expect(plan(L, 'moon', 'earth')).toBeNull(); expect(plan(L, 'leo', 'leo')!.dv).toBe(0); });
	it('feasibility with reserve', () => { const p = plan(L, 'earth', 'moon'); expect(feasible(p, 15000)).toBe(true); expect(feasible(p, 14500)).toBe(false); expect(feasible(p, 15000, 0.2)).toBe(false); expect(feasible(null, 99999)).toBe(false); });
});
