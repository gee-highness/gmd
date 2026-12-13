// src/lib/fly/game/codex.ts
// Codex / ship log (Outer Wilds rumor graph + Mass Effect codex): entries are unknown (hidden), rumor ("???" with a clue) or known (full text). Visiting,
// landing, scanning and finishing contracts reveal entries; a known entry turns the entries it links to into rumors. Knowledge is the only reward.
import type { BodyId } from '../worlds/bodies';
export type Knowledge = 'unknown' | 'rumor' | 'known';
export interface CodexEntry { id: string; title: string; clue: string; text: string; links: string[]; /** event keys that reveal it fully */ on: string[] }
export interface CodexState { know: Record<string, Knowledge> }
export const newCodex = (): CodexState => ({ know: { 'sol': 'rumor' } });
const E = (id: string, title: string, clue: string, text: string, links: string[], on: string[]): CodexEntry => ({ id, title, clue, text, links, on });
export const ENTRIES: CodexEntry[] = [
	E('sol', 'The Solar System', 'A star, eight planets and a long way to go.', 'Your whole world: one Sun, eight planets, Pluto and dozens of moons, all flown continuously with no loading screens.', ['earth', 'moon', 'mars'], ['start']),
	E('earth', 'Earth', 'Home. Atmosphere and the Vault.', 'Launch point of every career. Thick atmosphere, orbital decay below about 160 km, the Vault hangar and every launch dock.', ['moon', 'orbit'], ['visit:Earth']),
	E('orbit', 'Orbits', 'Falling around a world and missing.', 'Maneuver nodes (N) let you plan burns: prograde raises the far side of the orbit, normal tilts it. Orbital speed at 400 km above Earth is about 7.7 km/s.', ['node', 'oberth'], ['node']),
	E('node', 'Maneuver nodes', 'Plan the burn before you make it.', 'Place a node, dial prograde, normal and radial Δv, check apoapsis and periapsis and the burn time, then execute. Start the burn half its duration early.', ['oberth'], ['node']),
	E('oberth', 'Oberth effect', 'Burns are worth more when you are fast.', 'A burn at periapsis (fastest, deepest in the well) changes more orbital energy per m/s than the same burn far away. Raise apoapsis at periapsis.', [], ['node']),
	E('moon', 'The Moon', 'One-sixth gravity and a heritage zone.', 'Gravity 1.62 m/s². Tranquility Base is protected: landing within 2 km is fined. Selene City and the mass driver are the busy sites.', ['tranquility', 'mars'], ['visit:Moon']),
	E('tranquility', 'Tranquility heritage zone', 'Footprints that must stay.', 'Apollo 11 landed here in 1969. The buffer protects the hardware and footprints. Land outside and walk.', [], ['fine:tranquility-buffer', 'land:moon-tranquility']),
	E('mars', 'Mars', 'Thin air, tall volcano, long trip.', 'Gravity 3.7 m/s², a thin CO₂ atmosphere. Olympus Mons is a test range. Aerobraking saves fuel but heats the hull.', ['olympus', 'jupiter'], ['visit:Mars']),
	E('olympus', 'Olympus Mons range', 'Closed during tests.', 'The largest volcano known; the surrounding range is closed during test-fire windows.', [], ['fine:olympus-range']),
	E('jupiter', 'Jupiter and the Galilean moons', 'A gas giant with four worlds around it.', 'Io, Europa, Ganymede and Callisto. Radiation near Io is harsh. Europa hides an ocean under ice.', ['europa', 'saturn'], ['visit:Jupiter']),
	E('europa', 'Europa', 'Ice shell, ocean below.', 'A global ocean beneath kilometres of ice; science here pays well (multiplier 6).', [], ['visit:Europa', 'science:Europa']),
	E('saturn', 'Saturn and Titan', 'Rings, and a moon with weather.', 'Titan has a thick nitrogen atmosphere and methane lakes: you can fly there like an aircraft.', ['pluto'], ['visit:Saturn', 'visit:Titan']),
	E('pluto', 'Pluto and Charon', 'The far end of the line.', 'Nitrogen ice plains, Tombaugh Station and a Charon that never moves in the sky. Far away: plan Δv with care.', [], ['visit:Pluto', 'visit:Charon']),
	E('debris', 'Orbital debris', 'Thousands of dead objects, still moving at 7 km/s.', 'Roughly 35,000 tracked objects over 10 cm circle Earth, most in low orbit near 800-900 km, plus fragmentation clouds from collisions and tests. At orbital speeds even a 1 kg fragment strikes like a bomb. A tool arm can grapple pieces you have matched velocity with (key 9, then 0).', ['science'], ['salvage', 'strike:debris']),
	E('science', 'Science', 'Run experiments in different situations.', 'Press 5 to recover or 6 to transmit. Each repeat pays half as much; distant worlds pay more. Spend points in the tech tree.', ['contracts'], ['science']),
	E('contracts', 'Contracts', 'People pay for orbits and landings.', 'Accept contracts in the Science tab; they complete automatically when you meet the goal in flight.', [], ['contract']),
];
const byId = new Map(ENTRIES.map((e) => [e.id, e]));
export const entryById = (id: string) => byId.get(id);
/** Reveal every entry whose trigger matches `event` and turn the links of newly known entries into rumors. Returns the entries that changed. */
export function discover(c: CodexState, event: string): CodexEntry[] {
	const changed: CodexEntry[] = [];
	for (const e of ENTRIES) if (e.on.includes(event) && c.know[e.id] !== 'known') { c.know[e.id] = 'known'; changed.push(e); for (const l of e.links) if (!c.know[l] || c.know[l] === 'unknown') c.know[l] = 'rumor'; }
	return changed;
}
export const knowledgeOf = (c: CodexState, id: string): Knowledge => c.know[id] ?? 'unknown';
export const progress = (c: CodexState) => ({ known: ENTRIES.filter((e) => c.know[e.id] === 'known').length, total: ENTRIES.length });
export const visitEvent = (b: BodyId | string) => `visit:${b}`;
