import { describe, expect, it } from 'vitest';
import { PlantGovernor } from './plantGov';
const run = (g: PlantGovernor, ms: number, frames: number) => { for (let i = 0; i < frames; i++) g.sample(ms); return g.budget; };
describe('plant governor', () => {
	it('thins the plants when frames are slow, down to a floor', () => {
		const g = new PlantGovernor(1); expect(run(g, 33, 200)).toBeLessThan(0.2); expect(run(g, 80, 2000)).toBeGreaterThanOrEqual(0.06);
	});
	it('grows them back when there is room, never past all of them', () => {
		const g = new PlantGovernor(0.2); expect(run(g, 8, 400)).toBeGreaterThan(0.6); expect(run(g, 4, 5000)).toBe(1);
	});
	it('leaves them alone near 60 fps and ignores stalls', () => {
		const g = new PlantGovernor(0.5); expect(run(g, 16, 200)).toBe(0.5); expect(run(g, 2000, 200)).toBe(0.5);
	});
});
