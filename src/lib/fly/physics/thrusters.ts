// src/lib/fly/physics/thrusters.ts
// Per-thruster force model: every thruster has a position, direction, max thrust, gimbal limit and spool time; forces and torques EMERGE from the layout,
// and the allocator turns a desired force + torque into per-thruster throttles (least squares by projected iteration). Includes RCS clusters.
import { cross, type V3 } from './rigidbody';
export interface Thruster { id: string; pos: V3; /** unit direction the exhaust is pushed OUT (thrust acts opposite) */ dir: V3; max: number; /** 0..1 current */ level: number; spool: number; group: 'main' | 'rcs' | 'retro' | 'vtol' }
export const thrust = (t: Thruster): V3 => [-t.dir[0] * t.max * t.level, -t.dir[1] * t.max * t.level, -t.dir[2] * t.max * t.level];
export function netForceTorque(ts: Thruster[], com: V3): { f: V3; tau: V3 } {
	const f: V3 = [0, 0, 0], tau: V3 = [0, 0, 0];
	for (const t of ts) { const F = thrust(t), r: V3 = [t.pos[0] - com[0], t.pos[1] - com[1], t.pos[2] - com[2]], c = cross(r, F); f[0] += F[0]; f[1] += F[1]; f[2] += F[2]; tau[0] += c[0]; tau[1] += c[1]; tau[2] += c[2]; }
	return { f, tau };
}
/** A standard layout for a ship of length L: main engines aft, 16 RCS thrusters at the corners (4 per axis pair), optional VTOL pods. */
export function standardLayout(L: number, mainN: number, rcsN: number, mains = 2): Thruster[] {
	const w = L * 0.15, ts: Thruster[] = [];
	for (let i = 0; i < mains; i++) ts.push({ id: `main${i}`, pos: [(i - (mains - 1) / 2) * w * 1.2, 0, -L / 2], dir: [0, 0, -1], max: mainN / mains, level: 0, spool: 0.6, group: 'main' });
	const corners: [number, number, number][] = [[1, 1, 1], [-1, 1, 1], [1, -1, 1], [-1, -1, 1], [1, 1, -1], [-1, 1, -1], [1, -1, -1], [-1, -1, -1]];
	corners.forEach(([sx, sy, sz], k) => { const p: V3 = [sx * w, sy * w * 0.6, sz * L * 0.4]; ts.push({ id: `rcsX${k}`, pos: p, dir: [sx, 0, 0], max: rcsN, level: 0, spool: 0.05, group: 'rcs' }, { id: `rcsY${k}`, pos: p, dir: [0, sy, 0], max: rcsN, level: 0, spool: 0.05, group: 'rcs' }, { id: `rcsZ${k}`, pos: p, dir: [0, 0, sz], max: rcsN, level: 0, spool: 0.05, group: 'rcs' }); });
	return ts;
}
/** Allocate throttles so that (force, torque) about `com` is matched as well as possible, within 0..1 (projected gradient descent). */
export function allocate(ts: Thruster[], com: V3, wantF: V3, wantTau: V3, iters = 60): number[] {
	const cols = ts.map((t) => { const F = [-t.dir[0] * t.max, -t.dir[1] * t.max, -t.dir[2] * t.max] as V3, r: V3 = [t.pos[0] - com[0], t.pos[1] - com[1], t.pos[2] - com[2]], c = cross(r, F); return [F[0], F[1], F[2], c[0], c[1], c[2]]; });
	const want = [...wantF, ...wantTau]; const x = ts.map(() => 0); const scale = cols.map((c) => c.reduce((a, v) => a + v * v, 1e-9));
	for (let it = 0; it < iters; it++) for (let j = 0; j < ts.length; j++) { let g = 0; for (let k = 0; k < 6; k++) { let r = -want[k]; for (let i = 0; i < ts.length; i++) r += cols[i][k] * x[i]; g += cols[j][k] * r; } x[j] = Math.max(0, Math.min(1, x[j] - g / scale[j])); }
	return x;
}
/** First-order spool toward the commanded level. */
export const spoolTo = (t: Thruster, cmd: number, dt: number) => { t.level += (cmd - t.level) * Math.min(1, dt / Math.max(1e-3, t.spool)); };
