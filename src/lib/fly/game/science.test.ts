import { describe, expect, it } from 'vitest';
import { EXPERIMENTS, TECH, canUnlock, met, newScience, offers, runExperiment, shipsUnlocked, situationOf, unlock, valueOf } from './science';
describe('science', () => {
	it('first run pays full, repeats diminish, transmit is partial', () => {
		const sc = newScience(), a = runExperiment(sc, 'grav', 'Moon', 'space-low', 'recover'), b = runExperiment(sc, 'grav', 'Moon', 'space-low', 'recover');
		expect(a.gained).toBeCloseTo(valueOf(EXPERIMENTS.find((e) => e.id === 'grav')!, 'Moon', 'space-low'), 0); expect(b.gained).toBeCloseTo(a.gained / 2, 0);
		const t = runExperiment(newScience(), 'grav', 'Moon', 'space-low', 'transmit'); expect(t.gained).toBeCloseTo(a.gained * 0.6, 0);
	});
	it('rules out wrong situations and untransmittable samples; farther worlds pay more', () => {
		const sc = newScience(); expect(runExperiment(sc, 'seis', 'Moon', 'space-low', 'recover').gained).toBe(0); expect(runExperiment(sc, 'sample', 'Moon', 'landed', 'transmit').gained).toBe(0);
		expect(valueOf(EXPERIMENTS[0], 'Pluto', 'landed')).toBeGreaterThan(valueOf(EXPERIMENTS[0], 'Moon', 'landed') * 5);
	});
	it('situations', () => { expect(situationOf(true, 0, 1e5, 2e6)).toBe('landed'); expect(situationOf(false, 5e4, 1e5, 2e6)).toBe('flying-low'); expect(situationOf(false, 5e5, 1e5, 2e6)).toBe('space-low'); expect(situationOf(false, 5e6, 1e5, 2e6)).toBe('space-high'); });
	it('tech tree needs prerequisites and points', () => {
		const sc = newScience(); expect(canUnlock(sc, 't2')).toBe(false); sc.points = 500; expect(unlock(sc, 't2')).toBe(false); expect(unlock(sc, 't1')).toBe(true); expect(unlock(sc, 't2')).toBe(true); expect(sc.points).toBe(380);
		expect(shipsUnlocked(sc).has('miner')).toBe(true); expect(shipsUnlocked(sc).has('frigate')).toBe(false); expect(TECH.every((t) => t.requires.every((r) => TECH.some((x) => x.id === r)))).toBe(true);
	});
	it('contracts are deterministic, widen with tech and are checked', () => {
		expect(offers(5, ['t0'])).toEqual(offers(5, ['t0'])); expect(offers(5, ['t0']).length).toBe(5); const sv = offers(5, ['t0']).find((c) => c.kind === 'salvage')!; expect(met({ ...sv, base: 2 }, { body: 'Earth', landed: false, apoM: 0, periM: 0, altM: 0, scienceOnBody: 0, bound: true, returned: false, salvaged: 2 + sv.goal })).toBe(true); expect(met({ ...sv, base: 2 }, { body: 'Earth', landed: false, apoM: 0, periM: 0, altM: 0, scienceOnBody: 0, bound: true, returned: false, salvaged: 2 })).toBe(false);
		const far = new Set(offers(7, ['t0', 't1', 't2', 't3', 't4']).map((c) => c.body)); expect(far.size).toBeGreaterThan(0);
		const c = { id: 'x', kind: 'orbit' as const, body: 'Moon' as const, title: '', goal: 0, credits: 1, science: 1, rep: 1 };
		expect(met(c, { body: 'Moon', landed: false, apoM: 2e5, periM: 1e5, altM: 1e5, scienceOnBody: 0, bound: true, returned: false })).toBe(true);
		expect(met(c, { body: 'Mars', landed: false, apoM: 2e5, periM: 1e5, altM: 1e5, scienceOnBody: 0, bound: true, returned: false })).toBe(false);
	});
});
