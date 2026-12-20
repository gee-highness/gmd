// src/lib/fly/game/career.ts
// The whole save (versioned, offline-first) and the mission lifecycle: accept → fly → land at the destination Dock → paid. Illegal cargo is scanned.
import { type Hangar, buyShip, careerTier, newHangar, refuel, selectShip, sellShip } from './fleet';
import { type Market, buy, catchUp, makeMarket, sell } from './economy';
import { type Reputation, type Wanted, addRep, commitCrime, coolDown, evidence, newReputation } from './factions';
import { type Mission } from './missions';
import { type GameState, runCheat } from './cheats';

import { type SalvageLog } from './salvage';
import { type ScanState } from './scan';
import { type CodexState } from './codex';
import { type CrewMember } from './crew';
import { type HudProfile } from '../hud/layout';
import type { Career } from './progress';
import { type Memory } from '../npc/memory';
import { type Contract, type ScienceState } from './science';
import type { Job } from './jobs';
import type { OwnedStation } from './ownstation';
export const SAVE_VERSION = 2;
export interface Save {
	/** the orbital station you own, if any */ station?: OwnedStation;
	version: number; credits: number; earned: number; day: number; /** wall-clock ms of the last save, for offline catch-up */ savedAt: number; sandbox: boolean;
	hangar: Hangar; rep: Reputation; wanted: Wanted; markets: Record<string, Market>; active: Mission[]; done: number; cargo: Record<string, number>; callsign: string; homeHub: string;
	flags: GameState['flags']; paint: string[];
	/** how far the Vault has grown (game/vault VAULT), and how often you have been to each hub */ vaultTier?: number; visits?: Record<string, number>;
	/** delivery, bounty, salvage and mining work taken on; ore in the hold, kg */ jobs?: Job[]; ore?: number; /** KSP-style science, tech tree and contracts (absent in old saves) */ science?: ScienceState; contracts?: Contract[]; contractDay?: number; doneContracts?: string[]; codex?: CodexState; scans?: Record<string, ScanState>; salvage?: SalvageLog; /** hired crew with loyalty */ crew?: CrewMember[]; /** what every NPC remembers about your choices */ memory?: Memory; /** HUD layouts: default plus per-ship */ hud?: HudProfile; /** achievements, stats, log, difficulty, tutorial */ career?: Career;
}
export const START = 5000;
export const newSave = (now = 0): Save => ({ version: SAVE_VERSION, credits: START, earned: 0, day: 0, savedAt: now, sandbox: false, hangar: newHangar(), rep: newReputation(), wanted: { heat: 0 }, markets: {}, active: [], done: 0, cargo: {}, callsign: '', homeHub: '', flags: { godMode: false, unlimitedFuel: false, unlimitedAmmo: false, noHeat: false }, paint: [] });

/** Migrate older saves forward and fill missing fields; refuses nonsense (returns null). */
export function migrate(raw: unknown): Save | null {
	if (!raw || typeof raw !== 'object') return null; const r = raw as Partial<Save>; if (typeof r.version !== 'number' || r.version > SAVE_VERSION) return null;
	const base = newSave(); const s = { ...base, ...r, hangar: { ...base.hangar, ...(r.hangar ?? {}) }, rep: { ...base.rep, ...(r.rep ?? {}) }, wanted: { ...base.wanted, ...(r.wanted ?? {}) }, flags: { ...base.flags, ...(r.flags ?? {}) }, version: SAVE_VERSION };
	if (!Number.isFinite(s.credits) || s.credits < 0) s.credits = START;
	if (!Array.isArray(s.hangar.owned) || !s.hangar.owned.length) s.hangar.owned = ['kestrel'];
	if (!s.hangar.owned.includes(s.hangar.selected)) s.hangar.selected = s.hangar.owned[0] ?? 'kestrel';
	return s;
}
/** Load: markets advance for the real time away (1 real hour = 1 game day, capped), heat cools. */
export function onLoad(s: Save, now: number): Save {
	const away = Math.max(0, (now - s.savedAt) / 3_600_000); // hours
	for (const m of Object.values(s.markets)) catchUp(m, away);
	s.day += Math.min(60, away); coolDown(s.wanted, Math.min(48, away) * 0.2); s.savedAt = now; return s;
}
export const marketOf = (s: Save, placeId: string, blackMarket = false): Market => (s.markets[placeId] ??= makeMarket(placeId, { blackMarket }));

export function acceptMission(s: Save, m: Mission): string | null {
	if (s.active.length >= 3) return 'Three active jobs at most';
	if (s.active.some((a) => a.id === m.id)) return 'Already accepted';
	if (s.rep[m.faction] < m.minRep) return `Needs ${m.minRep}+ reputation with that faction`;
	if (m.cargo) { const c = m.cargo.qty; s.cargo[m.cargo.id] = (s.cargo[m.cargo.id] ?? 0) + c; }
	s.active.push(m); return null;
}
export function abandonMission(s: Save, id: string) { const m = s.active.find((a) => a.id === id); if (!m) return; if (m.cargo) s.cargo[m.cargo.id] = Math.max(0, (s.cargo[m.cargo.id] ?? 0) - m.cargo.qty); s.active = s.active.filter((a) => a.id !== id); addRep(s.rep, m.faction, -3); }

export interface LandingResult { paid: number; fine: number; completed: string[]; messages: string[] }
/** The ship touched down at `placeId` (a Dock or hub). Pays every active job destined there, charges the fuel, and scans illegal cargo when a patrol is present. */
export function onLanding(s: Save, placeId: string, o: { witnesses: number; transponderOn: boolean; patrol: boolean }): LandingResult {
	const res: LandingResult = { paid: 0, fine: 0, completed: [], messages: [] };
	for (const m of [...s.active]) {
		if (m.to !== placeId) continue;
		if (!m.legal && o.patrol && !s.flags.noHeat) { const f = commitCrime(s.wanted, s.rep, 'smuggling', evidence({ witnesses: Math.max(1, o.witnesses), transponderOn: o.transponderOn, jammer: false, recoloured: false, distanceKm: 0 })); res.fine += f; res.messages.push(`Customs found contraband: fine ${f}`); }
		s.credits += m.payout; s.earned += m.payout; res.paid += m.payout; res.completed.push(m.id); addRep(s.rep, m.faction, 4); s.done++;
		if (m.cargo) s.cargo[m.cargo.id] = Math.max(0, (s.cargo[m.cargo.id] ?? 0) - m.cargo.qty);
		s.active = s.active.filter((a) => a.id !== m.id); res.messages.push(`${m.title}: +${m.payout} cr`);
	}
	s.credits = Math.max(0, s.credits - res.fine); return res;
}
/** A crash: lose half the cargo value of active jobs' deposits? No - keep it simple and fair: the jobs fail, rep drops, a recovery fee is charged. */
export function onCrash(s: Save): { fee: number } { const fee = Math.min(s.credits, 400); s.credits -= fee; for (const m of s.active) addRep(s.rep, m.faction, -2); s.active = []; s.cargo = {}; return { fee }; }

export const trade = { buy: (s: Save, placeId: string, id: string, qty: number) => { const m = marketOf(s, placeId); const c = buy(m, id, qty); if (c > s.credits) { m.stock[id] += qty; throw new Error('Not enough credits'); } s.credits -= c; s.cargo[id] = (s.cargo[id] ?? 0) + qty; return c; },
	sell: (s: Save, placeId: string, id: string, qty: number) => { if ((s.cargo[id] ?? 0) < qty) throw new Error('You do not carry that much'); const g = sell(marketOf(s, placeId), id, qty); s.cargo[id] -= qty; s.credits += g; return g; } };

export const tierOf = (s: Save) => careerTier(s.earned);
export const ships = { buy: (s: Save, id: string) => { const r = buyShip(s.hangar, s.credits, id, s.earned); s.credits = r.credits; return r.error ?? null; }, sell: (s: Save, id: string) => { const r = sellShip(s.hangar, s.credits, id); s.credits = r.credits; return r.error ?? null; }, select: (s: Save, id: string) => selectShip(s.hangar, id), refuel: (s: Save) => { const r = refuel(s.hangar, s.credits, s.hangar.selected); s.credits = r.credits; return r.error ?? null; } };
export const cheat = (s: Save, line: string) => { if (line.trim() === 'station') { s.station ??= { name: 'Home Station', kind: 'ring', modules: ['dock', 'fuel', 'repair', 'hangar', 'medbay', 'market'], boughtDay: Math.floor(s.day) }; return { ok: true, message: `You own ${s.station.name}: Band > Station` }; } const g: GameState = { credits: s.credits, fuel: 1, sandbox: s.sandbox, owned: s.hangar.owned, rep: s.rep, wanted: s.wanted, flags: s.flags, day: s.day, paint: s.paint }; const r = runCheat(g, line); s.credits = g.credits; s.sandbox = g.sandbox; s.hangar.owned = g.owned; s.day = g.day; s.paint = g.paint; if (r.ok && /^fuel/.test(line)) for (const id of s.hangar.owned) s.hangar.fuel[id] = 1e9; return r; };
