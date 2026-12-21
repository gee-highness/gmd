import { describe, expect, it } from 'vitest';
import { CabinMotion, buffet, properAccel } from './motionFx';

describe('what a ship feels like', () => {
	it('free fall feels like nothing, standing on the ground feels like one g up', () => {
		const mu = 3.986e14, pos: [number, number, number] = [6.371e6, 0, 0], g = mu / 6.371e6 ** 2;
		const fall = properAccel([-g * 0.1, 0, 0], [0, 0, 0], 0.1, pos, mu);
		expect(Math.hypot(...fall)).toBeLessThan(0.01);
		const stand = properAccel([0, 0, 0], [0, 0, 0], 0.1, pos, mu);
		expect(stand[0]).toBeCloseTo(g, 3);
	});
	it('buffets in dense fast air, hardest at the speed of sound, not in vacuum or crawling', () => {
		expect(buffet(0, 500)).toBe(0); expect(buffet(1.2, 10)).toBe(0);
		expect(buffet(0.4, 340)).toBeGreaterThan(buffet(0.4, 200)); expect(buffet(0.4, 340)).toBeGreaterThan(0.15);
	});
	it('the cabin leans back under forward thrust, then returns', () => {
		const c = new CabinMotion(); let pose = c.step(0.016, [0, 0, 30], 0, 1);
		for (let i = 0; i < 60; i++) pose = c.step(0.016, [0, 0, 30], 0, 1);
		expect(pose.off[2]).toBeLessThan(-0.05);
		for (let i = 0; i < 200; i++) pose = c.step(0.016, [0, 0, 0], 0, 0);
		expect(Math.abs(pose.off[2])).toBeLessThan(0.005);
	});
});
