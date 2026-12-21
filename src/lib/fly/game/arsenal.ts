// src/lib/fly/game/arsenal.ts - the hand weapons you can pull from the item wheel on foot, and the rules of firing them (rate, magazine, reload).
// Pure, so the rules are tested. The scene draws the bolts; this decides when a trigger pull makes any.
export interface Arm {
	id: string; name: string; icon: string; blurb: string;
	/** seconds between shots */ every: number; /** bolts per shot */ pellets: number; /** radians of scatter */ spread: number;
	/** m/s */ speed: number; /** metres the bolt flies */ range: number; /** rounds in a magazine */ mag: number; /** seconds to reload */ reload: number;
	/** bolt colour */ colour: number; /** bolt size, m */ size: number; /** holding the trigger keeps firing */ auto: boolean; /** wide, slow, bursting bolt */ blast: boolean;
	/** hit points taken per bolt */ damage: number; /** metres a burst reaches (0 = none) */ splash: number;
}

export const ARMS: readonly Arm[] = [
	{ id: 'stunner', name: 'Stunner', icon: '⚡', blurb: 'Non-lethal arc: drops a target without a scratch', every: 0.6, pellets: 1, spread: 0.004, speed: 260, range: 60, mag: 12, reload: 1.4, colour: 0x7fd8ff, size: 0.09, auto: false, blast: false, damage: 35, splash: 0 },
	{ id: 'pistol', name: 'Pulse pistol', icon: '🔫', blurb: 'Light sidearm: quick, accurate, steady', every: 0.22, pellets: 1, spread: 0.006, speed: 420, range: 180, mag: 15, reload: 1.3, colour: 0xffd27a, size: 0.07, auto: false, blast: false, damage: 18, splash: 0 },
	{ id: 'smg', name: 'Burst gun', icon: '🌀', blurb: 'Fast automatic fire at close range', every: 0.075, pellets: 1, spread: 0.028, speed: 380, range: 120, mag: 36, reload: 1.8, colour: 0xffa04a, size: 0.06, auto: true, blast: false, damage: 8, splash: 0 },
	{ id: 'rifle', name: 'Pulse rifle', icon: '🎯', blurb: 'The all-round rifle: reach and rate', every: 0.12, pellets: 1, spread: 0.012, speed: 560, range: 400, mag: 30, reload: 2.1, colour: 0xff7a5a, size: 0.08, auto: true, blast: false, damage: 14, splash: 0 },
	{ id: 'scatter', name: 'Scattergun', icon: '💥', blurb: 'A cloud of bolts: devastating up close', every: 0.85, pellets: 9, spread: 0.075, speed: 300, range: 45, mag: 6, reload: 2.6, colour: 0xffc04a, size: 0.07, auto: false, blast: false, damage: 9, splash: 0 },
	{ id: 'rail', name: 'Rail rifle', icon: '📏', blurb: 'One fast bolt that goes a long way', every: 1.2, pellets: 1, spread: 0.0015, speed: 1500, range: 900, mag: 5, reload: 2.8, colour: 0xb9a4ff, size: 0.14, auto: false, blast: false, damage: 120, splash: 0 },
	{ id: 'launcher', name: 'Grenade launcher', icon: '🧨', blurb: 'A slow bursting round, lobbed ahead', every: 1.4, pellets: 1, spread: 0.01, speed: 90, range: 160, mag: 4, reload: 3.2, colour: 0x9dff7a, size: 0.35, auto: false, blast: true, damage: 90, splash: 7 },
	{ id: 'cutter', name: 'Plasma cutter', icon: '🔥', blurb: 'A short, hot stream: cuts and clears', every: 0.05, pellets: 1, spread: 0.05, speed: 120, range: 18, mag: 80, reload: 2.2, colour: 0x66ffd0, size: 0.12, auto: true, blast: false, damage: 6, splash: 0 },
];

export interface Trigger { mag: number; cool: number; reloading: number }
export const loaded = (a: Arm): Trigger => ({ mag: a.mag, cool: 0, reloading: 0 });

/** Time passes. */
export function tick(t: Trigger, a: Arm, dt: number): Trigger {
	const reloading = Math.max(0, t.reloading - dt);
	return { mag: t.reloading > 0 && reloading === 0 ? a.mag : t.mag, cool: Math.max(0, t.cool - dt), reloading };
}
/** The trigger is pulled: whether a shot goes, and the state after. */
export function pull(t: Trigger, a: Arm): { fired: boolean; t: Trigger } {
	if (t.reloading > 0 || t.cool > 0) return { fired: false, t };
	if (t.mag <= 0) return { fired: false, t: { ...t, reloading: a.reload } };
	const mag = t.mag - 1;
	return { fired: true, t: mag === 0 ? { mag, cool: a.every, reloading: a.reload } : { mag, cool: a.every, reloading: 0 } };
}
export function reload(t: Trigger, a: Arm): Trigger { return t.reloading > 0 || t.mag >= a.mag ? t : { ...t, reloading: a.reload }; }
export const armOf = (id: string): Arm | undefined => ARMS.find((a) => a.id === id);

/** Directions for one shot: `pellets` unit vectors scattered round `dir` (deterministic from `seed`). */
export function scatter(dir: [number, number, number], a: Arm, seed: number): [number, number, number][] {
	const d = Math.hypot(...dir) || 1, f: [number, number, number] = [dir[0] / d, dir[1] / d, dir[2] / d];
	const ref: [number, number, number] = Math.abs(f[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
	const u: [number, number, number] = [f[1] * ref[2] - f[2] * ref[1], f[2] * ref[0] - f[0] * ref[2], f[0] * ref[1] - f[1] * ref[0]], ul = Math.hypot(...u) || 1;
	const U: [number, number, number] = [u[0] / ul, u[1] / ul, u[2] / ul], V: [number, number, number] = [f[1] * U[2] - f[2] * U[1], f[2] * U[0] - f[0] * U[2], f[0] * U[1] - f[1] * U[0]];
	const rnd = (n: number) => { const x = Math.sin(seed * 12.9898 + n * 78.233) * 43758.5453; return x - Math.floor(x); };
	return Array.from({ length: a.pellets }, (_, i) => {
		const r = a.spread * Math.sqrt(rnd(i * 2)), th = rnd(i * 2 + 1) * Math.PI * 2, x = Math.cos(th) * r, y = Math.sin(th) * r;
		const o: [number, number, number] = [f[0] + U[0] * x + V[0] * y, f[1] + U[1] * x + V[1] * y, f[2] + U[2] * x + V[2] * y], l = Math.hypot(...o);
		return [o[0] / l, o[1] / l, o[2] / l];
	});
}
