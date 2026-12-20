// What in 2185 rests on present-day fact, what is a plausible extrapolation and what is invented for the game. Shown in the Codex.
export type Grade = 'real' | 'plausible' | 'invented';
export interface Claim { topic: string; grade: Grade; note: string }
export const REALITY: Claim[] = [
	{ topic: 'Planet and moon sizes, gravity, orbits', grade: 'real', note: 'Published values; positions follow the calendar.' },
	{ topic: 'Terrain landmarks', grade: 'real', note: 'Olympus Mons, Hellas, the lunar maria and Sputnik Planitia are where they are today. Small craters are generated.' },
	{ topic: 'Orbital flight and transfers', grade: 'real', note: 'Newtonian gravity: you orbit, coast and burn as real spacecraft do.' },
	{ topic: 'Atmospheres and re-entry heating', grade: 'real', note: 'Density falls with height and heating grows with the cube of speed (Sutton–Graves).' },
	{ topic: 'Apollo and rover sites', grade: 'real', note: 'The historic hardware is there now. The legal buffers around it are 2185 fiction.' },
	{ topic: 'Lunar ice, helium-3 and regolith mining', grade: 'plausible', note: 'The resources are measured; an industry around them does not exist yet.' },
	{ topic: 'Mass drivers', grade: 'plausible', note: 'Studied since the 1970s, never built at this scale.' },
	{ topic: 'Spin-gravity stations', grade: 'plausible', note: 'The physics is sound; nothing this large has flown.' },
	{ topic: 'Orbital-lift tether', grade: 'plausible', note: 'Needs materials stronger than anything made in bulk today.' },
	{ topic: 'Torch drives', grade: 'invented', note: 'Weeks to Pluto needs an engine far beyond known physics budgets.' },
	{ topic: 'Energy shields', grade: 'invented', note: 'Game device. No known way to make one.' },
	{ topic: 'Cities, companies and people of 2185', grade: 'invented', note: 'All fiction.' },
];
export const byGrade = (g: Grade) => REALITY.filter((c) => c.grade === g);
