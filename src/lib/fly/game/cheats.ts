// src/lib/fly/game/cheats.ts
// The cheats panel/console: commands mutate a save and flag it `sandbox` so cheated saves never count toward achievements or leaderboards.
import { type Reputation, type Wanted, type FactionId, addRep } from './factions';

export interface GameState { credits: number; fuel: number; sandbox: boolean; owned: string[]; rep: Reputation; wanted: Wanted; flags: { godMode: boolean; unlimitedFuel: boolean; unlimitedAmmo: boolean; noHeat: boolean }; day: number; paint: string[] }
export const ALL_SHIPS = ['kestrel', 'hauler-ps4', 'skiff', 'tanker', 'frigate', 'miner'];

export interface CheatResult { ok: boolean; message: string }
/** Run a console command like `credits 50000`, `unlock all`, `fuel inf`, `wanted 0`, `rep authority 100`, `day +30`, `god`, `ammo`, `heat`, `paint free`. */
export function runCheat(s: GameState, line: string): CheatResult {
	const [cmd, a, b] = line.trim().split(/\s+/); const n = (x?: string) => (x === undefined ? NaN : Number(x));
	const ok = (message: string): CheatResult => { s.sandbox = true; return { ok: true, message }; };
	switch (cmd) {
		case 'credits': if (!Number.isFinite(n(a))) break; s.credits += n(a); return ok(`Credits ${s.credits}`);
		case 'unlock': if (a !== 'all') break; s.owned = [...new Set([...s.owned, ...ALL_SHIPS])]; return ok('All ships unlocked');
		case 'fuel': s.flags.unlimitedFuel = a !== 'off'; return ok(`Unlimited fuel ${s.flags.unlimitedFuel ? 'on' : 'off'}`);
		case 'ammo': s.flags.unlimitedAmmo = a !== 'off'; return ok(`Unlimited ammo ${s.flags.unlimitedAmmo ? 'on' : 'off'}`);
		case 'god': s.flags.godMode = a !== 'off'; return ok(`No damage ${s.flags.godMode ? 'on' : 'off'}`);
		case 'heat': s.flags.noHeat = a !== 'off'; return ok(`No heat ${s.flags.noHeat ? 'on' : 'off'}`);
		case 'wanted': if (n(a) !== 0) break; s.wanted.heat = 0; return ok('Wanted level cleared');
		case 'rep': if (!['authority', 'guild', 'combine', 'helios', 'syndicate', 'haulers'].includes(a) || !Number.isFinite(n(b))) break; s.rep[a as FactionId] = 0; addRep(s.rep, a as FactionId, n(b)); return ok(`Reputation ${a} ${s.rep[a as FactionId]}`);
		case 'day': { const d = a?.startsWith('+') ? n(a.slice(1)) : NaN; if (!Number.isFinite(d)) break; s.day += d; return ok(`Fast-forwarded to day ${s.day} (markets catch up)`); }
		case 'paint': if (a !== 'free') break; s.paint = ['all']; return ok('All paint free');
	}
	return { ok: false, message: `Unknown or malformed command: ${line}` };
}
