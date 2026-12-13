// Achievements, career statistics and log, difficulty presets, tutorial steps and hints, cheat flags.
export interface Stats { landings: number; crashes: number; contracts: number; salvaged: number; distanceKm: number; maxSpeed: number; planetsVisited: string[]; creditsEarned: number; crewHired: number; scans: number; docked: number; rescues: number; flightSeconds: number; cheated: boolean }
export const newStats = (): Stats => ({ landings: 0, crashes: 0, contracts: 0, salvaged: 0, distanceKm: 0, maxSpeed: 0, planetsVisited: [], creditsEarned: 0, crewHired: 0, scans: 0, docked: 0, rescues: 0, flightSeconds: 0, cheated: false });
export interface Achievement { id: string; name: string; desc: string; test: (s: Stats) => boolean; hidden?: boolean }
const A = (id: string, name: string, desc: string, test: (s: Stats) => boolean, hidden = false): Achievement => ({ id, name, desc, test, hidden });
export const ACHIEVEMENTS: Achievement[] = [
	A('first-landing', 'Wheels down', 'Land safely for the first time', (s) => s.landings >= 1), A('ten-landings', 'Regular', 'Land safely ten times', (s) => s.landings >= 10), A('fifty-landings', 'Frequent flyer', 'Land safely fifty times', (s) => s.landings >= 50),
	A('first-contract', 'Open for business', 'Finish a contract', (s) => s.contracts >= 1), A('ten-contracts', 'Reliable', 'Finish ten contracts', (s) => s.contracts >= 10), A('thirty-contracts', 'Known quantity', 'Finish thirty contracts', (s) => s.contracts >= 30),
	A('first-salvage', 'One person’s rubbish', 'Salvage a piece of debris', (s) => s.salvaged >= 1), A('salvage-20', 'Orbital cleaner', 'Salvage twenty pieces of debris', (s) => s.salvaged >= 20),
	A('fast', 'Quick', 'Reach 10 km/s', (s) => s.maxSpeed >= 10000), A('very-fast', 'Faster than a rifle round, ten times over', 'Reach 30 km/s', (s) => s.maxSpeed >= 30000),
	A('moon', 'The Moon', 'Visit the Moon', (s) => s.planetsVisited.includes('Moon')), A('mars', 'Red dust', 'Visit Mars', (s) => s.planetsVisited.includes('Mars')), A('jupiter', 'The big one', 'Visit Jupiter', (s) => s.planetsVisited.includes('Jupiter')), A('pluto', 'Edge of the map', 'Visit Pluto', (s) => s.planetsVisited.includes('Pluto')),
	A('tourist', 'Grand tour', 'Visit five different worlds', (s) => s.planetsVisited.length >= 5), A('everywhere', 'Everywhere', 'Visit ten different worlds', (s) => s.planetsVisited.length >= 10),
	A('marathon', 'Long haul', 'Cover a million kilometres', (s) => s.distanceKm >= 1e6), A('au', 'One AU', 'Cover 150 million kilometres', (s) => s.distanceKm >= 1.5e8),
	A('rich', 'Comfortable', 'Earn 100,000 credits', (s) => s.creditsEarned >= 1e5), A('very-rich', 'Fleet money', 'Earn 1,000,000 credits', (s) => s.creditsEarned >= 1e6),
	A('crew-1', 'Not alone', 'Hire your first crewmate', (s) => s.crewHired >= 1), A('crew-5', 'Full complement', 'Hire five crewmates', (s) => s.crewHired >= 5),
	A('scan-1', 'Surveyor', 'Complete a scan', (s) => s.scans >= 1), A('dock-1', 'Soft contact', 'Dock with a station', (s) => s.docked >= 1), A('dock-25', 'Smooth hands', 'Dock twenty-five times', (s) => s.docked >= 25),
	A('rescue-1', 'Heard the call', 'Rescue someone', (s) => s.rescues >= 1), A('rescue-10', 'Lifeline', 'Rescue ten people', (s) => s.rescues >= 10),
	A('hours-1', 'One hour', 'Fly for an hour', (s) => s.flightSeconds >= 3600), A('hours-10', 'Ten hours', 'Fly for ten hours', (s) => s.flightSeconds >= 36000),
	A('crash-1', 'Learning experience', 'Crash for the first time', (s) => s.crashes >= 1, true), A('crash-10', 'Insurance loves you', 'Crash ten times', (s) => s.crashes >= 10, true),
];
export interface Career { stats: Stats; unlocked: Record<string, number>; log: { at: number; text: string }[]; difficulty: string; hints: boolean; tutorial: { step: number; done: boolean } }
export const newCareer = (difficulty = 'standard'): Career => ({ stats: newStats(), unlocked: {}, log: [], difficulty, hints: true, tutorial: { step: 0, done: false } });
/** Unlock any newly earned achievements (not while cheating). Returns the new ids. */
export function evaluate(c: Career, day: number): string[] { if (c.stats.cheated) return []; const fresh: string[] = []; for (const a of ACHIEVEMENTS) if (!c.unlocked[a.id] && a.test(c.stats)) { c.unlocked[a.id] = day; fresh.push(a.id); note(c, day, `Achievement: ${a.name}`); } return fresh; }
export function note(c: Career, at: number, text: string, cap = 200) { c.log.push({ at, text }); if (c.log.length > cap) c.log.splice(0, c.log.length - cap); }
export type StatKey = 'landings' | 'crashes' | 'contracts' | 'salvaged' | 'scans' | 'docked' | 'rescues' | 'crewHired';
export function bump(c: Career, key: StatKey, by = 1) { c.stats[key] += by; }
export function visit(c: Career, body: string) { if (!c.stats.planetsVisited.includes(body)) c.stats.planetsVisited.push(body); }
export function fly(c: Career, seconds: number, speed: number, km: number) { c.stats.flightSeconds += seconds; c.stats.maxSpeed = Math.max(c.stats.maxSpeed, speed); c.stats.distanceKm += km; }
export function earn(c: Career, credits: number) { if (credits > 0) c.stats.creditsEarned += credits; }
export const progress = (c: Career) => ({ done: Object.keys(c.unlocked).length, total: ACHIEVEMENTS.length, percent: Math.round(100 * Object.keys(c.unlocked).length / ACHIEVEMENTS.length) });
// ---- Difficulty presets
export interface Difficulty { id: string; name: string; fuelCost: number; damage: number; wages: number; rewards: number; assists: boolean; insurance: number; permadeath: boolean; blurb: string }
export const DIFFICULTIES: Difficulty[] = [
	{ id: 'story', name: 'Story', fuelCost: 0.5, damage: 0.4, wages: 0.5, rewards: 1.2, assists: true, insurance: 1, permadeath: false, blurb: 'Relaxed. Assists on, cheap fuel, forgiving damage.' },
	{ id: 'standard', name: 'Standard', fuelCost: 1, damage: 1, wages: 1, rewards: 1, assists: true, insurance: 0.8, permadeath: false, blurb: 'The intended game.' },
	{ id: 'veteran', name: 'Veteran', fuelCost: 1.4, damage: 1.4, wages: 1.3, rewards: 1.1, assists: true, insurance: 0.5, permadeath: false, blurb: 'Costlier fuel, harder knocks, thinner insurance.' },
	{ id: 'realist', name: 'Realist', fuelCost: 2, damage: 2, wages: 1.6, rewards: 1.5, assists: false, insurance: 0.25, permadeath: false, blurb: 'Assists off, orbital mechanics unforgiving, better pay.' },
	{ id: 'ironman', name: 'Ironman', fuelCost: 2, damage: 2, wages: 1.6, rewards: 2, assists: false, insurance: 0, permadeath: true, blurb: 'One save. A crash is final.' },
];
export const difficultyById = (id: string) => DIFFICULTIES.find((d) => d.id === id) ?? DIFFICULTIES[1];
// ---- Tutorial and hints
export interface TutorialStep { id: string; title: string; text: string; widget?: string; done: (s: Stats, flags: Record<string, boolean>) => boolean }
export const TUTORIAL: TutorialStep[] = [
	{ id: 'throttle', title: 'Open the throttle', text: 'Hold Shift to raise throttle. Watch the throttle bar and your fuel.', widget: 'throttle', done: (_s, f) => !!f.throttled },
	{ id: 'orient', title: 'Point the nose', text: 'W/S pitch, A/D yaw, Q/E roll. Press T for prograde hold.', widget: 'crosshair', done: (_s, f) => !!f.oriented },
	{ id: 'orbit', title: 'Reach orbit', text: 'Burn prograde until your periapsis clears the atmosphere, then press O to circularise.', widget: 'altitude', done: (_s, f) => !!f.orbited },
	{ id: 'target', title: 'Pick a target', text: 'Open the navigation panel, choose a station and press G for the autopilot.', widget: 'route', done: (_s, f) => !!f.targeted },
	{ id: 'dock', title: 'Dock', text: 'Match velocity, close to under 80 m and 3 m/s.', widget: 'docking', done: (s) => s.docked >= 1 },
	{ id: 'contract', title: 'Take a job', text: 'Pick a contract in the Terminal, deliver it, get paid.', widget: 'objective', done: (s) => s.contracts >= 1 },
	{ id: 'land', title: 'Land', text: 'Retro-burn, keep vertical speed under 5 m/s, deploy the gear.', widget: 'landing', done: (s) => s.landings >= 1 },
];
export const currentStep = (c: Career, flags: Record<string, boolean>): TutorialStep | null => { if (c.tutorial.done || !c.hints) return null; let i = c.tutorial.step; while (i < TUTORIAL.length && TUTORIAL[i].done(c.stats, flags)) i++; c.tutorial.step = i; if (i >= TUTORIAL.length) { c.tutorial.done = true; return null; } return TUTORIAL[i]; };
export const HINTS = ['Fuel is cheaper at the Aegis Ring than at the Moon.', 'Heat above 100% halves your engines.', 'Secure cargo with V before a hard burn.', 'Salvage tugs pay better for larger debris.', 'Your crew gets restless if you never land.', 'Ask the dock master about work; they remember how you treat people.', 'Warp only works in NAV mode.', 'Aerobraking saves fuel but heats the hull.'];
export const hintFor = (seed: number) => HINTS[Math.abs(Math.floor(seed)) % HINTS.length];
// ---- Cheats (mark the save so achievements stop)
export const CHEATS = ['credits', 'refuel', 'repair', 'unlock-all-ships', 'warp-anywhere', 'god-mode'] as const;
export type Cheat = typeof CHEATS[number];
export function cheat(c: Career, what: Cheat, day: number) { c.stats.cheated = true; note(c, day, `Cheat used: ${what}`); }
