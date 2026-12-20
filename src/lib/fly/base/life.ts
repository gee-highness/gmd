// What moves in the Vault: tool robots (more of them as the Vault grows), two people walking their rounds, and the look of each tier.
export interface P3 { x: number; y: number; z: number; yaw: number }
export const robotCount = (tier: number) => [1, 3, 5, 8][Math.max(0, Math.min(3, Math.floor(tier)))];
/** Hovering robot `i`: a slow loop through the bay gallery, above head height, pausing to nod at things. */
export function robotAt(i: number, t: number): P3 {
	const speed = 0.16 + (i % 3) * 0.03, a = t * speed + i * 2.399, rx = 3.2 + (i % 4) * 0.55, rz = 4.6 + (i % 3) * 0.6;
	return { x: Math.cos(a) * rx, z: 3 + Math.sin(a) * rz, y: 2.9 + (i % 3) * 0.45 + Math.sin(t * 2.1 + i) * 0.08, yaw: Math.atan2(-Math.sin(a) * rx, Math.cos(a) * rz) };
}
export const ROUNDS: { from: [number, number]; to: [number, number]; speed: number; rest: number }[] = [
	{ from: [-2.6, -2.6], to: [-2.6, 8.2], speed: 0.9, rest: 4 },
	{ from: [2.9, 7.8], to: [2.9, -2.4], speed: 0.75, rest: 6 },
];
/** A person on round `i`: walks end to end, rests, turns back. `moving` drives the walk cycle. */
export function walkerAt(i: number, t: number): P3 & { moving: boolean; phase: number } {
	const r = ROUNDS[i % ROUNDS.length], len = Math.hypot(r.to[0] - r.from[0], r.to[1] - r.from[1]), leg = len / r.speed, cycle = 2 * (leg + r.rest), c = ((t % cycle) + cycle) % cycle;
	const back = c >= leg + r.rest, u = back ? c - leg - r.rest : c, moving = u < leg, k = Math.min(1, u / leg);
	const [a, b] = back ? [r.to, r.from] : [r.from, r.to];
	return { x: a[0] + (b[0] - a[0]) * k, y: 0, z: a[1] + (b[1] - a[1]) * k, yaw: Math.atan2(b[0] - a[0], b[1] - a[1]), moving, phase: moving ? (u * r.speed * Math.PI) / 0.7 : 0 };
}
export interface Gait { thighL: number; thighR: number; kneeL: number; kneeR: number; armL: number; armR: number; bob: number }
/** Joint swings (radians) for a walking stride; all zero when standing. */
export function gait(phase: number, moving: boolean): Gait {
	if (!moving) return { thighL: 0, thighR: 0, kneeL: 0, kneeR: 0, armL: 0, armR: 0, bob: 0 };
	const s = Math.sin(phase);
	return { thighL: 0.45 * s, thighR: -0.45 * s, kneeL: 0.6 * Math.max(0, Math.cos(phase)), kneeR: 0.6 * Math.max(0, -Math.cos(phase)), armL: -0.3 * s, armR: 0.3 * s, bob: 0.025 * Math.abs(Math.cos(phase)) };
}
