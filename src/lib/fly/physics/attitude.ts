// src/lib/fly/physics/attitude.ts
// Attitude control: a PD controller with torque saturation produces a body torque from an attitude target; flight assists (hold heading, auto-level,
// kill rotation, velocity limiter, coupled/decoupled translation) are expressed as commands into the physics, not as shortcuts around it.
import { attitudeError, mulMV, type Body, type M3, type Q, type V3 } from './rigidbody';
export interface Gains { kp: number; kd: number; maxTau: V3 }
/** Gains giving critical damping for the slowest axis; `maxTau` per axis from RCS authority. */
export function gainsFor(I: M3, maxTau: V3, settle = 2.5): Gains { const imin = Math.min(I[0], I[4], I[8]); const wn = 4 / settle; return { kp: imin * wn * wn, kd: 2 * imin * wn, maxTau }; }
export function attitudeTorque(b: Body, target: Q, I: M3, g: Gains, wTarget: V3 = [0, 0, 0]): V3 {
	const e = attitudeError(b.q, target); const sat = (v: number, m: number) => Math.max(-m, Math.min(m, v));
	// scale per axis by inertia so heavy axes get proportional authority
	const t: V3 = [g.kp * (I[0] / Math.min(I[0], I[4], I[8])) * e[0] - g.kd * (I[0] / Math.min(I[0], I[4], I[8])) * (b.w[0] - wTarget[0]), g.kp * (I[4] / Math.min(I[0], I[4], I[8])) * e[1] - g.kd * (I[4] / Math.min(I[0], I[4], I[8])) * (b.w[1] - wTarget[1]), g.kp * (I[8] / Math.min(I[0], I[4], I[8])) * e[2] - g.kd * (I[8] / Math.min(I[0], I[4], I[8])) * (b.w[2] - wTarget[2])];
	void mulMV; return [sat(t[0], g.maxTau[0]), sat(t[1], g.maxTau[1]), sat(t[2], g.maxTau[2])];
}
/** Rate command: torque to drive body rates toward `wCmd` (pilot stick), saturated. */
export function rateTorque(b: Body, wCmd: V3, I: M3, g: Gains): V3 { const sat = (v: number, m: number) => Math.max(-m, Math.min(m, v)); const k = g.kd * 2; return [sat(k * (wCmd[0] - b.w[0]) * (I[0] / Math.min(I[0], I[4], I[8])), g.maxTau[0]), sat(k * (wCmd[1] - b.w[1]) * (I[4] / Math.min(I[0], I[4], I[8])), g.maxTau[1]), sat(k * (wCmd[2] - b.w[2]) * (I[8] / Math.min(I[0], I[4], I[8])), g.maxTau[2])]; }
/** Velocity limiter (SCM): scale the commanded translation so speed never exceeds `limit` m/s along the commanded direction. Coupled mode also damps drift. */
export function limitVelocity(vBody: V3, cmdAccel: V3, limit: number, coupled: boolean, damp: number): V3 {
	const sp = Math.hypot(...vBody); let a: V3 = [...cmdAccel];
	if (coupled) a = [a[0] - damp * vBody[0], a[1] - damp * vBody[1], a[2] - damp * vBody[2]];
	if (sp > limit) { const k = limit / sp; const along = (a[0] * vBody[0] + a[1] * vBody[1] + a[2] * vBody[2]) / (sp * sp); if (along > 0) a = [a[0] - along * vBody[0], a[1] - along * vBody[1], a[2] - along * vBody[2]]; void k; }
	return a;
}
