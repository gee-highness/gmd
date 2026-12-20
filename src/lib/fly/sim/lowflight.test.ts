import { describe, expect, it } from 'vitest';
import { gearDown, hoverActive } from './lowflight';
const at = (agl: number, speed = 30, climb = 0, landed = false) => ({ agl, speed, climb, landed });
describe('gear and hover', () => {
	it('gear is down on the ground and below 15 m, stays down to 30 m and comes up above it (the Earth scene rule)', () => {
		expect(gearDown(false, at(0, 0, 0, true))).toBe(true);
		expect(gearDown(false, at(10))).toBe(true);
		expect(gearDown(true, at(25))).toBe(true); /* already down: inside the band */
		expect(gearDown(false, at(25))).toBe(false);
		expect(gearDown(true, at(40))).toBe(false);
	});
	it('hover acts only when asked, low, slow and not under thrust or autopilot', () => {
		expect(hoverActive(true, true, false, false, at(500))).toBe(true);
		expect(hoverActive(false, true, false, false, at(500))).toBe(false);
		expect(hoverActive(true, true, true, false, at(500))).toBe(false);
		expect(hoverActive(true, true, false, false, at(5000))).toBe(false);
		expect(hoverActive(true, false, false, false, at(500))).toBe(false);
	});
});
