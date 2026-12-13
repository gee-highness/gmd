import { describe, expect, it } from 'vitest';
import { featuresOf, launchProbe, newScan, scanCeiling, scanRate, stepScan } from './scan';
describe('orbital scan', () => {
	it('features are deterministic, sorted richest first, 5..9 per body', () => { const a = featuresOf('Moon'), b = featuresOf('Moon'); expect(a).toEqual(b); expect(a.length).toBeGreaterThanOrEqual(5); expect(a.length).toBeLessThanOrEqual(9); for (let i = 1; i < a.length; i++) expect(a[i - 1].richness).toBeGreaterThanOrEqual(a[i].richness); expect(featuresOf('Mars')).not.toEqual(a); });
	it('needs to be low enough; more scanners are faster; bigger worlds slower', () => {
		const st = newScan(); expect(stepScan(st, 'Moon', scanCeiling('Moon', 1) * 1.5, 1, 100).gained).toBe(0); expect(stepScan(st, 'Moon', 1e5, 1, 100).gained).toBeGreaterThan(0);
		expect(scanRate('Moon', 4)).toBeCloseTo(scanRate('Moon', 1) * 4, 9); expect(scanRate('Mars', 1)).toBeLessThan(scanRate('Moon', 1));
	});
	it('reveals as coverage grows and pays once on completion', () => {
		const st = newScan(); let rev = 0, paid = 0, t = 0; while (!st.paid && t++ < 5000) { const s = stepScan(st, 'Moon', 1e5, 2, 1); rev += s.revealed.length; if (s.reward) paid++; }
		expect(st.coverage).toBe(1); expect(paid).toBe(1); expect(rev).toBe(featuresOf('Moon').length); expect(stepScan(st, 'Moon', 1e5, 2, 100).reward).toBeNull();
	});
	it('probes add 20% and run out', () => { const st = newScan(); for (let i = 0; i < 5; i++) expect(launchProbe(st, 'Moon', 1e5, 1).ok).toBe(true); expect(st.coverage).toBeCloseTo(1, 6); const s = newScan(); s.probes = 0; expect(launchProbe(s, 'Moon', 1e5, 1).ok).toBe(false); });
});
