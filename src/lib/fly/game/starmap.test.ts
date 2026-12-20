import { describe, expect, it } from 'vitest';
import { starMap } from './starmap';
describe('star map', () => {
	it('places the planets in order of distance inside the chart', () => {
		const m = starMap(2461000, 300), at = (id: string) => m.dots.find((d) => d.id === id)!;
		expect(at('Earth').au).toBeCloseTo(1, 1);
		const r = (id: string) => Math.hypot(at(id).x - 150, at(id).y - 150);
		expect(r('Mercury')).toBeLessThan(r('Earth')); expect(r('Earth')).toBeLessThan(r('Jupiter')); expect(r('Jupiter')).toBeLessThan(r('Pluto'));
		expect(m.dots.every((d) => d.x >= 0 && d.x <= 300 && d.y >= 0 && d.y <= 300)).toBe(true); expect(m.dots.some((d) => d.id === 'Moon')).toBe(false);
	});
});
