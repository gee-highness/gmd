import { describe, expect, it } from 'vitest';
import { type GameState, runCheat } from './cheats';
import { addRep, coolDown, commitCrime, evidence, newReputation, payFine, repTier, stars } from './factions';
import { CLASSES, CLASS_RATE, GRAVITY, PROGRESSION_TARGETS, fuelCost, generateJobs, ratePerMinute, typicalWealth } from './missions';

const places = [{ id: 'moon-base', distanceKm: 384400 }, { id: 'leo-dock', distanceKm: 400 }, { id: 'zurich', distanceKm: 900 }, { id: 'nairobi', distanceKm: 6000 }];
describe('missions', () => {
	it('is seeded: same board and day give the same jobs, another day gives different ones', () => {
		const a = generateJobs('hub-mbabane', places, 5), b = generateJobs('hub-mbabane', places, 5), c = generateJobs('hub-mbabane', places, 6);
		expect(a).toEqual(b); expect(JSON.stringify(a)).not.toBe(JSON.stringify(c)); expect(a.length).toBeGreaterThan(3);
	});
	it('covers every class over a month of boards, and crime jobs carry illegal cargo', () => {
		const seen = new Set<string>(); let illegal = 0;
		for (let d = 0; d < 30; d++) for (const j of generateJobs('hub-dubai', places, d, 10)) { seen.add(j.class); if (j.class === 'crime') { expect(j.legal).toBe(false); illegal++; } }
		expect(seen.size).toBe(CLASSES.length); expect(illegal).toBeGreaterThan(0);
	});
	it('balance harness: every class earns within ±25% of the mean credits/min (no exploit class)', () => {
		const by: Record<string, number[]> = {};
		for (let d = 0; d < 200; d++) for (const j of generateJobs('hub-singapore', places, d, 10)) (by[j.class] ??= []).push(ratePerMinute(j));
		const means = Object.values(by).map((v) => v.reduce((a, b) => a + b, 0) / v.length), all = means.reduce((a, b) => a + b, 0) / means.length;
		for (const m of means) { expect(m).toBeGreaterThan(all * 0.75); expect(m).toBeLessThan(all * 1.25); }
		expect(Math.max(...Object.values(CLASS_RATE)) / Math.min(...Object.values(CLASS_RATE))).toBeLessThan(1.3);
	});
	it('planet-surface hauling works but costs more fuel per km than an orbit hop at range', () => {
		expect(fuelCost(2000, 'surface')).toBeGreaterThan(fuelCost(2000, 'orbit')); expect(fuelCost(2000, 'surface', 'moon')).toBeLessThan(fuelCost(2000, 'surface', 'earth'));
		expect(GRAVITY.earth).toBeGreaterThan(GRAVITY.mars);
	});
	it('progression: typical wealth hits the design targets', () => { for (const [min, cr] of PROGRESSION_TARGETS) expect(Math.abs(typicalWealth(min) - cr - 5000) / cr).toBeLessThan(0.02); });
});
describe('law and factions', () => {
	it('witnesses and an on transponder make heat; jammers and recolouring cut evidence', () => {
		const full = evidence({ witnesses: 3, transponderOn: true, jammer: false, recoloured: false, distanceKm: 0 });
		expect(full).toBe(1); expect(evidence({ witnesses: 3, transponderOn: true, jammer: true, recoloured: true, distanceKm: 0 })).toBeLessThan(full * 0.2); expect(evidence({ witnesses: 0, transponderOn: true, jammer: false, recoloured: false, distanceKm: 0 })).toBe(0);
	});
	it('piracy with evidence makes stars, costs Authority rep, pays the Syndicate; heat cools and a fine clears it', () => {
		const w = { heat: 0 }, rep = newReputation(); const fine = commitCrime(w, rep, 'piracy', 1);
		expect(stars(w)).toBe(3); expect(rep.authority).toBeLessThan(0); expect(rep.syndicate).toBeGreaterThan(0); expect(fine).toBe(20000);
		coolDown(w, 2); expect(w.heat).toBe(2); coolDown(w, 2, true); expect(w.heat).toBe(0);
		w.heat = 3; expect(payFine(w, 100, fine)).toBe(100); expect(w.heat).toBe(3); expect(payFine(w, 30000, fine)).toBe(10000); expect(w.heat).toBe(0);
	});
	it('reputation is clamped and tiered', () => { const r = newReputation(); addRep(r, 'guild', 500); expect(r.guild).toBe(100); expect(repTier(100)).toBe('allied'); expect(repTier(-70)).toBe('hostile'); });
});
describe('cheats', () => {
	const fresh = (): GameState => ({ credits: 5000, fuel: 1, sandbox: false, owned: ['kestrel'], rep: newReputation(), wanted: { heat: 4 }, flags: { godMode: false, unlimitedFuel: false, unlimitedAmmo: false, noHeat: false }, day: 0, paint: [] });
	it('commands work and cheated saves still count (no sandbox flag)', () => {
		const s = fresh(); expect(s.sandbox).toBe(false);
		expect(runCheat(s, 'credits 50000').ok).toBe(true); expect(s.credits).toBe(55000); expect(s.sandbox).toBe(false);
		runCheat(s, 'unlock all'); expect(s.owned.length).toBeGreaterThan(3); runCheat(s, 'wanted 0'); expect(s.wanted.heat).toBe(0);
		runCheat(s, 'rep authority 100'); expect(s.rep.authority).toBe(100); runCheat(s, 'day +30'); expect(s.day).toBe(30); runCheat(s, 'god'); expect(s.flags.godMode).toBe(true);
	});
	it('rejects garbage without changing the save', () => { const s = fresh(); expect(runCheat(s, 'credits lots').ok).toBe(false); expect(runCheat(s, 'rm -rf').ok).toBe(false); expect(s.sandbox).toBe(false); expect(s.credits).toBe(5000); });
});
