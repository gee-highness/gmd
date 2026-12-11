// src/lib/fly/game/factions.ts
// Six factions, reputation (-100…100), and the law: crimes with witnesses raise a wanted level that decays; reports are degraded by
// distance and jammers so a recoloured, transponder-off ship is harder to identify.
export type FactionId = 'authority' | 'guild' | 'combine' | 'helios' | 'syndicate' | 'haulers';
export interface Faction { id: FactionId; name: string; blurb: string; lawful: boolean }
export const FACTIONS: Faction[] = [
	{ id: 'authority', name: 'Terran Authority', blurb: 'Government, police and customs.', lawful: true },
	{ id: 'guild', name: 'Orbital Freight Guild', blurb: 'Cargo and logistics unions.', lawful: true },
	{ id: 'combine', name: 'Lunar Combine', blurb: 'Mining and heavy industry.', lawful: true },
	{ id: 'helios', name: 'Helios Collective', blurb: 'Energy, solar and the Dyson swarm.', lawful: true },
	{ id: 'syndicate', name: 'Sable Syndicate', blurb: 'Black market and smugglers.', lawful: false },
	{ id: 'haulers', name: 'Free Haulers', blurb: 'Independent pilots; neutral.', lawful: true },
];
export type Reputation = Record<FactionId, number>;
export const newReputation = (): Reputation => ({ authority: 0, guild: 0, combine: 0, helios: 0, syndicate: 0, haulers: 0 });
export const addRep = (r: Reputation, f: FactionId, d: number) => { r[f] = Math.max(-100, Math.min(100, r[f] + d)); };
/** Rep tier name for UI and mission gating. */
export const repTier = (v: number) => (v <= -60 ? 'hostile' : v < -20 ? 'unfriendly' : v < 20 ? 'neutral' : v < 60 ? 'friendly' : 'allied');

export type Crime = 'speeding' | 'restricted-zone' | 'smuggling' | 'assault' | 'piracy' | 'theft' | 'sabotage';
const CRIME_HEAT: Record<Crime, number> = { speeding: 0.5, 'restricted-zone': 1, smuggling: 1.5, assault: 2, theft: 2, sabotage: 3, piracy: 3 };
const CRIME_FINE: Record<Crime, number> = { speeding: 200, 'restricted-zone': 800, smuggling: 3000, assault: 5000, theft: 6000, sabotage: 15000, piracy: 20000 };

export interface Wanted { heat: number }
/** Stars 0…5 from heat. */
export const stars = (w: Wanted) => Math.min(5, Math.floor(w.heat));

/** Evidence quality 0…1: witnesses nearby, line of sight, transponder on, jammer off; a recoloured ship loses accuracy. */
export function evidence(o: { witnesses: number; transponderOn: boolean; jammer: boolean; recoloured: boolean; distanceKm: number }): number {
	let q = Math.min(1, o.witnesses / 3) * (o.transponderOn ? 1 : 0.45) * (o.jammer ? 0.3 : 1) * (o.recoloured ? 0.6 : 1);
	q *= 1 / (1 + o.distanceKm / 200); // reports degrade with range to the reporting station
	return Math.max(0, Math.min(1, q));
}
/** Report a crime: heat scales with evidence; the Authority dislikes you, the Syndicate may like smugglers. Returns the fine that would be owed. */
export function commitCrime(w: Wanted, rep: Reputation, crime: Crime, ev: number): number {
	w.heat = Math.min(6, w.heat + CRIME_HEAT[crime] * ev);
	if (ev > 0.3) addRep(rep, 'authority', -Math.round(CRIME_HEAT[crime] * 6 * ev));
	if (crime === 'smuggling' || crime === 'piracy') addRep(rep, 'syndicate', 3);
	return Math.round(CRIME_FINE[crime] * ev);
}
/** Heat decays while you are out of sight (hours); lying low in a black-market hub decays 2× faster. */
export function coolDown(w: Wanted, hours: number, hidden = false) { w.heat = Math.max(0, w.heat - hours * (hidden ? 1 : 0.5)); }
/** Pay a fine to clear heat; paying the fine clears all heat only when it is at least the crime's fine. */
export const payFine = (w: Wanted, credits: number, fine: number) => { if (credits >= fine) { w.heat = 0; return credits - fine; } return credits; };
