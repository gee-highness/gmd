// Ambient ships around a station: each flies in along a lane from far out, slows to a halt near the station, waits, then leaves on another lane.
// Pure and deterministic in time, so every frame (and every player) sees the same traffic.
export type V3 = [number, number, number];
export interface Craft { pos: V3; dir: V3; speed: number; state: 'inbound' | 'waiting' | 'outbound' }

const IN_S = 150, WAIT_S = 45, OUT_S = 110, CYCLE = IN_S + WAIT_S + OUT_S, FAR = 3000, NEAR = 140;
const hash = (n: number): number => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const lane = (i: number, k: number): V3 => { const a = hash(i * 7 + k * 13) * Math.PI * 2, e = (hash(i * 3 + k * 5) - 0.5) * 0.9; return [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)]; };
const lerpV = (a: V3, b: V3, u: number): V3 => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];

/** Craft number `i` of `n` at time t seconds, in the station's own frame (metres). */
export function craftAt(t: number, i: number, n: number): Craft {
	const T = t + (i / Math.max(1, n)) * CYCLE, c = Math.floor(T / CYCLE), ph = T - c * CYCLE, inL = lane(i, c), outL = lane(i, c + 1);
	const park: V3 = [inL[0] * NEAR, inL[1] * NEAR + 25, inL[2] * NEAR];
	const far = (l: V3): V3 => [l[0] * FAR, l[1] * FAR, l[2] * FAR];
	if (ph < IN_S) { const u = ph / IN_S, e = 1 - (1 - u) ** 2, p = lerpV(far(inL), park, e); return { pos: p, dir: norm(sub(park, far(inL))), speed: ((FAR - NEAR) / IN_S) * 2 * (1 - u), state: 'inbound' }; }
	if (ph < IN_S + WAIT_S) return { pos: park, dir: norm(sub(park, [0, 0, 0])), speed: 0, state: 'waiting' };
	const u = (ph - IN_S - WAIT_S) / OUT_S, e = u * u, p = lerpV(park, far(outL), e); return { pos: p, dir: norm(sub(far(outL), park)), speed: ((FAR - NEAR) / OUT_S) * 2 * u, state: 'outbound' };
}
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const norm = (a: V3): V3 => { const m = Math.hypot(...a) || 1; return [a[0] / m, a[1] / m, a[2] / m]; };
