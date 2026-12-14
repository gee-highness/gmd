// src/lib/fly/menu/help.ts - contextual help: topics per screen, search, and tutorial steps with completion tracking. Pure.
export interface Topic { id: string; screens: string[]; title: string; body: string }
export const TOPICS: Topic[] = [
	{ id: 'fly-basics', screens: ['flight'], title: 'Flying', body: 'Throttle up with W or the left trigger. Pitch, yaw and roll steer. Tab opens the map.' },
	{ id: 'land', screens: ['flight', 'arrival'], title: 'Landing', body: 'Slow below the pad limit, lower legs, level up and touch down gently. Hard landings cut your pay.' },
	{ id: 'band', screens: ['hub', 'flight', 'home'], title: 'The Band', body: 'Press the backquote key or the Band button. Ask Juno for anything, call your ship, or read messages.' },
	{ id: 'save', screens: ['home', 'load', 'settings'], title: 'Saving', body: 'The game autosaves. Use Save / Load for slots, and export a .save file as a backup.' },
	{ id: 'insurance', screens: ['crash', 'arrival', 'hub'], title: 'Insurance', body: 'An insured ship pays out part of its value if it is lost. Rescue costs a small fee.' },
	{ id: 'map', screens: ['map', 'flight'], title: 'The map', body: 'Pick a destination to plan a route. Markers off-screen pin to the edge.' },
];
export const forScreen = (screen: string) => TOPICS.filter((t) => t.screens.includes(screen));
export function search(q: string): Topic[] { const w = q.toLowerCase().split(/\s+/).filter(Boolean); if (!w.length) return TOPICS; return TOPICS.filter((t) => w.every((x) => (t.title + ' ' + t.body).toLowerCase().includes(x))); }
export const TUTORIAL = ['throttle', 'steer', 'map', 'land', 'band'] as const;
export type Step = (typeof TUTORIAL)[number];
export const nextStep = (done: Step[]): Step | null => TUTORIAL.find((s) => !done.includes(s)) ?? null;
export const progress = (done: Step[]) => Math.round((TUTORIAL.filter((s) => done.includes(s)).length / TUTORIAL.length) * 100);
