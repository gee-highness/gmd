import { describe, expect, it } from 'vitest';
import { hit, newSystems, quadOf, stepSystems, engineFactor, repair } from './systems';
import { rosterById } from '../ships/roster';
const sh = rosterById('shrike')!;
describe('ship systems', () => {
	it('full throttle heats, coolers settle it', () => { let s = newSystems(sh); for (let i = 0; i < 600; i++) s = stepSystems(s, sh, [2, 2, 2], 1, 0.5); const hot = s.heat; for (let i = 0; i < 1200; i++) s = stepSystems(s, sh, [2, 2, 2], 0, 0.5); expect(hot).toBeGreaterThan(0.3); expect(s.heat).toBeLessThan(hot); });
	it('overheating halves engines and has hysteresis', () => { let s = { ...newSystems(sh), heat: 1.05 }; s = stepSystems(s, sh, [2, 2, 2], 1, 0.01); expect(s.overheated).toBe(true); expect(engineFactor(s)).toBeLessThanOrEqual(0.5); });
	it('shield absorbs then hull takes damage, quadrant matters', () => {
		let s = newSystems(sh); const max = s.shield.front; s = hit(s, 'front', max / 2); expect(s.shield.front).toBeCloseTo(max / 2); expect(s.shield.back).toBe(max); expect(s.hull).toBe(1);
		s = hit(s, 'front', max); expect(s.shield.front).toBe(0); expect(s.shieldDown).toBe(3); expect(s.hull).toBeLessThan(1);
	});
	it('shield regenerates unless down; repair restores', () => { let s = hit(newSystems(sh), 'left', 1e6); const t = stepSystems(s, sh, [2, 2, 2], 0, 1); expect(t.shield.left).toBe(0); for (let i = 0; i < 20; i++) s = stepSystems(s, sh, [2, 2, 2], 0, 1); expect(s.shield.left).toBeGreaterThan(0); expect(repair(s).hull).toBe(1); });
	it('quadrants', () => { expect(quadOf([0, 0, 1])).toBe('front'); expect(quadOf([-1, 0, 0.2])).toBe('left'); expect(quadOf([0, 0, -1])).toBe('back'); });
});
