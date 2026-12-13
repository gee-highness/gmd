// src/lib/fly/game/landseq.ts
// The landing sequence (docs/fly/23): touch down on the pad, roll onto the lift, siren, descend while the surface leaves slide shut
// over the ship and pilot, then the bay doors open on the base. Pure timeline; the ShipYard scene reads it every frame.
export interface LandStep { id: string; label: string; seconds: number; /** lift height 1 (surface) .. 0 (base) */ lift: number; /** surface leaves open 1 .. closed 0 */ iris: number; /** ship rolled onto the lift 0, on the pad 1 */ rail: number; /** base-side bay doors 0 closed .. 1 open */ bay: number; siren: boolean }
export const LAND: LandStep[] = [
	{ id: 'touch', label: 'Touchdown', seconds: 2, lift: 1, iris: 1, rail: 1, bay: 0, siren: false },
	{ id: 'sled', label: 'Rolling onto the lift', seconds: 3, lift: 1, iris: 1, rail: 0, bay: 0, siren: false },
	{ id: 'warn', label: 'Lift warning: stand clear', seconds: 1.5, lift: 1, iris: 1, rail: 0, bay: 0, siren: true },
	{ id: 'down-a', label: 'Descending: surface doors closing', seconds: 3, lift: 0.6, iris: 0.15, rail: 0, bay: 0, siren: true },
	{ id: 'down-b', label: 'Sealed. Descending', seconds: 3, lift: 0, iris: 0, rail: 0, bay: 0, siren: true },
	{ id: 'arrive', label: 'Bay doors opening', seconds: 2.5, lift: 0, iris: 0, rail: 0, bay: 1, siren: false },
	{ id: 'home', label: 'Welcome home', seconds: 1.5, lift: 0, iris: 0, rail: 0, bay: 1, siren: false },
];
export const landSeconds = () => LAND.reduce((a, s) => a + s.seconds, 0);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t, ease = (t: number) => t * t * (3 - 2 * t);
export type LandState = LandStep & { index: number; done: boolean; progress: number };
/** State at `t` seconds: values ease from the previous step's end values to this step's (the first step starts from its own values). */
export function landAt(t: number): LandState {
	let acc = 0, prev = LAND[0]; const total = landSeconds();
	for (let i = 0; i < LAND.length; i++) {
		const st = LAND[i]; if (t < acc + st.seconds) { const u = ease(Math.max(0, t - acc) / st.seconds), f = (k: 'lift' | 'iris' | 'rail' | 'bay') => (i === 0 ? st[k] : lerp(prev[k], st[k], u));
			return { ...st, lift: f('lift'), iris: f('iris'), rail: f('rail'), bay: f('bay'), index: i, done: false, progress: t / total }; }
		acc += st.seconds; prev = st;
	}
	return { ...LAND[LAND.length - 1], index: LAND.length - 1, done: true, progress: 1 };
}
