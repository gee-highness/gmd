import { describe, expect, it } from 'vitest';
import { hohmann, hyperbolicBurn, planRoute, transfer } from './route';
import { muOf } from '../worlds/frames';
const jd = 2461000, ship = { ispS: 3000, dryKg: 10000, fuelKg: 40000 };
describe('route plotter', () => {
	it('Hohmann: LEO to GEO is ~3.9 km/s in ~5.3 h', () => { const mu = muOf('Earth'), [dv, t] = hohmann(mu, 6.678e6, 4.2164e7); expect(dv).toBeGreaterThan(3800); expect(dv).toBeLessThan(4100); expect(t / 3600).toBeGreaterThan(5); expect(t / 3600).toBeLessThan(5.6); });
	it('hyperbolic burn is more than the circular speed difference but less than escape speed', () => { const mu = muOf('Earth'), b = hyperbolicBurn(mu, 6.6e6, 3000); expect(b).toBeGreaterThan(3000); expect(b).toBeLessThan(6000); });
	it('Earth to Mars costs more than Earth to Moon; far worlds take years', () => {
		const em = transfer('Earth', 'Moon', jd), ea = transfer('Earth', 'Mars', jd), ep = transfer('Earth', 'Pluto', jd); expect(ea[0]).toBeGreaterThan(em[0]); expect(ea[1] / 86400).toBeGreaterThan(150); expect(ea[1] / 86400).toBeLessThan(400); expect(ep[1] / 86400 / 365).toBeGreaterThan(15);
		expect(transfer('Earth', 'Earth', jd)).toEqual([0, 0]);
	});
	it('a moon-to-moon trip in one system is a cheap local transfer', () => { const [dv, t] = transfer('Io', 'Europa', jd); expect(dv).toBeLessThan(5000); expect(t / 86400).toBeLessThan(5); });
	it('plans multi-leg routes and flags infeasible legs', () => {
		const p = planRoute(['Earth', 'Moon', 'Mars', 'Jupiter'], jd, ship); expect(p.legs.length).toBe(3); expect(p.totalDays).toBeGreaterThan(300); expect(p.refuelAt).toEqual(['Moon', 'Mars']);
		const weak = planRoute(['Earth', 'Mars'], jd, { ispS: 300, dryKg: 10000, fuelKg: 5000 }); expect(weak.feasible).toBe(false); expect(weak.legs[0].note).toMatch(/needs/);
	});
});
describe('torch ships', () => {
	it('a 2 g torch crosses to Mars in days, not months', () => { const p = planRoute(['Earth', 'Mars'], jd, { ispS: 1e6, dryKg: 10000, fuelKg: 40000, accel: 19.6 }); expect(p.legs[0].days).toBeGreaterThan(1); expect(p.legs[0].days).toBeLessThan(30); expect(p.feasible).toBe(true); });
});
