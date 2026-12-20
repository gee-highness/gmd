// src/lib/fly/game/ownstation.ts - owning a space station in Earth orbit: buy it, name it, fit modules, launch from it. Pure rules; the save holds the result.
import type { StationKind } from '../ship/stations';
export interface StationModule { id: string; name: string; price: number; blurb: string }
export const MODULES: StationModule[] = [
	{ id: 'dock', name: 'Docking collar', price: 0, blurb: 'One berth. Included.' },
	{ id: 'fuel', name: 'Fuel depot', price: 90_000, blurb: 'Free refuelling for your ships when docked.' },
	{ id: 'repair', name: 'Repair gantry', price: 140_000, blurb: 'Free hull repair when docked.' },
	{ id: 'hangar', name: 'Hangar bay', price: 220_000, blurb: 'Keeps every ship you own parked and ready here.' },
	{ id: 'medbay', name: 'Med bay', price: 120_000, blurb: 'Wake here after a crash (bioprint clinic).' },
	{ id: 'market', name: 'Trade desk', price: 180_000, blurb: 'A market open to you and passing traffic.' },
];
export const KINDS: { kind: StationKind; name: string; price: number; blurb: string }[] = [
	{ kind: 'hub', name: 'Garden Hub', price: 900_000, blurb: 'Compact hub with a garden deck.' },
	{ kind: 'ring', name: 'Spire Ring', price: 1_800_000, blurb: 'A spinning ring on a spire. The flagship.' },
	{ kind: 'drydock', name: 'Yard Drydock', price: 1_400_000, blurb: 'Open yard with gantries.' },
	{ kind: 'depot', name: 'Tank Depot', price: 700_000, blurb: 'Cheap tank farm and hub.' },
];
export const ORBIT_KM = 420;
export interface OwnedStation { name: string; kind: StationKind; modules: string[]; boughtDay: number }
interface Wallet { credits: number; station?: OwnedStation }
const cleanName = (n: string) => n.replace(/[^\w .'-]/g, '').trim().slice(0, 24);
export function buyStation(s: Wallet, kind: StationKind, name: string, day = 0): string | null {
	if (s.station) return 'You already own a station';
	const k = KINDS.find((x) => x.kind === kind); if (!k) return 'Unknown station type';
	if (s.credits < k.price) return `Needs ${k.price.toLocaleString()} cr`;
	s.credits -= k.price; s.station = { name: cleanName(name) || 'Home Station', kind, modules: ['dock'], boughtDay: day }; return null;
}
export function buyModule(s: Wallet, id: string): string | null {
	const st = s.station; if (!st) return 'Buy a station first'; const m = MODULES.find((x) => x.id === id); if (!m) return 'Unknown module';
	if (st.modules.includes(id)) return 'Already fitted'; if (s.credits < m.price) return `Needs ${m.price.toLocaleString()} cr`;
	s.credits -= m.price; st.modules.push(id); return null;
}
export const has = (s: { station?: OwnedStation }, id: string) => !!s.station?.modules.includes(id);
export const renameStation = (s: Wallet, name: string) => { if (s.station) s.station.name = cleanName(name) || s.station.name; };
/** Services you pay nothing for at your own station. */
export const freeService = (s: { station?: OwnedStation }, what: 'fuel' | 'repair') => has(s, what);
