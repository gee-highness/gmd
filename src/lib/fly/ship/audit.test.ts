import { describe, expect, it } from 'vitest';
import { newSystems, stepSystems, type Pips } from './systems';
import { ROSTER } from '../ships/roster';
const burn = (id: string, pips: Pips, thr: number, secs: number) => { const r = ROSTER.find((x) => x.id === id)!; let s = newSystems(r); for (let t = 0; t < secs; t += 0.1) s = stepSystems(s, r, pips, thr, 0.1); return s; };
describe('ship audit: sustained burns', () => {
	for (const r of ROSTER) it(`${r.id}: an hour at full throttle with default power does not overheat or damage the hull`, () => { const s = burn(r.id, [2, 2, 2], 1, 3600); expect(s.overheated, `${r.id} heat ${s.heat.toFixed(2)}`).toBe(false); expect(s.hull).toBe(1); });
	for (const r of ROSTER) it(`${r.id}: overheating hull damage is slow (survives 3 minutes at the heat cap)`, () => { let s = { ...newSystems(r), heat: 1.2, overheated: true }; for (let t = 0; t < 180; t += 0.1) s = stepSystems({ ...s, heat: 1.2 }, r, [2, 2, 2], 1, 0.1); expect(s.hull).toBeGreaterThan(0.5); });
	it('large time steps behave like many small ones', () => { const r = ROSTER[0]; const a = stepSystems(newSystems(r), r, [2, 2, 2], 1, 60), b = (() => { let s = newSystems(r); for (let i = 0; i < 600; i++) s = stepSystems(s, r, [2, 2, 2], 1, 0.1); return s; })(); expect(Math.abs(a.heat - b.heat)).toBeLessThan(0.5); expect(a.hull).toBeGreaterThan(0); });
	it('cooling works: heat falls back when throttle is cut', () => { const r = ROSTER[0]; let s = { ...newSystems(r), heat: 1.1, overheated: true }; for (let t = 0; t < 600; t += 0.1) s = stepSystems(s, r, [2, 2, 2], 0, 0.1); expect(s.overheated).toBe(false); expect(s.heat).toBeLessThan(0.6); });
});
