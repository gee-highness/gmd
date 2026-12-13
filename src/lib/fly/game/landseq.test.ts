import { describe, expect, it } from 'vitest';
import { LAND, landAt, landSeconds } from './landseq';

describe('landing sequence', () => {
	it('starts on the surface with the doors open and ends in the base with the bay open', () => {
		const a = landAt(0), z = landAt(landSeconds() + 1); expect(a.lift).toBe(1); expect(a.iris).toBe(1); expect(z.done).toBe(true); expect(z.lift).toBe(0); expect(z.iris).toBe(0); expect(z.bay).toBe(1);
	});
	it('the ship rolls onto the lift before it descends, and nothing moves in the wrong order', () => {
		let railDone = -1, firstDown = -1, firstClose = -1, lastClosed = -1, bayOpen = -1;
		for (let t = 0; t <= landSeconds(); t += 0.05) { const s = landAt(t); if (railDone < 0 && s.rail < 0.001) railDone = t; if (firstDown < 0 && s.lift < 0.999) firstDown = t; if (firstClose < 0 && s.iris < 0.999) firstClose = t; if (lastClosed < 0 && s.iris < 0.001) lastClosed = t; if (bayOpen < 0 && s.bay > 0.01) bayOpen = t; }
		expect(railDone).toBeLessThanOrEqual(firstDown + 0.06); expect(firstClose).toBeGreaterThanOrEqual(firstDown - 0.06); // doors start closing as the lift starts down
		expect(lastClosed).toBeGreaterThan(firstDown); expect(bayOpen).toBeGreaterThanOrEqual(lastClosed);
	});
	it('the surface doors are fully shut before the lift is deep, so the ground is closed above ship and player', () => {
		for (let t = 0; t <= landSeconds(); t += 0.05) { const s = landAt(t); if (s.lift < 0.45) expect(s.iris, `iris at lift ${s.lift.toFixed(2)}`).toBeLessThan(0.25); }
	});
	it('the lift and doors move monotonically while descending', () => {
		let l = 1, i = 1; for (let t = 4.5; t <= 12; t += 0.05) { const s = landAt(t); expect(s.lift).toBeLessThanOrEqual(l + 1e-9); expect(s.iris).toBeLessThanOrEqual(i + 1e-9); l = s.lift; i = s.iris; }
	});
	it('the siren runs while the lift works and every step has a label', () => { expect(LAND.filter((s) => s.siren).map((s) => s.id)).toEqual(['warn', 'down-a', 'down-b']); for (const s of LAND) { expect(s.label.length).toBeGreaterThan(3); expect(s.seconds).toBeGreaterThan(0); } });
});
