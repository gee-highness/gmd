import { describe, expect, it } from 'vitest';
import { angularMomentum, attitudeError, boxInertia, massProps, qMul, qRot, rotEnergy, shipMasses, stepBody, type Body, type M3, type Q, type V3 } from './rigidbody';
import { allocate, netForceTorque, standardLayout } from './thrusters';
import { attitudeTorque, gainsFor, limitVelocity } from './attitude';
import { J2, density, dragAccel, gravityGradient, j2Accel, srpAccel, tidalAccel } from './forces';
const diag = (a: number, b: number, c: number): M3 => [a, 0, 0, 0, b, 0, 0, 0, c];
const id: Q = [0, 0, 0, 1];
describe('rigid body', () => {
	it('torque-free motion conserves angular momentum and energy (asymmetric top)', () => {
		const I = diag(1, 2, 3); let b: Body = { q: id, w: [0.3, 2, 0.1] }; const L0 = angularMomentum(b, I), E0 = rotEnergy(b, I);
		for (let i = 0; i < 20000; i++) b = stepBody(b, [0, 0, 0], I, 0.001);
		const L = angularMomentum(b, I); expect(Math.hypot(L[0] - L0[0], L[1] - L0[1], L[2] - L0[2])).toBeLessThan(1e-6); expect(Math.abs(rotEnergy(b, I) - E0)).toBeLessThan(1e-6);
	});
	it('tennis-racket effect: spin about the intermediate axis is unstable, about the major axis is stable', () => {
		const I = diag(1, 2, 3); const run = (w: V3) => { let b: Body = { q: id, w }; let flips = 0, last = Math.sign(w[1]); for (let i = 0; i < 30000; i++) { b = stepBody(b, [0, 0, 0], I, 0.001); const s = Math.sign(b.w[1]); if (s !== last && Math.abs(b.w[1]) > 0.5) { flips++; last = s; } } return flips; };
		expect(run([0.01, 2, 0.01])).toBeGreaterThan(0); expect(run([2, 0.01, 0.01])).toBe(0);
	});
	it('constant torque gives angular acceleration tau/I', () => { let b: Body = { q: id, w: [0, 0, 0] }; for (let i = 0; i < 1000; i++) b = stepBody(b, [10, 0, 0], diag(5, 5, 5), 0.001); expect(b.w[0]).toBeCloseTo(2, 3); });
	it('parallel axis theorem and centre of mass', () => { const p = massProps([{ m: 1, p: [1, 0, 0] }, { m: 1, p: [-1, 0, 0] }]); expect(p.com).toEqual([0, 0, 0]); expect(p.inertia[4]).toBeCloseTo(2); expect(p.inertia[8]).toBeCloseTo(2); expect(p.inertia[0]).toBeCloseTo(0); expect(boxInertia(12, 1, 1, 1)[0]).toBeCloseTo(2); });
	it('burning fuel shifts the centre of mass and lowers inertia', () => { const full = massProps(shipMasses(12, 5000, 3000)), empty = massProps(shipMasses(12, 5000, 0)); expect(full.com[2]).toBeLessThan(empty.com[2]); expect(full.mass).toBeGreaterThan(empty.mass); expect(full.inertia[0]).toBeGreaterThan(empty.inertia[0]); });
	it('attitude error is the shortest arc', () => { const a = Math.PI * 0.9, t: Q = [0, Math.sin(a / 2), 0, Math.cos(a / 2)]; const e = attitudeError(id, t); expect(e[1]).toBeCloseTo(a, 5); const neg: Q = [0, -t[1], 0, -t[3]]; expect(attitudeError(id, neg)[1]).toBeCloseTo(a, 5); /* q and -q are the same rotation */ const t2: Q = [0, Math.sin(-a / 2), 0, Math.cos(a / 2)]; expect(attitudeError(id, t2)[1]).toBeCloseTo(-a, 5); });
	it('quaternion rotation of the nose', () => { const q: Q = [0, Math.sin(Math.PI / 4), 0, Math.cos(Math.PI / 4)]; const v = qRot(q, [0, 0, 1]); expect(v[0]).toBeCloseTo(1); expect(qMul(id, q)).toEqual(q); });
});
describe('thrusters and control', () => {
	it('symmetric layout makes no net torque; one-sided firing does', () => {
		const L = standardLayout(12, 50_000, 800); const com: V3 = [0, 0, 0]; L.filter((t) => t.group === 'main').forEach((t) => (t.level = 1)); const n = netForceTorque(L, com); expect(n.f[2]).toBeCloseTo(50_000, 0); expect(Math.hypot(...n.tau)).toBeLessThan(1e-6);
		const off = netForceTorque(L, [0.5, 0, 0]); expect(Math.abs(off.tau[1])).toBeGreaterThan(1000); // CoM offset makes the engines twist the ship
	});
	it('allocator finds throttles for a pure roll torque with ~zero net force', () => {
		const L = standardLayout(12, 50_000, 800); const x = allocate(L, [0, 0, 0], [0, 0, 0], [0, 0, 1500]); L.forEach((t, i) => (t.level = x[i])); const n = netForceTorque(L, [0, 0, 0]); expect(n.tau[2]).toBeGreaterThan(1200); expect(Math.hypot(...n.f)).toBeLessThan(300);
	});
	it('PD controller slews to a target and stops', () => {
		const I = diag(40000, 60000, 30000); const g = gainsFor(I, [20000, 20000, 20000]); const a = 1.2, target: Q = [0, Math.sin(a / 2), 0, Math.cos(a / 2)]; let b: Body = { q: id, w: [0, 0, 0] };
		for (let i = 0; i < 20000; i++) b = stepBody(b, attitudeTorque(b, target, I, g), I, 0.002);
		const e = attitudeError(b.q, target); expect(Math.hypot(...e)).toBeLessThan(0.01); expect(Math.hypot(...b.w)).toBeLessThan(0.01);
	});
	it('heavier ships slew slower with the same authority', () => {
		const slew = (m: number) => { const I = diag(m, m, m); const g = gainsFor(I, [5000, 5000, 5000]); const a = 1, t: Q = [0, Math.sin(a / 2), 0, Math.cos(a / 2)]; let b: Body = { q: id, w: [0, 0, 0] }; for (let i = 0; i < 40000; i++) { b = stepBody(b, attitudeTorque(b, t, I, g), I, 0.002); if (Math.hypot(...attitudeError(b.q, t)) < 0.05) return i * 0.002; } return 80; };
		expect(slew(1e5)).toBeGreaterThanOrEqual(slew(1e3));
	});
	it('velocity limiter blocks speeds above the limit and coupled mode damps drift', () => {
		expect(limitVelocity([0, 0, 300], [0, 0, 5], 250, false, 0)[2]).toBeLessThanOrEqual(0.0001); expect(limitVelocity([0, 0, 100], [0, 0, 0], 250, true, 0.5)[2]).toBeCloseTo(-50);
	});
});
describe('environment forces', () => {
	it('J2 regresses the node of a 400 km, 51.6° orbit by about -5 deg/day', () => {
		const mu = 3.986004418e14, R = 6378137, a = R + 400e3, inc = (51.6 * Math.PI) / 180, n = Math.sqrt(mu / a ** 3), dt = 5; // integrate with velocity-Verlet
		let r: V3 = [a, 0, 0], v: V3 = [0, n * a * Math.cos(inc), n * a * Math.sin(inc)];
		const acc = (p: V3): V3 => { const d = Math.hypot(...p), j = j2Accel(p, mu, R, J2.Earth); return [-mu * p[0] / d ** 3 + j[0], -mu * p[1] / d ** 3 + j[1], -mu * p[2] / d ** 3 + j[2]]; };
		const nodeOf = (p: V3, w: V3) => { const h: V3 = [p[1] * w[2] - p[2] * w[1], p[2] * w[0] - p[0] * w[2], p[0] * w[1] - p[1] * w[0]]; return Math.atan2(h[0], -h[1]); };
		const n0 = nodeOf(r, v); let t = 0; while (t < 86400) { const a1 = acc(r); r = [r[0] + v[0] * dt + 0.5 * a1[0] * dt * dt, r[1] + v[1] * dt + 0.5 * a1[1] * dt * dt, r[2] + v[2] * dt + 0.5 * a1[2] * dt * dt]; const a2 = acc(r); v = [v[0] + 0.5 * (a1[0] + a2[0]) * dt, v[1] + 0.5 * (a1[1] + a2[1]) * dt, v[2] + 0.5 * (a1[2] + a2[2]) * dt]; t += dt; }
		let dn = ((nodeOf(r, v) - n0) * 180) / Math.PI; while (dn > 180) dn -= 360; while (dn < -180) dn += 360; expect(dn).toBeGreaterThan(-6); expect(dn).toBeLessThan(-4);
	});
	it('drag is opposite velocity and scales with density; density falls with altitude', () => { const a = dragAccel([100, 0, 0], 1e-5, 4, 1000); expect(a[0]).toBeLessThan(0); expect(dragAccel([100, 0, 0], 2e-5, 4, 1000)[0]).toBeCloseTo(2 * a[0]); expect(density(1.2, 8500, 8500)).toBeCloseTo(1.2 / Math.E, 5); expect(density(0, 1, 5)).toBe(0); });
	it('SRP falls as 1/r² and points away from the Sun', () => { const a1 = srpAccel([1, 0, 0], 1, 10, 100), a2 = srpAccel([1, 0, 0], 2, 10, 100); expect(a1[0] / a2[0]).toBeCloseTo(4); expect(a1[0]).toBeGreaterThan(0); });
	it('gravity gradient is zero along a principal axis and nonzero off-axis; tides stretch along the line to the body', () => {
		const I = diag(1, 2, 3); expect(Math.hypot(...gravityGradient([0, 0, 1], 7e6, 3.986e14, I))).toBeLessThan(1e-12); expect(Math.hypot(...gravityGradient([0.6, 0.8, 0], 7e6, 3.986e14, I))).toBeGreaterThan(0);
		const t = tidalAccel([0, 0, 10], [0, 0, 1], 7e6, 3.986e14); expect(t[2]).toBeGreaterThan(0); expect(tidalAccel([10, 0, 0], [0, 0, 1], 7e6, 3.986e14)[0]).toBeLessThan(0);
	});
});
