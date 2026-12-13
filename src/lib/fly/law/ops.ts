// Law and crime: witnesses, wanted levels 0-5, evasion, black market, piracy loop, faction consequences, rumours that distort.
export interface Witness { kind: 'npc' | 'patrol' | 'camera' | 'none'; dist: number }
export const WANTED_MAX = 5;
/** A crime is only recorded if a witness could see it; patrols and cameras always, civilians within 3 km. */
export const witnessed = (w: Witness[]) => w.some((x) => (x.kind === 'patrol' || x.kind === 'camera') || (x.kind === 'npc' && x.dist < 3000));
export const wantedLevel = (heat: number) => Math.min(WANTED_MAX, Math.floor(heat / 20));
export const RESPONSE = ['none', 'hail', 'scan', 'pursue', 'force-stop', 'lethal'] as const;
export const response = (lvl: number) => RESPONSE[Math.max(0, Math.min(5, lvl))];
export function sentence(lvl: number, credits: number, cargoIllegal: number): { fine: number; confiscated: number; jail: false } { const fine = Math.min(credits, lvl * 500); return { fine, confiscated: lvl >= 2 ? cargoIllegal : 0, jail: false }; }
export const payOff = (bounty: number, credits: number, atCourt: boolean) => (atCourt && credits >= bounty ? { ok: true, credits: credits - bounty, bounty: 0 } : { ok: false, credits, bounty });
// Evasion
export interface Ident { paintHash: string; transponder: string; signature: number }
export const recognise = (seen: Ident, wanted: Ident, evasion: { repainted: boolean; swapped: boolean; cold: boolean }): number => { let p = 1; if (seen.paintHash !== wanted.paintHash || evasion.repainted) p *= 0.5; if (evasion.swapped) p *= 0.4; if (evasion.cold) p *= 0.5; return Math.min(1, p * Math.min(1, seen.signature)); };
export const hidingSpot = (heatSignature: number, inDeadSpace: boolean) => (inDeadSpace ? heatSignature < 0.3 : false);
export const lawlessStation = (zone: string) => ['grey-anchor', 'outer-fence'].includes(zone);
// Black market
export const hotPrice = (base: number, provenance: 'clean' | 'hot' | 'stolen', fence: number) => Math.round(base * (provenance === 'clean' ? 1 : provenance === 'hot' ? 0.55 : 0.4) * (0.7 + 0.3 * Math.min(1, fence)));
export const inspectionChance = (lane: number, sloppyHold: boolean, patrols: number) => Math.min(0.95, 0.05 + 0.1 * patrols + (sloppyHold ? 0.25 : 0) - 0.05 * lane);
export const smuggleLane = (zones: string[]) => zones.filter((z) => !['law-core'].includes(z)).length;
// Piracy loop
export type Reply = 'comply' | 'flee' | 'fight' | 'bribe';
export function npcReply(bravery: number, armed: boolean, cargoValue: number, demand: number, seed: number): Reply { if (demand > cargoValue * 0.8 && armed && bravery > 0.5) return 'fight'; if (bravery < 0.3 || demand < cargoValue * 0.2) return 'comply'; return seed % 3 === 0 && !armed ? 'flee' : seed % 3 === 1 ? 'bribe' : 'comply'; }
export const demandFor = (cargoValue: number, fraction = 0.4) => Math.round(cargoValue * fraction);
export const interdiction = (jam: number, snare: number) => Math.max(0, Math.min(1, snare - jam + 0.5));
export const interdictionOptions = ['fight', 'bribe', 'dump cargo and run', 'jam the snare'] as const;
export function resolveInterdiction(opt: (typeof interdictionOptions)[number], p: { credits: number; cargoT: number; jam: number; hull: number; weapons: number }, seed: number): { escaped: boolean; credits: number; cargoT: number; hull: number } {
	switch (opt) { case 'bribe': { const fee = 800; return p.credits >= fee ? { escaped: true, credits: p.credits - fee, cargoT: p.cargoT, hull: p.hull } : { escaped: false, credits: p.credits, cargoT: p.cargoT, hull: p.hull - 0.1 }; } case 'dump cargo and run': return { escaped: true, credits: p.credits, cargoT: 0, hull: p.hull }; case 'jam the snare': return { escaped: (seed % 100) / 100 < 0.2 + p.jam * 0.6, credits: p.credits, cargoT: p.cargoT, hull: p.hull }; default: return { escaped: p.weapons > 0 && (seed % 100) / 100 < 0.4 + 0.1 * p.weapons, credits: p.credits, cargoT: p.cargoT, hull: p.hull - 0.2 }; }
}
// Faction consequences
export const consequence = (act: 'smuggle' | 'piracy' | 'bounty' | 'rescue', rep: { law: number; syndicate: number }) => { const d = { smuggle: [-3, 4], piracy: [-10, 8], bounty: [6, -5], rescue: [4, 0] }[act]; return { law: rep.law + d[0], syndicate: rep.syndicate + d[1] }; };
export const jurisdiction = (zone: string): 'law' | 'syndicate' | 'none' => (zone.startsWith('law') || zone === 'earth' ? 'law' : lawlessStation(zone) ? 'syndicate' : 'none');
// Rumours that distort as they spread
export interface Rumour { about: string; deed: 'crime' | 'heroism'; amount: number; hops: number; ship: string }
const distort = (n: number, hops: number) => Math.round(n * (1 + 0.15 * hops * (hops % 2 ? 1 : -0.5)));
export const retell = (r: Rumour, repainted: boolean): Rumour => ({ ...r, hops: r.hops + 1, amount: distort(r.amount, r.hops + 1), ship: repainted ? 'a ship of another colour' : r.ship });
export const rumourHeat = (r: Rumour) => (r.deed === 'crime' ? r.amount / (1 + r.hops) : -r.amount / (1 + r.hops));
