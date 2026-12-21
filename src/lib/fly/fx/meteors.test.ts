import { describe, expect, it } from 'vitest';
import { dayOfYear, newStreak, showerOn, spawnRate } from './meteors';

describe('meteor showers', () => {
	it('are active around their peak and strongest at it', () => { expect(showerOn(224)?.shower.name).toBe('the Perseids'); expect(showerOn(224)!.strength).toBe(1); expect(showerOn(226)!.strength).toBeLessThan(1); expect(showerOn(150)).toBeNull(); });
	it('only fall at night under clear sky', () => { expect(spawnRate(60, 1, 0, 0)).toBe(0); expect(spawnRate(60, 1, 1, 1)).toBe(0); expect(spawnRate(60, 1, 1, 0)).toBeCloseTo(1, 5); });
	it('day of year from a Julian date', () => { expect(dayOfYear(2461041.5)).toBeCloseTo(0, 5); });
	it('a streak starts above the horizon and heads down', () => { for (let i = 0; i < 20; i++) { const s = newStreak(Math.random(), Math.random(), Math.random(), Math.random()); expect(s.y).toBeGreaterThan(0); expect(s.dy).toBeLessThan(0); expect(s.life).toBeGreaterThan(0.4); } });
});
