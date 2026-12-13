// src/lib/fly/physics/rigidbody.ts
// 6-DOF rigid-body dynamics for ships (docs/fly/TODO P4): quaternion attitude, body-frame angular velocity, full inertia tensor from the mass layout
// (hull box + fuel tanks + cargo), centre-of-mass shift as propellant burns, Euler's equations with gyroscopic coupling, RK4. Pure and deterministic.
export type V3 = [number, number, number];
export type Q = [number, number, number, number]; // x y z w
export type M3 = [number, number, number, number, number, number, number, number, number]; // row-major
export const qMul = (a: Q, b: Q): Q => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
export const qNorm = (q: Q): Q => { const n = Math.hypot(q[0], q[1], q[2], q[3]) || 1; return [q[0] / n, q[1] / n, q[2] / n, q[3] / n]; };
export const qRot = (q: Q, v: V3): V3 => { const [x, y, z, w] = q, t: V3 = [2 * (y * v[2] - z * v[1]), 2 * (z * v[0] - x * v[2]), 2 * (x * v[1] - y * v[0])]; return [v[0] + w * t[0] + (y * t[2] - z * t[1]), v[1] + w * t[1] + (z * t[0] - x * t[2]), v[2] + w * t[2] + (x * t[1] - y * t[0])]; };
export const qConj = (q: Q): Q => [-q[0], -q[1], -q[2], q[3]];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const mulMV = (m: M3, v: V3): V3 => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
export function inv3(m: M3): M3 {
	const [a, b, c, d, e, f, g, h, i] = m; const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g, det = a * A + b * B + c * C || 1e-30;
	return [A / det, -(b * i - c * h) / det, (b * f - c * e) / det, B / det, (a * i - c * g) / det, -(a * f - c * d) / det, C / det, -(a * h - b * g) / det, (a * e - b * d) / det];
}
/** A point mass in the ship frame (hull, tank, cargo, crew...). x right, y up, z nose. */
export interface MassPoint { m: number; p: V3; /** own principal moments about its centre (box/cylinder), kg m^2 */ i?: V3 }
/** Total mass, centre of mass and inertia tensor about the CoM by the parallel-axis theorem. */
export function massProps(parts: MassPoint[]): { mass: number; com: V3; inertia: M3 } {
	let mass = 0; const c: V3 = [0, 0, 0]; for (const q of parts) { mass += q.m; c[0] += q.m * q.p[0]; c[1] += q.m * q.p[1]; c[2] += q.m * q.p[2]; }
	const com: V3 = [c[0] / mass, c[1] / mass, c[2] / mass]; const I: M3 = [0, 0, 0, 0, 0, 0, 0, 0, 0];
	for (const q of parts) {
		const r: V3 = [q.p[0] - com[0], q.p[1] - com[1], q.p[2] - com[2]], r2 = dot(r, r);
		I[0] += q.m * (r2 - r[0] * r[0]) + (q.i?.[0] ?? 0); I[4] += q.m * (r2 - r[1] * r[1]) + (q.i?.[1] ?? 0); I[8] += q.m * (r2 - r[2] * r[2]) + (q.i?.[2] ?? 0);
		I[1] -= q.m * r[0] * r[1]; I[2] -= q.m * r[0] * r[2]; I[5] -= q.m * r[1] * r[2];
	}
	I[3] = I[1]; I[6] = I[2]; I[7] = I[5]; return { mass, com, inertia: I };
}
/** Solid box moments about its centre. */
export const boxInertia = (m: number, x: number, y: number, z: number): V3 => [(m / 12) * (y * y + z * z), (m / 12) * (x * x + z * z), (m / 12) * (x * x + y * y)];
/** Mass layout of a ship from its length (m), dry mass, propellant remaining and cargo: hull box + a fuel tank aft of centre + a cargo bay forward. */
export function shipMasses(length: number, dry: number, fuel: number, cargo = 0): MassPoint[] {
	const w = length * 0.3, parts: MassPoint[] = [{ m: dry, p: [0, 0, 0], i: boxInertia(dry, w, w * 0.6, length) }];
	if (fuel > 0) parts.push({ m: fuel, p: [0, 0, -length * 0.15 * (0.4 + 0.6 * Math.min(1, fuel / (dry + fuel)))], i: boxInertia(fuel, w * 0.6, w * 0.5, length * 0.3) });
	if (cargo > 0) parts.push({ m: cargo, p: [0, 0, length * 0.2], i: boxInertia(cargo, w * 0.7, w * 0.5, length * 0.3) });
	return parts;
}
export interface Body { q: Q; /** body-frame angular velocity rad/s */ w: V3 }
/** dω/dt = I⁻¹ (τ − ω × Iω) in the body frame. */
const wdot = (w: V3, tau: V3, I: M3, Iinv: M3): V3 => { const g = cross(w, mulMV(I, w)); return mulMV(Iinv, [tau[0] - g[0], tau[1] - g[1], tau[2] - g[2]]); };
const qdot = (q: Q, w: V3): Q => { const o = qMul(q, [w[0], w[1], w[2], 0]); return [0.5 * o[0], 0.5 * o[1], 0.5 * o[2], 0.5 * o[3]]; };
/** One RK4 step of attitude + angular velocity under a body-frame torque. */
export function stepBody(b: Body, tau: V3, I: M3, dt: number): Body {
	const Iinv = inv3(I); const add = (q: Q, d: Q, k: number): Q => [q[0] + d[0] * k, q[1] + d[1] * k, q[2] + d[2] * k, q[3] + d[3] * k]; const addv = (a: V3, d: V3, k: number): V3 => [a[0] + d[0] * k, a[1] + d[1] * k, a[2] + d[2] * k];
	const k1q = qdot(b.q, b.w), k1w = wdot(b.w, tau, I, Iinv);
	const q2 = add(b.q, k1q, dt / 2), w2 = addv(b.w, k1w, dt / 2), k2q = qdot(q2, w2), k2w = wdot(w2, tau, I, Iinv);
	const q3 = add(b.q, k2q, dt / 2), w3 = addv(b.w, k2w, dt / 2), k3q = qdot(q3, w3), k3w = wdot(w3, tau, I, Iinv);
	const q4 = add(b.q, k3q, dt), w4 = addv(b.w, k3w, dt), k4q = qdot(q4, w4), k4w = wdot(w4, tau, I, Iinv);
	const q: Q = qNorm([b.q[0] + (dt / 6) * (k1q[0] + 2 * k2q[0] + 2 * k3q[0] + k4q[0]), b.q[1] + (dt / 6) * (k1q[1] + 2 * k2q[1] + 2 * k3q[1] + k4q[1]), b.q[2] + (dt / 6) * (k1q[2] + 2 * k2q[2] + 2 * k3q[2] + k4q[2]), b.q[3] + (dt / 6) * (k1q[3] + 2 * k2q[3] + 2 * k3q[3] + k4q[3])]);
	const w: V3 = [b.w[0] + (dt / 6) * (k1w[0] + 2 * k2w[0] + 2 * k3w[0] + k4w[0]), b.w[1] + (dt / 6) * (k1w[1] + 2 * k2w[1] + 2 * k3w[1] + k4w[1]), b.w[2] + (dt / 6) * (k1w[2] + 2 * k2w[2] + 2 * k3w[2] + k4w[2])];
	return { q, w };
}
export const angularMomentum = (b: Body, I: M3): V3 => qRot(b.q, mulMV(I, b.w)); // inertial frame
export const rotEnergy = (b: Body, I: M3) => 0.5 * dot(b.w, mulMV(I, b.w));
/** Rotation vector (body frame) that takes attitude `q` to `target`: the shortest-arc error for a PD controller. */
export function attitudeError(q: Q, target: Q): V3 { let e = qMul(qConj(q), target); if (e[3] < 0) e = [-e[0], -e[1], -e[2], -e[3]]; const s = Math.hypot(e[0], e[1], e[2]); if (s < 1e-9) return [0, 0, 0]; const ang = 2 * Math.atan2(s, e[3]); return [(e[0] / s) * ang, (e[1] / s) * ang, (e[2] / s) * ang]; }
