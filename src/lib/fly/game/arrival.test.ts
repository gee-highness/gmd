import { describe, expect, it } from 'vitest';
import { settle, type ArrivalIn } from './arrival';
const base: ArrivalIn = { verdict: 'ok', contractPay: 1000, fuelUsedPct: 60, hullPct: 100, shipValue: 10000, insurance: 0.6, credits: 500, insured: true };
describe('arrival', () => {
	it('ok pays in full', () => expect(settle(base).credits).toBe(1500));
	it('perfect adds bonuses', () => { const o = settle({ ...base, verdict: 'perfect', fuelUsedPct: 30 }); expect(o.bonus).toBe(200); expect(o.credits).toBe(1700); });
	it('hard cuts pay and bills repairs', () => { const o = settle({ ...base, verdict: 'hard', hullPct: 50 }); expect(o.pay).toBe(700); expect(o.repair).toBe(1000); expect(o.credits).toBe(200); });
	it('crash insured pays out less rescue', () => { const o = settle({ ...base, verdict: 'crash' }); expect(o.lost).toBe(true); expect(o.payout).toBe(6000); expect(o.credits).toBe(6300); });
	it('crash uninsured broke never negative', () => { const o = settle({ ...base, verdict: 'crash', insured: false, credits: 50 }); expect(o.credits).toBe(0); expect(o.rescueFee).toBe(50); });
});
