import { describe, expect, it } from 'vitest';
import { burnTime, dvLeft, dvOf, orbitInfo, planNode, presetRaise } from './maneuver';
import { type SpaceState, G0 } from './spaceflight';
import { muOf } from '../worlds/frames';
const mu = muOf('Earth'), r0 = 6_771_000, v0 = Math.sqrt(mu / r0);
const mk = (): SpaceState => ({ jd: 2460000, ref: 'Earth', pos: [r0, 0, 0], vel: [0, v0, 0], landed: null, ship: { dryKg: 1000, fuelKg: 1000, thrustN: 20000, ispS: 300, cdA: 1 } });
describe('maneuver', () => {
	it('circular orbit has e≈0 and the right period', () => { const o = orbitInfo(mu, [r0, 0, 0], [0, v0, 0]); expect(o.e).toBeLessThan(1e-6); expect(o.period).toBeCloseTo(2 * Math.PI * Math.sqrt(r0 ** 3 / mu), 0); });
	it('prograde burn raises the apoapsis, leaves the periapsis', () => { const p = planNode(mk(), { inS: 0, prograde: 100, normal: 0, radial: 0 }); expect(p.after.apo).toBeGreaterThan(p.before.apo + 1e5); expect(p.after.peri).toBeCloseTo(r0, -2); });
	it('normal burn changes inclination only', () => { const p = planNode(mk(), { inS: 0, prograde: 0, normal: 500, radial: 0 }); expect(p.after.inc).toBeGreaterThan(0.05); expect(p.after.peri).toBeLessThan(p.before.peri + 1); });
	it('Tsiolkovsky and burn time agree', () => { const s = mk(); expect(dvLeft(s)).toBeCloseTo(300 * G0 * Math.log(2), 3); const dv = 200, t = burnTime(s, dv); expect(t).toBeGreaterThan(dv * 2000 / 20000 * 0.9); expect(t).toBeLessThan(dv * 2000 / 20000 * 1.1); });
	it('Hohmann raise preset reaches the target apoapsis', () => { const s = mk(), n = presetRaise(s, 'apo', 8_000_000), p = planNode(s, n); expect(p.after.apo).toBeCloseTo(8_000_000, -3); expect(dvOf(n)).toBeGreaterThan(0); });
});
import { flyNode } from './maneuver';
import { stepSpace } from './spaceflight';
describe('flying a node', () => {
	it('delivers the planned Δv and the predicted orbit', () => {
		const s = mk(); s.ship.fuelKg = 3000; const n = { inS: 100, prograde: 150, normal: 0, radial: 0 }, plan = planNode(s, n); let done = 0, g = 0;
		while (g++ < 20000) { const f = flyNode(s, n, done); if (f.done) break; n.inS -= 0.5; const m0 = s.ship.fuelKg; stepSpace(s, { dir: f.dir, throttle: f.throttle }, 0.5); if (f.throttle > 0) done += (20000 * f.throttle * 0.5) / (s.ship.dryKg + (s.ship.fuelKg + m0) / 2); }
		expect(done).toBeGreaterThan(149); const o = orbitInfo(mu, s.pos, s.vel); expect(Math.abs(o.apo - plan.after.apo) / plan.after.apo).toBeLessThan(0.05);
	});
});
import { orbitPath } from './maneuver';
describe('orbitPath', () => {
	it('circle: all points at the radius; ship on it', () => { const m = orbitPath(mu, [r0, 0, 0], [0, v0, 0]); for (const [x, y] of m.pts) expect(Math.hypot(x, y)).toBeCloseTo(r0, -1); expect(Math.hypot(...m.ship)).toBeCloseTo(r0, -1); });
	it('ellipse: periapsis and apoapsis on the x axis', () => { const m = orbitPath(mu, [r0, 0, 0], [0, v0 * 1.1, 0]); expect(m.peri[0]).toBeCloseTo(r0, -2); expect(m.apo![0]).toBeLessThan(-r0 * 1.2); expect(m.bound).toBe(true); });
	it('hyperbola is unbound and finite', () => { const m = orbitPath(mu, [r0, 0, 0], [0, v0 * 1.6, 0]); expect(m.bound).toBe(false); expect(m.apo).toBeNull(); expect(m.pts.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y))).toBe(true); });
});
