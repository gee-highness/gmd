import { describe, expect, it } from 'vitest';
import { DEBRIS_COUNT, debrisField, debrisNearRadius, debrisState, impactDamage } from './debris';
import { muOf, radiusOf } from './frames';
describe('debris', () => {
	it('is deterministic and has the real mix', () => {
		const d = debrisField(); expect(d.length).toBe(DEBRIS_COUNT); expect(debrisField()).toBe(d);
		const f = (k: string) => d.filter((x) => x.kind === k).length / d.length; expect(f('rocket-body')).toBeGreaterThan(0.05); expect(f('rocket-body')).toBeLessThan(0.13); expect(f('defunct-satellite')).toBeGreaterThan(0.15); expect(f('fragment')).toBeGreaterThan(0.5);
	});
	it('most debris is in low orbit, peaking 800-900 km; a GEO ring exists', () => {
		const d = debrisField(), R = radiusOf('Earth'), alt = (x: { r: number }) => (x.r - R) / 1000; const leo = d.filter((x) => alt(x) < 2000).length / d.length; expect(leo).toBeGreaterThan(0.85);
		const bins = [4, 5, 6, 7, 8, 9].map((b) => d.filter((x) => alt(x) >= b * 100 && alt(x) < b * 100 + 100).length); expect(bins.indexOf(Math.max(...bins))).toBe(4); expect(d.filter((x) => alt(x) > 35000).length).toBeGreaterThan(300);
	});
	it('clusters at 98° inclination and every orbit is circular at its radius with circular speed', () => {
		const d = debrisField(), sun = d.filter((x) => Math.abs((x.incRad * 180) / Math.PI - 98.5) < 2).length / d.length; expect(sun).toBeGreaterThan(0.2);
		const mu = muOf('Earth'), x = d[5], s = debrisState(x, 2460000, mu); expect(Math.hypot(...s.pos)).toBeCloseTo(x.r, -1); expect(Math.hypot(...s.vel)).toBeCloseTo(Math.sqrt(mu / x.r), 2);
	});
	it('pre-filter by radius and damage scale', () => { expect(debrisNearRadius(radiusOf('Earth') + 8.5e5, 1e5).length).toBeGreaterThan(500); expect(impactDamage(0.1, 10000)).toBeGreaterThan(100); expect(impactDamage(0.0005, 10000)).toBeLessThan(5); expect(impactDamage(2000, 10000)).toBe(5000); });
});
