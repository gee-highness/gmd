import { describe, expect, it } from 'vitest';
import { abandonMission, acceptMission, cheat, marketOf, migrate, newSave, onCrash, onLanding, onLoad, ships, tierOf, trade } from './career';
import { FLEET, careerTier, newHangar, selectShip } from './fleet';
import { generateJobs } from './missions';

const places = [{ id: 'city-nairobi-dock', distanceKm: 900 }, { id: 'city-tokyo-dock', distanceKm: 5000 }];
const job = (cls: string) => { for (let d = 0; d < 300; d++) for (const j of generateJobs('city-dubai-dock', places, d, 10)) if (j.class === cls) return j; throw new Error('no job'); };

describe('fleet', () => {
	it('has a ship for every job class and only the Kestrel has a built model', () => {
		expect(new Set(FLEET.map((s) => s.class)).size).toBeGreaterThanOrEqual(7); expect(FLEET.filter((s) => s.model === 'built').map((s) => s.id)).toEqual(['kestrel']);
	});
	it('career tiers gate purchases; selling returns 60% and never leaves you shipless or sells the ship you are in', () => {
		const s = newSave(); s.credits = 500_000; expect(ships.buy(s, 'skiff')).toMatch(/tier/); s.earned = 25_000; expect(tierOf(s)).toBe(1); expect(ships.buy(s, 'skiff')).toBeNull(); expect(s.credits).toBe(478_000);
		expect(ships.sell(s, 'skiff')).toBeNull(); expect(s.credits).toBe(478_000 + 13_200); expect(ships.sell(s, 'kestrel')).toBeTruthy(); expect(careerTier(10_000_000)).toBe(5);
	});
	it('select loads exactly one owned ship', () => { const h = newHangar(); expect(selectShip(h, 'tanker')).toBe(false); h.owned.push('skiff'); expect(selectShip(h, 'skiff')).toBe(true); expect(h.selected).toBe('skiff'); });
	it('refuelling costs credits and refuses when broke', () => { const s = newSave(); s.hangar.fuel.kestrel = 20; expect(ships.refuel(s)).toBeNull(); expect(s.credits).toBe(5000 - 120); s.hangar.fuel.kestrel = 0; s.credits = 5; expect(ships.refuel(s)).toMatch(/credits/); });
});
describe('career loop', () => {
	it('accept → land at the destination → paid once, rep up, cargo removed; max 3 active', () => {
		const s = newSave(), j = job('cargo'); expect(acceptMission(s, j)).toBeNull(); expect(s.cargo[j.cargo!.id]).toBe(j.cargo!.qty); expect(acceptMission(s, j)).toMatch(/Already/);
		const wrong = onLanding(s, 'elsewhere', { witnesses: 0, transponderOn: true, patrol: false }); expect(wrong.paid).toBe(0);
		const r = onLanding(s, j.to, { witnesses: 0, transponderOn: true, patrol: false }); expect(r.paid).toBe(j.payout); expect(s.credits).toBe(5000 + j.payout); expect(s.earned).toBe(j.payout); expect(s.active).toHaveLength(0); expect(s.cargo[j.cargo!.id]).toBe(0); expect(s.rep[j.faction]).toBe(4);
		for (let i = 0; i < 4; i++) acceptMission(s, { ...j, id: 'x' + i }); expect(s.active).toHaveLength(3);
	});
	it('smuggling past a patrol with a transponder on is fined and makes heat; with no patrol it is paid clean', () => {
		const s = newSave(); s.rep.syndicate = 50; const j = job('crime'); acceptMission(s, j);
		const r = onLanding(s, j.to, { witnesses: 3, transponderOn: true, patrol: true }); expect(r.fine).toBeGreaterThan(0); expect(s.wanted.heat).toBeGreaterThan(0);
		const s2 = newSave(); s2.rep.syndicate = 50; acceptMission(s2, j); expect(onLanding(s2, j.to, { witnesses: 3, transponderOn: true, patrol: false }).fine).toBe(0);
	});
	it('crash fails the jobs and charges a recovery fee; abandoning costs rep', () => { const s = newSave(), j = job('cargo'); acceptMission(s, j); abandonMission(s, j.id); expect(s.rep[j.faction]).toBe(-3); acceptMission(s, j); expect(onCrash(s).fee).toBe(400); expect(s.active).toHaveLength(0); });
	it('trading moves credits and cargo, and refuses what you cannot afford or carry', () => {
		const s = newSave(); trade.buy(s, 'city-tokyo-dock', 'water', 10); expect(s.cargo.water).toBe(10); expect(s.credits).toBeLessThan(5000);
		expect(() => trade.sell(s, 'city-tokyo-dock', 'water', 11)).toThrow(); trade.sell(s, 'city-tokyo-dock', 'water', 10); expect(s.cargo.water).toBe(0);
		s.credits = 1; expect(() => trade.buy(s, 'city-tokyo-dock', 'gold', 5)).toThrow(/credits/); expect(marketOf(s, 'city-tokyo-dock').stock.gold).toBeGreaterThan(0);
	});
});
describe('save', () => {
	it('migrates old saves, rejects junk and future versions, repairs a missing selected ship', () => {
		expect(migrate(null)).toBeNull(); expect(migrate({ version: 99 })).toBeNull(); const s = migrate({ version: 1, credits: 777, hangar: { owned: ['kestrel'], selected: 'ghost', fuel: {}, paint: {} } })!; expect(s.credits).toBe(777); expect(s.version).toBe(2); expect(s.hangar.selected).toBe('kestrel'); expect(s.flags.godMode).toBe(false);
		expect(migrate({ version: 2, credits: -5 })!.credits).toBe(5000);
	});
	it('offline catch-up: markets relax, days pass, heat cools', () => {
		const s = newSave(0); const m = marketOf(s, 'p'); m.stock.food = 1; s.wanted.heat = 3; onLoad(s, 10 * 3_600_000);
		expect(m.stock.food).toBeGreaterThan(m.eq.food * 0.9); expect(s.day).toBeCloseTo(10); expect(s.wanted.heat).toBeLessThan(3);
	});
	it('cheats go through the save and mark it sandbox', () => { const s = newSave(); expect(cheat(s, 'credits 1000').ok).toBe(true); expect(s.credits).toBe(6000); expect(s.sandbox).toBe(true); cheat(s, 'fuel'); expect(s.hangar.fuel.kestrel).toBeGreaterThan(1e6); });
});

import { boardFor, loadGame, saveGame } from './store';
describe('store', () => {
	const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }; };
	it('round-trips a save and survives corrupt storage', () => {
		const st = mem(), s = newSave(0); s.credits = 4242; saveGame(s, st, 1000); expect(loadGame(st, 1000).credits).toBe(4242);
		st.setItem('fly.save.v2', '{not json'); expect(loadGame(st, 0).credits).toBe(5000);
	});
	it('a city board is deterministic and its destinations are other city docks', () => {
		const a = boardFor('city-tokyo-dock', 3), b = boardFor('city-tokyo-dock', 3); expect(a).toEqual(b); expect(a.length).toBeGreaterThan(3);
		for (const j of a) { expect(j.to).toMatch(/-dock$/); expect(j.to).not.toBe('city-tokyo-dock'); }
	});
});
