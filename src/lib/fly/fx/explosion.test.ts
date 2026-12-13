import { describe, expect, it } from 'vitest';
import { blastRadius, brightness, finished, fireballRadius, makeExplosion, overpressure, shipExplosionEnergy, soundDelay, stepExplosion, TNT } from './explosion';
const mass = 6000, v: [number, number, number] = [100, 20, -5];
describe('explosions', () => {
	it('fragments conserve momentum and carry the stated share of energy', () => {
		const e = makeExplosion(1, [0, 0, 0], v, 5e9, mass, 0, 7); const p = [0, 0, 0]; let ke = 0; for (const d of e.debris) { for (let i = 0; i < 3; i++) p[i] += d.mass * d.vel[i]; ke += 0.5 * d.mass * (((d.vel[0] - v[0]) ** 2) + (d.vel[1] - v[1]) ** 2 + (d.vel[2] - v[2]) ** 2); }
		for (let i = 0; i < 3; i++) expect(p[i]).toBeCloseTo(mass * v[i], 0); expect(ke).toBeGreaterThan(5e9 * 0.3 * 0.9); expect(ke).toBeLessThan(5e9 * 0.35 * 1.05); expect(e.debris.reduce((a, d) => a + d.mass, 0)).toBeCloseTo(mass, 3);
	});
	it('deterministic', () => { expect(makeExplosion(1, [0, 0, 0], v, 1e9, mass, 0, 3).debris[5].vel).toEqual(makeExplosion(1, [0, 0, 0], v, 1e9, mass, 0, 3).debris[5].vel); });
	it('smaller fragments fly faster', () => { const e = makeExplosion(1, [0, 0, 0], [0, 0, 0], 5e9, mass, 0, 4); const s = [...e.debris].sort((a, b) => a.mass - b.mass); const sp = (d: typeof s[0]) => Math.hypot(...d.vel); expect(sp(s[0])).toBeGreaterThan(sp(s[s.length - 1])); });
	it('vacuum: no blast wave, no sound, flash fades fast, debris never slows', () => {
		const e = makeExplosion(1, [0, 0, 0], [0, 0, 0], 5e9, mass, 0, 5); expect(e.vacuum).toBe(true); expect(blastRadius(e)).toBe(0); expect(soundDelay(100, true)).toBe(Infinity); expect(overpressure(5e9, 50, 0)).toBe(0);
		const sp0 = Math.hypot(...e.debris[0].vel); for (let i = 0; i < 100; i++) stepExplosion(e, 0.05); expect(Math.hypot(...e.debris[0].vel)).toBeCloseTo(sp0, 6); expect(e.flash).toBeLessThan(0.01);
	});
	it('air: Sedov fireball grows as t^(2/5), debris decelerates, sound lags, overpressure falls with distance', () => {
		const e = makeExplosion(1, [0, 0, 0], [0, 0, 0], 5e9, mass, 1.225, 6); e.t = 1; const r1 = fireballRadius(e); e.t = 32; expect(fireballRadius(e) / r1).toBeCloseTo(4, 1);
		const f = makeExplosion(1, [0, 0, 0], [0, 0, 0], 5e9, mass, 1.225, 6); const sp0 = Math.hypot(...f.debris[3].vel); for (let i = 0; i < 40; i++) stepExplosion(f, 0.05); expect(Math.hypot(...f.debris[3].vel)).toBeLessThan(sp0);
		expect(soundDelay(3400, false)).toBeCloseTo(10); expect(overpressure(5e9, 50)).toBeGreaterThan(overpressure(5e9, 500));
	});
	it('debris cools and the effect ends', () => { const e = makeExplosion(1, [0, 0, 0], [0, 0, 0], 1e9, mass, 0, 2); const t0 = e.debris[0].temp; for (let i = 0; i < 200; i++) stepExplosion(e, 0.05); expect(e.debris[0].temp).toBeLessThan(t0); expect(finished(e)).toBe(true); expect(brightness({ ...e, t: 0 })).toBe(1); });
	it('a loaded tanker is far more energetic than an empty fighter', () => { expect(shipExplosionEnergy(40000, 60000, 0)).toBeGreaterThan(shipExplosionEnergy(5000, 0, 0) * 50); expect(shipExplosionEnergy(5000, 3000, 0) / TNT).toBeGreaterThan(1); });
});
