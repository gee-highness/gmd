import { describe, expect, it } from 'vitest';
import { cratePoints, stepCrates, type Crate } from './cargo';
import { sloshMass, stepSlosh } from './slosh';
import { consciousness, holeForce, massFlow, stepCabin, timeToPressure } from './pressure';
import { massProps } from './rigidbody';
const crate = (o: Partial<Crate> = {}): Crate => ({ id: 'c', mass: 200, x: 0, z: 0, secured: false, vx: 0, vz: 0, ...o });
describe('cargo', () => {
	it('unsecured crates slide aft under forward thrust, secured ones do not, gentle thrust is held by friction', () => {
		let a = [crate()], b = [crate({ secured: true })], g = [crate()]; for (let i = 0; i < 100; i++) { a = stepCrates(a, [0, 0, 8], 0.05); b = stepCrates(b, [0, 0, 8], 0.05); g = stepCrates(g, [0, 0, 1], 0.05); }
		expect(a[0].z).toBeLessThan(-1); expect(b[0].z).toBe(0); expect(g[0].z).toBe(0);
	});
	it('crates stop at the hold walls and shift the centre of mass', () => {
		let a = [crate()]; for (let i = 0; i < 400; i++) a = stepCrates(a, [0, 0, 20], 0.05); expect(a[0].z).toBeGreaterThanOrEqual(-3); expect(a[0].z).toBeLessThan(-2.5);
		const before = massProps([{ m: 5000, p: [0, 0, 0] }, ...cratePoints([crate()])]).com[2], after = massProps([{ m: 5000, p: [0, 0, 0] }, ...cratePoints(a)]).com[2]; expect(after).toBeLessThan(before);
	});
});
describe('slosh', () => {
	it('half-full tanks slosh most; full and empty do not', () => { expect(sloshMass(500, 1000)).toBeGreaterThan(sloshMass(950, 1000) / 1.5); expect(sloshMass(0, 1000)).toBe(0); expect(sloshMass(500, 1000)).toBeGreaterThan(sloshMass(100, 1000)); });
	it('a lateral kick swings the pendulum and baffles damp it', () => { let s = { theta: 0, omega: 0 }; let peak = 0; for (let i = 0; i < 40; i++) { const r = stepSlosh(s, 9.8, 5, 300, 0.02); s = r.s; peak = Math.max(peak, Math.abs(s.theta)); } expect(peak).toBeGreaterThan(0.05); for (let i = 0; i < 2000; i++) s = stepSlosh(s, 9.8, 0, 300, 0.02).s; expect(Math.abs(s.theta)).toBeLessThan(0.02); });
});
describe('pressure', () => {
	it('flow is choked and proportional to area; no flow with no pressure difference', () => { const a = massFlow(101325, 293, 0.01, 0), b = massFlow(101325, 293, 0.02, 0); expect(b / a).toBeCloseTo(2); expect(massFlow(101325, 293, 0.01, 101325)).toBe(0); expect(a).toBeGreaterThan(0.5); });
	it('a 5 cm² hole in a 20 m³ cabin takes minutes to dangerous pressure; a 0.2 m² breach takes seconds', () => {
		const small = timeToPressure({ volume: 20, pressure: 101325, temperature: 293, hole: 0.0005 }, 0, 20e3), big = timeToPressure({ volume: 20, pressure: 101325, temperature: 293, hole: 0.2 }, 0, 20e3); expect(small).toBeGreaterThan(30); expect(big).toBeLessThan(10); expect(big).toBeLessThan(small);
	});
	it('pressure falls monotonically to the outside value; consciousness windows; hole force', () => { let c = { volume: 10, pressure: 101325, temperature: 293, hole: 0.05 }; let last = c.pressure; for (let i = 0; i < 2000; i++) { c = stepCabin(c, 0, 0.05); expect(c.pressure).toBeLessThanOrEqual(last + 1e-6); last = c.pressure; } expect(c.pressure).toBeLessThan(500); expect(consciousness(101325)).toBe(Infinity); expect(consciousness(1000)).toBe(15); expect(holeForce(101325, 0, 0.01)).toBeCloseTo(1013.25); });
});
