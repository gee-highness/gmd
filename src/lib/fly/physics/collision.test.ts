import { describe, expect, it } from 'vitest';
import { impactDamage, resolve, sphereBox, sphereSphere, type Solid } from './collision';
const S = (x: number, vx: number, m: number, r = 1): Solid => ({ pos: [x, 0, 0], vel: [vx, 0, 0], mass: m, radius: r });
describe('collisions', () => {
	it('elastic equal masses swap velocities and conserve momentum', () => {
		const a = S(0, 10, 5), b = S(1.8, 0, 5); const c = sphereSphere(a, b)!; const p0 = a.mass * a.vel[0] + b.mass * b.vel[0]; resolve(a, b, c, 1, 0); expect(a.vel[0]).toBeCloseTo(0); expect(b.vel[0]).toBeCloseTo(10); expect(a.mass * a.vel[0] + b.mass * b.vel[0]).toBeCloseTo(p0);
	});
	it('inelastic collision loses energy', () => { const a = S(0, 10, 5), b = S(1.8, 0, 5); const e0 = 0.5 * 5 * 100; resolve(a, b, sphereSphere(a, b)!, 0, 0); expect(0.5 * 5 * (a.vel[0] ** 2 + b.vel[0] ** 2)).toBeLessThan(e0); });
	it('a fixed structure reflects with restitution and the ship is pushed out', () => {
		const ship = S(0, 10, 5000); const wall: Solid = { pos: [1.5, 0, 0], vel: [0, 0, 0], mass: Infinity, radius: 1 }; const c = sphereSphere(ship, wall)!; const v = resolve(ship, wall, c, 0.5, 0); expect(v).toBeCloseTo(10); expect(ship.vel[0]).toBeCloseTo(-5); expect(ship.pos[0]).toBeLessThan(0);
	});
	it('friction slows sliding', () => { const ship: Solid = { pos: [0, 1.9, 0], vel: [20, -5, 0], mass: 100, radius: 1 }; const floor: Solid = { pos: [0, 0, 0], vel: [0, 0, 0], mass: Infinity, radius: 1 }; const c = sphereSphere(floor, ship)!; resolve(floor, ship, c, 0, 0.5); expect(ship.vel[0]).toBeLessThan(20); });
	it('no contact when apart; separating bodies are not re-impulsed; box contact', () => { expect(sphereSphere(S(0, 0, 1), S(5, 0, 1))).toBeNull(); const a = S(0, -1, 1), b = S(1.8, 0, 1); expect(resolve(a, b, sphereSphere(a, b)!)).toBe(0); expect(sphereBox(S(0, 0, 1), [3, 0, 0], [1, 1, 1])).toBeNull(); expect(sphereBox(S(0, 0, 1, 1.5), [2, 0, 0], [1, 1, 1])!.depth).toBeCloseTo(0.5); });
	it('damage grows with speed squared and is zero when gentle', () => { expect(impactDamage(0.5)).toBe(0); expect(impactDamage(20)).toBeGreaterThan(impactDamage(10) * 3); });
});
