import { describe, expect, it } from 'vitest';
import { orbitView, project } from './orbitGlobe';

const mu = 3.986e14, R = 6_371_000;
describe('the holographic globe', () => {
	it('reads a circular orbit as one height all round', () => {
		const r = R + 130_000, o = orbitView([r, 0, 0], [0, Math.sqrt(mu / r), 0], mu, R);
		expect(o.clear).toBe(true); expect(o.low).toBeCloseTo(130_000, -2); expect(o.high!).toBeCloseTo(130_000, -2);
		for (const p of o.path) expect(Math.hypot(...p)).toBeCloseTo(r, -2);
	});
	it('warns when the path meets the ground, and knows an escape', () => {
		const r = R + 200_000;
		expect(orbitView([r, 0, 0], [0, 5000, 0], mu, R).clear).toBe(false);
		expect(orbitView([r, 0, 0], [0, 12_000, 0], mu, R).high).toBeNull();
		expect(orbitView([r, 0, 0], [100, 0, 0], mu, R).clear).toBe(false);
	});
	it('puts north up and hides what is behind the globe', () => {
		expect(project([0, 0, 1], 0).y).toBeLessThan(0);
		expect(project([0, -1, 0], 0).front).toBe(true); expect(project([0, 1, 0], 0).front).toBe(false);
	});
});
