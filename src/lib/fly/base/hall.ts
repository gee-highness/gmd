// A station concourse on foot: the counters you can walk up to, and the walls and counters that stop you.
export interface Spot { x: number; z: number }
export type CounterId = 'market' | 'services' | 'jobs' | 'law' | 'airlock';
export interface Counter { id: CounterId; name: string; x: number; z: number; w: number; d: number; colour: number }
export const HALL = { half: 7, back: -10, front: 6, floor: -1.65 };
export const HALL_START: Spot = { x: 0, z: 4 };
export const COUNTERS: Counter[] = [
	{ id: 'market', name: 'Market', x: -5.6, z: -6, w: 1.4, d: 3, colour: 0xffb454 },
	{ id: 'services', name: 'Dock services', x: 5.6, z: -6, w: 1.4, d: 3, colour: 0x7dffb0 },
	{ id: 'jobs', name: 'Contract board', x: -5.9, z: 0, w: 0.8, d: 2.6, colour: 0x49d6ff },
	{ id: 'law', name: 'Authority desk', x: 5.6, z: 0, w: 1.4, d: 2.4, colour: 0xff7d9a },
	{ id: 'airlock', name: 'Airlock to your ship', x: 0, z: 5.8, w: 2.4, d: 0.3, colour: 0xbff4ff },
];
const R = 0.35;
const inside = (p: Spot, c: Counter) => Math.abs(p.x - c.x) < c.w / 2 + R && Math.abs(p.z - c.z) < c.d / 2 + R;

/** One step: `yaw` 0 faces the airlock end (+z) and grows turning left. Blocked sideways or forward, you slide along. */
export function hallStep(p: Spot, yaw: number, forward: number, side: number, dt: number): Spot {
	const n = Math.hypot(forward, side), v = n ? (2.6 * Math.min(1, n) * dt) / n : 0, f = forward * v, s = side * v;
	const clamp = (q: Spot): Spot => ({ x: Math.max(-HALL.half + R, Math.min(HALL.half - R, q.x)), z: Math.max(HALL.back + R, Math.min(HALL.front - R, q.z)) });
	const to = clamp({ x: p.x + Math.sin(yaw) * f - Math.cos(yaw) * s, z: p.z + Math.cos(yaw) * f + Math.sin(yaw) * s });
	const clear = (q: Spot) => !COUNTERS.some((c) => c.id !== 'airlock' && inside(q, c));
	if (clear(to)) return to;
	if (clear({ x: to.x, z: p.z })) return { x: to.x, z: p.z };
	return clear({ x: p.x, z: to.z }) ? { x: p.x, z: to.z } : p;
}
/** The counter close enough to use, if any. */
export const counterAt = (p: Spot): Counter | null => COUNTERS.find((c) => Math.abs(p.x - c.x) < c.w / 2 + 1.2 && Math.abs(p.z - c.z) < c.d / 2 + 1.2) ?? null;
