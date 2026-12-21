import { describe, expect, it } from 'vitest';
import { gearDown, hoverActive } from './lowflight';
const at = (agl: number, speed = 30, climb = 0, landed = false) => ({ agl, speed, climb, landed });
describe('gear and hover', () => {
	it('gear is down on the ground and low, swings out on the way in at 120 m, and is tucked away once really climbing past 40 m', () => {
		expect(gearDown(false, at(0, 0, 0, true))).toBe(true);
		expect(gearDown(false, at(10))).toBe(true);
		expect(gearDown(false, at(100, 40, -5))).toBe(true); /* descending: out early */
		expect(gearDown(false, at(100, 40, 8))).toBe(false); /* climbing away: stays up */
		expect(gearDown(false, at(100, 400, -5))).toBe(false); /* hurtling past */
		expect(gearDown(true, at(100, 40, 0))).toBe(true); /* hovering: stays out */
		expect(gearDown(true, at(60, 40, 6))).toBe(false); /* climbing hard: legs up */
		expect(gearDown(true, at(30, 40, 6))).toBe(true);
	});
	it('hover acts only when asked, low, slow and not under thrust or autopilot', () => {
		expect(hoverActive(true, true, false, false, at(500))).toBe(true);
		expect(hoverActive(false, true, false, false, at(500))).toBe(false);
		expect(hoverActive(true, true, true, false, at(500))).toBe(false);
		expect(hoverActive(true, true, false, false, at(5000))).toBe(false);
		expect(hoverActive(true, false, false, false, at(500))).toBe(false);
	});
});
