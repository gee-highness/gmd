// Guided missiles and the things that fool them. Positions are relative to the player's ship, metres.
export type V3 = [number, number, number];
export type Seeker = 'ir' | 'em';
export interface Missile { id: number; pos: V3; vel: V3; seeker: Seeker; life: number; /** 'me' or a contact id */ target: string; fooled: boolean }
export const ACCEL = 260, TURN = 3.2, HIT_M = 14, LIFE_S = 14;

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);

export function launch(id: number, from: V3, vel: V3, dir: V3, seeker: Seeker, target: string): Missile {
	const l = len(dir) || 1, d: V3 = [dir[0] / l, dir[1] / l, dir[2] / l];
	return { id, pos: [from[0] + d[0] * 20, from[1] + d[1] * 20, from[2] + d[2] * 20], vel: [vel[0] + d[0] * 60, vel[1] + d[1] * 60, vel[2] + d[2] * 60], seeker, life: LIFE_S, target, fooled: false };
}

/** Flares draw off heat seekers, chaff draws off radar ones; the other kind hardly notices. `roll` is 0..1. */
export const fooledBy = (seeker: Seeker, what: 'flare' | 'chaff', range: number, roll: number) => roll < ((seeker === 'ir') === (what === 'flare') ? (range > 150 ? 0.8 : 0.45) : 0.08);

/** One step of flight towards a target; a fooled missile flies straight on until it burns out. */
export function stepMissile(m: Missile, target: V3, targetVel: V3, dt: number): { missile: Missile | null; hit: boolean } {
	const life = m.life - dt;
	if (life <= 0) return { missile: null, hit: false };
	let vel = m.vel;
	if (!m.fooled) {
		const to = sub(target, m.pos), range = len(to), closing = Math.max(120, len(sub(m.vel, targetVel))), lead = Math.min(3, range / closing);
		const aim: V3 = [to[0] + (targetVel[0] - m.vel[0]) * lead * 0.6, to[1] + (targetVel[1] - m.vel[1]) * lead * 0.6, to[2] + (targetVel[2] - m.vel[2]) * lead * 0.6];
		const a = len(aim) || 1, speed = len(m.vel), v: V3 = speed > 0 ? [m.vel[0] / speed, m.vel[1] / speed, m.vel[2] / speed] : [aim[0] / a, aim[1] / a, aim[2] / a];
		const k = Math.min(1, TURN * dt), n: V3 = [v[0] + (aim[0] / a - v[0]) * k, v[1] + (aim[1] / a - v[1]) * k, v[2] + (aim[2] / a - v[2]) * k], nl = len(n) || 1, s = Math.min(900, speed + ACCEL * dt);
		vel = [(n[0] / nl) * s, (n[1] / nl) * s, (n[2] / nl) * s];
	}
	const pos: V3 = [m.pos[0] + vel[0] * dt, m.pos[1] + vel[1] * dt, m.pos[2] + vel[2] * dt];
	// the closest the two came during this step, so a fast missile cannot skip through
	const d0 = sub(m.pos, target), rel: V3 = [(vel[0] - targetVel[0]) * dt, (vel[1] - targetVel[1]) * dt, (vel[2] - targetVel[2]) * dt], rr = rel[0] ** 2 + rel[1] ** 2 + rel[2] ** 2;
	const t = rr > 0 ? Math.max(0, Math.min(1, -(d0[0] * rel[0] + d0[1] * rel[1] + d0[2] * rel[2]) / rr)) : 0;
	const hit = !m.fooled && Math.hypot(d0[0] + rel[0] * t, d0[1] + rel[1] * t, d0[2] + rel[2] * t) < HIT_M;
	return { missile: hit ? null : { ...m, pos, vel, life }, hit };
}
