// src/lib/fly/ships/roster.ts
// Original ship roster (docs/fly/16): career, size S0-S4, slots, signatures. Data only, models are planned. Not copies of any real game's ships.
export type Career = 'starter' | 'military' | 'transport' | 'exploration' | 'industrial' | 'support' | 'competition' | 'covert' | 'civic' | 'frontier';
export type SizeClass = 0 | 1 | 2 | 3 | 4;
export type SlotKind = 'plant' | 'shield' | 'cooler' | 'drive' | 'weapon' | 'missile' | 'scanner' | 'comms' | 'tool';
export interface RosterShip { id: string; name: string; career: Career; role: string; size: SizeClass; crew: number; cargoT: number; mass: number; slots: Partial<Record<SlotKind, number>>; /** hull cross-section 0..1 */ cs: number }

const S = (id: string, name: string, career: Career, role: string, size: SizeClass, crew: number, cargoT: number, slots: RosterShip['slots']): RosterShip =>
	({ id, name, career, role, size, crew, cargoT, slots, mass: [800, 5500, 22_000, 90_000, 600_000][size] * (1 + cargoT / 200), cs: [0.1, 0.25, 0.5, 0.75, 1][size] });

export const ROSTER: RosterShip[] = [
	S('kestrel', 'Kestrel', 'starter', 'courier', 1, 1, 0.4, { plant: 1, shield: 1, cooler: 1, drive: 1, weapon: 1, scanner: 1, comms: 1 }),
	S('skiff', 'Skiff', 'starter', 'runabout', 1, 2, 0.2, { plant: 1, shield: 1, cooler: 1, drive: 1, scanner: 1, comms: 1 }),
	S('shrike', 'Shrike', 'military', 'fighter', 1, 1, 0, { plant: 1, shield: 1, cooler: 1, drive: 1, weapon: 3, missile: 4, scanner: 1, comms: 1 }),
	S('harrier', 'Harrier', 'military', 'heavy fighter', 2, 2, 1, { plant: 1, shield: 2, cooler: 2, drive: 1, weapon: 5, missile: 8, scanner: 1, comms: 1 }),
	S('snare', 'Snare', 'military', 'interdictor', 2, 2, 0, { plant: 1, shield: 2, cooler: 2, drive: 1, weapon: 2, scanner: 2, comms: 1, tool: 1 }),
	S('hearth', 'Hearth', 'military', 'drop ship', 3, 14, 12, { plant: 2, shield: 2, cooler: 2, drive: 1, weapon: 4, missile: 4, scanner: 1, comms: 1 }),
	S('anvil-wing', 'Anvil-wing', 'military', 'bomber', 2, 2, 4, { plant: 1, shield: 2, cooler: 2, drive: 1, weapon: 2, missile: 6, scanner: 1, comms: 1 }),
	S('frigate', 'Picket', 'military', 'frigate', 3, 6, 4, { plant: 2, shield: 3, cooler: 3, drive: 2, weapon: 8, missile: 12, scanner: 2, comms: 2 }),
	S('bulwark', 'Bulwark', 'military', 'capital', 4, 40, 200, { plant: 4, shield: 6, cooler: 6, drive: 3, weapon: 20, missile: 30, scanner: 4, comms: 3 }),
	S('wayfarer', 'Wayfarer', 'transport', 'light freight', 2, 2, 2, { plant: 1, shield: 1, cooler: 1, drive: 1, weapon: 1, scanner: 1, comms: 1 }),
	S('hauler-ps4', 'Gamepad Hauler', 'transport', 'freight', 3, 3, 40, { plant: 2, shield: 2, cooler: 2, drive: 1, weapon: 2, scanner: 1, comms: 1 }),
	S('meridian', 'Meridian', 'transport', 'heavy freight', 4, 12, 2000, { plant: 3, shield: 4, cooler: 4, drive: 3, weapon: 6, scanner: 2, comms: 2 }),
	S('lantern', 'Lantern', 'transport', 'passenger', 3, 6, 6, { plant: 2, shield: 2, cooler: 2, drive: 1, weapon: 2, scanner: 1, comms: 2 }),
	S('whisper', 'Whisper', 'transport', 'data runner', 1, 1, 0, { plant: 1, shield: 1, cooler: 1, drive: 1, scanner: 1, comms: 3 }),
	S('compass', 'Compass', 'exploration', 'pathfinder', 1, 1, 0.5, { plant: 1, shield: 1, cooler: 1, drive: 1, scanner: 2, comms: 2, tool: 1 }),
	S('odyssey', 'Odyssey', 'exploration', 'expedition', 3, 8, 30, { plant: 2, shield: 2, cooler: 2, drive: 1, weapon: 2, scanner: 3, comms: 2, tool: 2 }),
	S('prism', 'Prism', 'exploration', 'touring', 2, 6, 1, { plant: 1, shield: 1, cooler: 1, drive: 1, scanner: 1, comms: 1 }),
	S('miner', 'Digger', 'industrial', 'mining', 2, 2, 25, { plant: 1, shield: 1, cooler: 2, drive: 1, scanner: 2, comms: 1, tool: 2 }),
	S('behemoth', 'Behemoth', 'industrial', 'heavy mining', 3, 6, 200, { plant: 2, shield: 2, cooler: 3, drive: 1, scanner: 2, comms: 1, tool: 4 }),
	S('scrapper', 'Scrapper', 'industrial', 'salvage', 2, 2, 20, { plant: 1, shield: 1, cooler: 2, drive: 1, scanner: 1, comms: 1, tool: 3 }),
	S('orrery', 'Orrery', 'industrial', 'science', 2, 3, 4, { plant: 1, shield: 1, cooler: 1, drive: 1, scanner: 4, comms: 2, tool: 1 }),
	S('hydro', 'Hydro', 'industrial', 'agriculture', 3, 4, 80, { plant: 2, shield: 1, cooler: 2, drive: 1, scanner: 1, comms: 1, tool: 2 }),
	S('mercy', 'Mercy', 'support', 'medical', 2, 4, 2, { plant: 1, shield: 2, cooler: 1, drive: 1, scanner: 2, comms: 2, tool: 1 }),
	S('tanker', 'Cistern', 'support', 'refuelling', 3, 4, 300, { plant: 2, shield: 2, cooler: 2, drive: 1, scanner: 1, comms: 1, tool: 2 }),
	S('pump', 'Pump', 'support', 'refuelling', 1, 1, 8, { plant: 1, shield: 1, cooler: 1, drive: 1, scanner: 1, comms: 1, tool: 1 }),
	S('wrench', 'Wrench', 'support', 'repair', 2, 3, 3, { plant: 1, shield: 1, cooler: 1, drive: 1, scanner: 1, comms: 1, tool: 3 }),
	S('newshawk', 'Newshawk', 'support', 'reporting', 1, 2, 0.2, { plant: 1, shield: 1, cooler: 1, drive: 1, scanner: 2, comms: 3 }),
	S('streak', 'Streak', 'competition', 'racing', 1, 1, 0, { plant: 1, cooler: 1, drive: 2, scanner: 1, comms: 1 }),
	S('pup', 'Pup', 'military', 'snub fighter', 0, 1, 0, { plant: 1, weapon: 2, comms: 1 }),
	S('rover', 'Rover', 'exploration', 'surface rover', 0, 2, 0.3, { plant: 1, scanner: 1, comms: 1, tool: 1 }),
	// Round 2: more ways to play (covert, civic, frontier and more specialists)
	S('hush', 'Hush', 'covert', 'smuggler', 1, 2, 4, { plant: 1, shield: 1, cooler: 2, drive: 1, scanner: 1, comms: 2, tool: 1 }),
	S('veil', 'Veil', 'covert', 'stealth scout', 1, 1, 0, { plant: 1, shield: 1, cooler: 3, drive: 1, scanner: 3, comms: 1 }),
	S('cutpurse', 'Cutpurse', 'covert', 'raider', 2, 4, 6, { plant: 1, shield: 2, cooler: 2, drive: 1, weapon: 3, missile: 2, scanner: 1, comms: 1, tool: 1 }),
	S('tracer', 'Tracer', 'covert', 'bounty hunter', 1, 2, 1, { plant: 1, shield: 1, cooler: 1, drive: 2, weapon: 2, scanner: 3, comms: 1, tool: 1 }),
	S('ember', 'Ember', 'civic', 'firefighter', 2, 4, 5, { plant: 1, shield: 2, cooler: 3, drive: 1, scanner: 1, comms: 1, tool: 3 }),
	S('beacon', 'Beacon', 'civic', 'search and rescue', 2, 5, 3, { plant: 1, shield: 2, cooler: 1, drive: 1, scanner: 3, comms: 2, tool: 2 }),
	S('ward', 'Ward', 'civic', 'police cutter', 1, 3, 0, { plant: 1, shield: 2, cooler: 1, drive: 1, weapon: 2, scanner: 2, comms: 2, tool: 1 }),
	S('taxi', 'Hail', 'civic', 'taxi shuttle', 1, 1, 0.3, { plant: 1, shield: 1, cooler: 1, drive: 1, comms: 2 }),
	S('tug', 'Tug', 'industrial', 'tug', 2, 2, 0, { plant: 2, shield: 1, cooler: 1, drive: 2, scanner: 1, comms: 1, tool: 3 }),
	S('smelter', 'Smelter', 'industrial', 'refinery', 3, 8, 150, { plant: 2, shield: 1, cooler: 4, drive: 1, scanner: 1, comms: 1, tool: 3 }),
	S('gleaner', 'Gleaner', 'industrial', 'gas scoop', 3, 5, 100, { plant: 2, shield: 2, cooler: 4, drive: 1, scanner: 2, comms: 1, tool: 2 }),
	S('forge', 'Forge', 'industrial', 'builder', 3, 10, 60, { plant: 2, shield: 1, cooler: 2, drive: 1, scanner: 1, comms: 1, tool: 4 }),
	S('swarm', 'Swarm', 'industrial', 'drone mothership', 3, 3, 40, { plant: 2, shield: 1, cooler: 2, drive: 1, scanner: 2, comms: 3, tool: 2 }),
	S('lab', 'Lab', 'exploration', 'mobile laboratory', 2, 5, 3, { plant: 1, shield: 1, cooler: 2, drive: 1, scanner: 4, comms: 2, tool: 2 }),
	S('chart', 'Cartographer', 'exploration', 'survey', 2, 3, 2, { plant: 1, shield: 1, cooler: 1, drive: 1, scanner: 4, comms: 2 }),
	S('sail', 'Sail', 'exploration', 'solar sailer', 1, 1, 0.5, { plant: 1, shield: 1, cooler: 1, drive: 1, scanner: 2, comms: 1 }),
	S('ark', 'Ark', 'frontier', 'colony ship', 4, 200, 500, { plant: 4, shield: 4, cooler: 5, drive: 3, scanner: 3, comms: 3, tool: 6 }),
	S('pioneer', 'Pioneer', 'frontier', 'settler', 3, 20, 60, { plant: 2, shield: 2, cooler: 2, drive: 1, weapon: 1, scanner: 2, comms: 2, tool: 2 }),
	S('carrier', 'Rampart', 'military', 'carrier', 4, 80, 300, { plant: 4, shield: 5, cooler: 6, drive: 3, weapon: 10, missile: 16, scanner: 4, comms: 4, tool: 2 }),
	S('gunboat', 'Gunboat', 'military', 'gunship', 2, 4, 2, { plant: 2, shield: 3, cooler: 3, drive: 1, weapon: 6, missile: 4, scanner: 2, comms: 1 }),
	S('halcyon', 'Halcyon', 'transport', 'luxury space yacht', 3, 5, 4, { plant: 2, shield: 2, cooler: 2, drive: 2, scanner: 1, comms: 3 }),
	S('envoy', 'Envoy', 'transport', 'diplomatic yacht', 2, 4, 1, { plant: 1, shield: 2, cooler: 1, drive: 1, weapon: 1, scanner: 1, comms: 4 }),
	S('ferry', 'Ferry', 'transport', 'passenger ferry', 3, 20, 20, { plant: 2, shield: 2, cooler: 2, drive: 1, weapon: 1, scanner: 1, comms: 2 }),
	S('barge', 'Barge', 'transport', 'ore barge', 3, 4, 800, { plant: 2, shield: 1, cooler: 2, drive: 1, scanner: 1, comms: 1, tool: 1 }),
	S('hopper', 'Hopper', 'starter', 'cargo hopper', 0, 1, 0.5, { plant: 1, comms: 1 }),
];
export const rosterById = (id: string) => ROSTER.find((s) => s.id === id);
export const byCareer = (c: Career) => ROSTER.filter((s) => s.career === c);

export interface Needs { cargoT?: number; size?: SizeClass; weapons?: number; tools?: number; scanners?: number; crew?: number; career?: Career[] }
/** Mission-vs-ship qualification: returns the list of unmet requirements (empty = qualifies). */
export function qualifies(ship: RosterShip, n: Needs): string[] {
	const miss: string[] = [];
	if (n.cargoT !== undefined && ship.cargoT < n.cargoT) miss.push(`cargo ${ship.cargoT} t < ${n.cargoT} t`);
	if (n.size !== undefined && ship.size < n.size) miss.push(`size S${ship.size} < S${n.size}`);
	if (n.weapons !== undefined && (ship.slots.weapon ?? 0) < n.weapons) miss.push(`weapons ${(ship.slots.weapon ?? 0)} < ${n.weapons}`);
	if (n.tools !== undefined && (ship.slots.tool ?? 0) < n.tools) miss.push(`tools ${(ship.slots.tool ?? 0)} < ${n.tools}`);
	if (n.scanners !== undefined && (ship.slots.scanner ?? 0) < n.scanners) miss.push(`scanners ${(ship.slots.scanner ?? 0)} < ${n.scanners}`);
	if (n.crew !== undefined && ship.crew < n.crew) miss.push(`crew ${ship.crew} < ${n.crew}`);
	if (n.career && !n.career.includes(ship.career)) miss.push(`career ${ship.career}`);
	return miss;
}
/** Mission class → ship requirements. */
export const CLASS_NEEDS: Record<string, Needs> = { cargo: { cargoT: 1 }, surface: { cargoT: 0.2 }, satellite: { cargoT: 2, tools: 1 }, construction: { cargoT: 10, tools: 2 }, rescue: { crew: 2, tools: 1 }, salvage: { tools: 3 }, security: { weapons: 2 }, crime: { weapons: 1 }, tourism: { crew: 2 }, exploration: { scanners: 2 } };

/** Signatures 0..1 from heat (0..1), power draw (0..1) and hull size. IR ~ heat, EM ~ power, CS ~ hull. */
export function signatures(ship: RosterShip, heat: number, power: number): { ir: number; em: number; cs: number } {
	const k = 0.4 + 0.15 * ship.size; const c = (v: number) => Math.max(0, Math.min(1, v));
	return { ir: c(k * (0.2 + 0.8 * heat)), em: c(k * (0.2 + 0.8 * power)), cs: ship.cs };
}

/** Ways to play: every ship fits at least one, and most fit several, so the game has no single route to the top. */
export type Playstyle = 'trade' | 'combat' | 'explore' | 'industry' | 'rescue' | 'stealth' | 'racing' | 'build' | 'social' | 'science';
export const STYLE_OF: Record<string, Playstyle[]> = {
	kestrel: ['trade', 'explore'], skiff: ['social', 'trade'], shrike: ['combat'], harrier: ['combat'], snare: ['combat', 'stealth'], hearth: ['combat', 'rescue'], 'anvil-wing': ['combat'], frigate: ['combat'], bulwark: ['combat'],
	wayfarer: ['trade'], 'hauler-ps4': ['trade'], meridian: ['trade'], lantern: ['social', 'trade'], whisper: ['stealth', 'trade'], compass: ['explore', 'science'], odyssey: ['explore', 'science'], prism: ['social'],
	miner: ['industry'], behemoth: ['industry'], scrapper: ['industry', 'stealth'], orrery: ['science'], hydro: ['industry', 'build'], mercy: ['rescue'], tanker: ['trade', 'rescue'], pump: ['rescue', 'trade'], wrench: ['rescue', 'build'], newshawk: ['social', 'explore'],
	streak: ['racing'], pup: ['combat'], rover: ['explore', 'science'], hopper: ['trade'],
	hush: ['stealth', 'trade'], veil: ['stealth', 'explore'], cutpurse: ['combat', 'stealth'], tracer: ['combat', 'stealth'], ember: ['rescue'], beacon: ['rescue', 'explore'], ward: ['combat', 'social'], taxi: ['social'],
	tug: ['industry', 'rescue'], smelter: ['industry'], gleaner: ['industry', 'explore'], forge: ['build'], swarm: ['industry', 'build'], lab: ['science'], chart: ['explore', 'science'], sail: ['explore', 'racing'],
	ark: ['build', 'social'], pioneer: ['build', 'explore'], carrier: ['combat', 'build'], gunboat: ['combat'], envoy: ['social', 'stealth'], halcyon: ['social', 'explore'], ferry: ['social', 'trade'], barge: ['trade', 'industry'],
};
export const byStyle = (st: Playstyle) => ROSTER.filter((s) => (STYLE_OF[s.id] ?? []).includes(st));
