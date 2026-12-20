import { describe, expect, it } from 'vitest';
import { TETHER_M, around, openMove, solidMove, stepFall, stepFloat, type Fall, type Floater, type WallHit } from './walker';

/** A wall filling everything north of z = -5 (its face points south). */
const wall = (x: number, z: number): WallHit => { const depth = 0.4 - (z + 5); return depth > 0 ? { depth, e: 0, n: -1, roof: false } : null; };

describe('solid things', () => {
	it('stops you at a wall, even running, and lets you slide along it', () => {
		const move = solidMove(wall);
		const [x, z] = move(0, 0, 3, -20);
		expect(z).toBeGreaterThanOrEqual(-4.62); expect(z).toBeLessThan(-4.4);
		expect(x).toBeGreaterThan(2.5);
	});
	it('keeps you out of the ship and slides round it', () => {
		const move = around(openMove, { x: 0, z: 0 }, 3);
		const [x, z] = move(0, 4, 0, -3);
		expect(Math.hypot(x, z)).toBeCloseTo(3);
		expect(move(0, 10, 0, -1)).toEqual([0, 9]);
	});
});

describe('gravity', () => {
	const run = (g: number) => { let f: Fall = { h: 0, vy: 0, grounded: true }, top = 0, t = 0; f = stepFall(f, 0, g, 0.01, true); while (!f.grounded && t < 30) { f = stepFall(f, 0, g, 0.01); top = Math.max(top, f.h); t += 0.01; } return { top, t }; };
	it('gives a short hop on Earth and a long floating one on the Moon', () => {
		const earth = run(9.81), moon = run(1.62);
		expect(earth.top).toBeCloseTo(0.46, 1); expect(moon.top).toBeGreaterThan(2.6); expect(moon.t).toBeGreaterThan(earth.t * 4);
	});
	it('drops you off a roof and reports how hard you hit', () => {
		let f: Fall & { landedAt?: number } = { h: 20, vy: 0, grounded: true }, hit = 0;
		for (let i = 0; i < 400; i++) { const r = stepFall(f, 0, 9.81, 0.01); f = r; hit = Math.max(hit, r.landedAt); }
		expect(f.h).toBe(0); expect(f.grounded).toBe(true); expect(hit).toBeGreaterThan(18);
	});
});

describe('spacewalk', () => {
	const still: Floater = { x: 0, y: 0, z: 8, yaw: 0, pitch: 0, vx: 0, vy: 0, vz: 0 };
	const idle = { fwd: 0, side: 0, turn: 0, look: 0, run: false, lift: 0, brake: false };
	it('keeps drifting until you brake', () => {
		let p = stepFloat(still, { ...idle, lift: 1 }, 1, 3);
		const v = p.vy; p = stepFloat(p, idle, 1, 3); expect(p.vy).toBe(v);
		p = stepFloat(p, { ...idle, brake: true }, 1, 3); expect(p.vy).toBe(0);
	});
	it('stops at the end of the tether and at the hull', () => {
		let p = still; for (let i = 0; i < 200; i++) p = stepFloat(p, { ...idle, lift: 1 }, 0.5, 3);
		expect(Math.hypot(p.x, p.y, p.z)).toBeLessThanOrEqual(TETHER_M + 1e-6);
		let q: Floater = { ...still, z: 10 }; for (let i = 0; i < 100; i++) q = stepFloat(q, { ...idle, fwd: 1 }, 0.1, 3);
		expect(Math.hypot(q.x, q.y, q.z)).toBeGreaterThanOrEqual(3 - 1e-6);
	});
});
