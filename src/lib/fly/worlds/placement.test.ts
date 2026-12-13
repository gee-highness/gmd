import { describe, expect, it } from 'vitest';
import { MAX_MEMBERS, placedFor, stateOf } from './placement';
import { muOf, radiusOf } from './frames';
describe('satellite placement', () => {
	it('Earth has many orbiters, constellations are capped, the Sun has none', () => { const e = placedFor('Earth'); expect(e.length).toBeGreaterThan(40); expect(e.filter((p) => p.sat.id === 'leo-mega').length).toBe(MAX_MEMBERS); expect(placedFor('Sun')).toEqual([]); expect(placedFor('Moon').length).toBeGreaterThan(0); });
	it('state is a circular orbit at the right radius with the circular speed, and moves', () => {
		const mu = muOf('Earth'), p = placedFor('Earth').find((q) => q.sat.id === 'iss')!, a = stateOf(p, 2460000, mu), b = stateOf(p, 2460000.01, mu);
		expect(Math.hypot(...a.pos)).toBeCloseTo(radiusOf('Earth') + 420e3, -1); expect(Math.hypot(...a.vel)).toBeCloseTo(Math.sqrt(mu / p.r), 3); expect(a.pos[0] * a.vel[0] + a.pos[1] * a.vel[1] + a.pos[2] * a.vel[2]).toBeCloseTo(0, -3); expect(a.pos).not.toEqual(b.pos);
	});
	it('inclination shows up as a max |z|', () => { const mu = muOf('Earth'), p = placedFor('Earth').find((q) => q.sat.id === 'iss')!; let mz = 0; for (let i = 0; i < 100; i++) mz = Math.max(mz, Math.abs(stateOf(p, 2460000 + i * 0.001, mu).pos[2])); expect(mz).toBeGreaterThan(p.r * Math.sin(0.9) * 0.95); expect(mz).toBeLessThanOrEqual(p.r * Math.sin(p.incRad) + 1); });
});
