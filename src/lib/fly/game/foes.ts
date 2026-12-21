// src/lib/fly/game/foes.ts - hostile drones met on foot: hit tests for bolts and bursts, damage with falloff, and their upkeep. Pure; the scene draws them.
import type { Arm } from './arsenal';
export type V = [number, number, number];
export interface Foe { id: number; pos: V; hp: number; max: number; radius: number; /** seconds the last hit still shows */ flash: number }

export const makeFoe = (id: number, pos: V, max = 60, radius = 1.1): Foe => ({ id, pos, hp: max, max, radius, flash: 0 });
export const alive = (f: Foe) => f.hp > 0;

/** Distance along a bolt's step (from `a` to `b`) at which it enters the sphere, or -1 for a miss. */
export function segmentHit(a: V, b: V, c: V, r: number): number {
	const d: V = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], len = Math.hypot(...d);
	if (len === 0) return -1;
	const u: V = [d[0] / len, d[1] / len, d[2] / len], m: V = [a[0] - c[0], a[1] - c[1], a[2] - c[2]];
	const k = m[0] * u[0] + m[1] * u[1] + m[2] * u[2], q = m[0] * m[0] + m[1] * m[1] + m[2] * m[2] - r * r;
	if (q > 0 && k > 0) return -1;
	const disc = k * k - q; if (disc < 0) return -1;
	const t = Math.max(0, -k - Math.sqrt(disc));
	return t <= len ? t : -1;
}

/** Hit points a burst takes off something `dist` metres from its centre: full at the middle, nothing at the edge. */
export const splashDamage = (arm: Arm, dist: number): number => (arm.splash > 0 && dist < arm.splash ? Math.round(arm.damage * (1 - dist / arm.splash)) : 0);

export function hurt(f: Foe, amount: number): boolean { if (f.hp <= 0 || amount <= 0) return false; f.hp = Math.max(0, f.hp - amount); f.flash = 0.15; return f.hp === 0; }

/** The first foe a step of a bolt reaches, and how far along it. */
export function firstHit(foes: Foe[], a: V, b: V): { foe: Foe; at: number } | undefined {
	let best: { foe: Foe; at: number } | undefined;
	for (const f of foes) { if (!alive(f)) continue; const t = segmentHit(a, b, f.pos, f.radius); if (t >= 0 && (!best || t < best.at)) best = { foe: f, at: t }; }
	return best;
}

/** A burst at `at`: damages every live foe in reach; returns the ones it destroyed. */
export function burst(foes: Foe[], arm: Arm, at: V): Foe[] {
	const dead: Foe[] = [];
	for (const f of foes) { if (!alive(f)) continue; if (hurt(f, splashDamage(arm, Math.hypot(f.pos[0] - at[0], f.pos[1] - at[1], f.pos[2] - at[2])))) dead.push(f); }
	return dead;
}

/** Drones come in small groups round the player and are renewed after a pause once cleared. */
export function wave(seed: number, centre: V, count = 3): V[] {
	return Array.from({ length: count }, (_, i) => { const a = (seed * 2.399 + i * 2.094) % (Math.PI * 2), d = 28 + ((seed * 7 + i * 13) % 22), h = 3 + ((seed + i * 5) % 6);
		return [centre[0] + Math.cos(a) * d, centre[1] + h, centre[2] + Math.sin(a) * d] as V; });
}

// ── drones fire back ──
export const DRONE_SHOT = { speed: 55, damage: 7, every: 2.4, range: 90, aim: 0.045 };
/** Time until a drone's next shot, a little different for each so they do not fire together. */
export const nextShot = (f: Foe, seq: number): number => DRONE_SHOT.every * (0.8 + 0.5 * ((Math.sin(f.id * 12.9898 + seq * 78.233) * 43758.5453) % 1 + 1) % 1);
/** The direction a drone shoots at the player, spoiled by a few degrees so a moving player can dodge. */
export function droneAim(from: V, target: V, seed: number): V | undefined {
	const d: V = [target[0] - from[0], target[1] - from[1], target[2] - from[2]], len = Math.hypot(...d);
	if (len < 4 || len > DRONE_SHOT.range) return undefined;
	const j = (n: number) => { const x = Math.sin(seed * 12.9898 + n * 78.233) * 43758.5453; return (x - Math.floor(x) - 0.5) * 2 * DRONE_SHOT.aim; };
	const o: V = [d[0] / len + j(1), d[1] / len + j(2), d[2] / len + j(3)], l = Math.hypot(...o);
	return [o[0] / l, o[1] / l, o[2] / l];
}
export interface Vitals { hp: number; max: number; /** seconds since the last hit */ calm: number }
export const newVitals = (max = 100): Vitals => ({ hp: max, max, calm: 99 });
export function wound(v: Vitals, dmg: number): boolean { v.hp = Math.max(0, v.hp - dmg); v.calm = 0; return v.hp === 0; }
/** Health comes back slowly once you have been left alone for a few seconds. */
export function recover(v: Vitals, dt: number): void { v.calm += dt; if (v.calm > 5 && v.hp > 0) v.hp = Math.min(v.max, v.hp + 6 * dt); }
