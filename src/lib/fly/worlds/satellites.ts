// src/lib/fly/worlds/satellites.ts
// Catalogue of artificial objects in the solar system, real (2020s, flagged "real") and 2185 additions (flagged "future"). Orbits are circular-ish
// summaries (body, altitude, inclination) for placement and targeting; real mission details should be verified before the HUD quotes them.
import type { BodyId } from './bodies';
export type SatKind = 'station' | 'comms' | 'navigation' | 'observatory' | 'science' | 'relay' | 'lander' | 'probe' | 'debris' | 'depot' | 'shipyard' | 'mining' | 'defence';
export interface Sat { id: string; name: string; kind: SatKind; body: BodyId | 'Sun'; /** altitude above the surface, km (Sun: distance in AU) */ alt: number; incDeg: number; era: 'real' | 'future'; /** what the player can do there */ use: string; count?: number; heliocentric?: { au: number; incDeg: number } }
const R = (id: string, name: string, kind: SatKind, body: Sat['body'], alt: number, incDeg: number, use: string, count?: number): Sat => ({ id, name, kind, body, alt, incDeg, era: 'real', use, count });
const F = (id: string, name: string, kind: SatKind, body: Sat['body'], alt: number, incDeg: number, use: string, count?: number): Sat => ({ id, name, kind, body, alt, incDeg, era: 'future', use, count });
export const SATELLITES: Sat[] = [
	R('iss', 'International Space Station', 'station', 'Earth', 420, 51.6, 'Dock, trade, rest', 1), R('tiangong', 'Tiangong', 'station', 'Earth', 390, 41.5, 'Dock, contracts', 1),
	R('hubble', 'Hubble Space Telescope', 'observatory', 'Earth', 540, 28.5, 'Science: fly-by survey', 1), R('gps', 'GPS-style navigation constellation', 'navigation', 'Earth', 20200, 55, 'Free position fix; jam or spoof (stealth)', 31),
	R('geo', 'Geostationary belt', 'comms', 'Earth', 35786, 0, 'Relay hubs; scan for signals', 500), R('leo-mega', 'Low-orbit broadband shells', 'comms', 'Earth', 550, 53, 'Dense traffic; collision risk', 6000),
	R('debris', 'Orbital debris field', 'debris', 'Earth', 800, 98, 'Salvage and hazard', 30000), R('weather', 'Weather satellites (polar and geo)', 'science', 'Earth', 850, 98.7, 'Data runs', 60),
	R('jwst', 'Webb-class infrared observatory (Sun-Earth L2)', 'observatory', 'Sun', 1, 0, 'Science: calibrate', 1), R('soho', 'Solar observatory (Sun-Earth L1)', 'observatory', 'Sun', 1, 0, 'Science: solar storms', 1),
	R('lro', 'Lunar reconnaissance orbiter', 'science', 'Moon', 50, 90, 'Scan: surface mapping', 1), R('gateway', 'Lunar gateway (NRHO)', 'station', 'Moon', 3000, 90, 'Dock, refuel, crew rotation', 1),
	R('mro', 'Mars reconnaissance orbiter', 'science', 'Mars', 300, 93, 'Scan: high-resolution survey', 1), R('maven', 'Mars atmosphere orbiter', 'science', 'Mars', 6000, 75, 'Science: atmosphere', 1),
	R('rovers', 'Mars rovers (Curiosity and Perseverance class)', 'lander', 'Mars', 0, 0, 'Heritage sites: protected zones', 2),
	R('juno', 'Jupiter polar orbiter', 'science', 'Jupiter', 4200, 90, 'Science: radiation belts', 1), R('parker', 'Solar probe', 'probe', 'Sun', 0.05, 3.4, 'Science: corona (lethal heat)', 1),
	R('voyager', 'Voyager 1 and 2', 'probe', 'Sun', 160, 35, 'Find and salute: heritage objects', 2), R('pioneer', 'Pioneer 10 and 11', 'probe', 'Sun', 130, 3, 'Heritage', 2), R('nh', 'New Horizons', 'probe', 'Sun', 60, 2, 'Heritage', 1),
	F('ring', 'Aegis Ring stations (one per major world)', 'station', 'Earth', 400, 0, 'Dock, refuel, repair, trade', 8), F('relay-net', 'Deep-space relay network (Earth, Mars, Jupiter, Saturn)', 'relay', 'Sun', 5, 0, 'Comms range: lose it past the last relay', 12),
	F('l-depots', 'Lagrange fuel depots', 'depot', 'Sun', 1, 0, 'Refuel on long trips', 6), F('drydock', 'Orbital drydock', 'shipyard', 'Earth', 450, 28, 'Buy, build and refit ships', 1), F('moon-driver', 'Mare mass driver', 'mining', 'Moon', 0, 0, 'Ore export contracts', 1),
	F('ceres-mine', 'Ceres mining hub', 'mining', 'Sun', 2.77, 10.6, 'Industry play-style', 1), F('he3-scoops', 'Gas-giant scoop platforms', 'depot', 'Saturn', 120, 0, 'Scoop fuel, sell He-3', 3),
	F('europa-lab', 'Europa ice-shell lab', 'science', 'Europa', 100, 0, 'Science contracts', 1), F('titan-port', 'Titan skyport', 'station', 'Titan', 150, 0, 'Dock, trade', 1),
	F('picket', 'Navy picket line', 'defence', 'Earth', 36000, 0, 'Law: transponder checks', 12), F('pluto-gate', 'Tombaugh Station', 'station', 'Pluto', 300, 0, 'End-of-the-line hub', 1),
];
export const satsAt = (body: Sat['body']) => SATELLITES.filter((s) => s.body === body);
export const byKind = (k: SatKind) => SATELLITES.filter((s) => s.kind === k);
export const totalObjects = () => SATELLITES.reduce((a, s) => a + (s.count ?? 1), 0);
