// src/lib/fly/physics/collision.ts
// Impulse-based collisions between convex proxies (spheres, boxes by closest point): restitution, Coulomb friction, mass-weighted, momentum-conserving.
import { cross, dot, type V3 } from './rigidbody';
export interface Solid { pos: V3; vel: V3; mass: number; /** Infinity for fixed structures */ invMass?: number; radius: number }
export interface Contact { normal: V3; depth: number; point: V3 }
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export function sphereSphere(a: Solid, b: Solid): Contact | null {
	const d = sub(b.pos, a.pos), dist = Math.hypot(...d), r = a.radius + b.radius; if (dist >= r || dist === 0) return null;
	const n: V3 = [d[0] / dist, d[1] / dist, d[2] / dist]; return { normal: n, depth: r - dist, point: [a.pos[0] + n[0] * a.radius, a.pos[1] + n[1] * a.radius, a.pos[2] + n[2] * a.radius] };
}
/** Sphere (a) against an axis-aligned box centred at `c` with half extents `h` (box is b). Normal points from a toward the box. */
export function sphereBox(a: Solid, c: V3, h: V3): Contact | null {
	const p: V3 = [Math.max(c[0] - h[0], Math.min(c[0] + h[0], a.pos[0])), Math.max(c[1] - h[1], Math.min(c[1] + h[1], a.pos[1])), Math.max(c[2] - h[2], Math.min(c[2] + h[2], a.pos[2]))];
	const d = sub(p, a.pos), dist = Math.hypot(...d); if (dist >= a.radius) return null; if (dist === 0) return { normal: [0, 1, 0], depth: a.radius, point: p };
	return { normal: [d[0] / dist, d[1] / dist, d[2] / dist], depth: a.radius - dist, point: p };
}
const inv = (s: Solid) => s.invMass ?? (Number.isFinite(s.mass) && s.mass > 0 ? 1 / s.mass : 0);
/** Resolve a contact: normal impulse with restitution e, tangential friction mu, positional correction. Returns the impact speed (m/s) along the normal. */
export function resolve(a: Solid, b: Solid, c: Contact, e = 0.3, mu = 0.4): number {
	const ia = inv(a), ib = inv(b), w = ia + ib; if (w === 0) return 0;
	const rv = sub(b.vel, a.vel), vn = dot(rv, c.normal); if (vn > 0) return 0; // separating
	const j = (-(1 + e) * vn) / w; const jn: V3 = [c.normal[0] * j, c.normal[1] * j, c.normal[2] * j];
	a.vel = [a.vel[0] - jn[0] * ia, a.vel[1] - jn[1] * ia, a.vel[2] - jn[2] * ia]; b.vel = [b.vel[0] + jn[0] * ib, b.vel[1] + jn[1] * ib, b.vel[2] + jn[2] * ib];
	const rv2 = sub(b.vel, a.vel), t0: V3 = [rv2[0] - dot(rv2, c.normal) * c.normal[0], rv2[1] - dot(rv2, c.normal) * c.normal[1], rv2[2] - dot(rv2, c.normal) * c.normal[2]], tl = Math.hypot(...t0);
	if (tl > 1e-9) { const t: V3 = [t0[0] / tl, t0[1] / tl, t0[2] / tl]; const jt = Math.max(-mu * j, Math.min(mu * j, -dot(rv2, t) / w)); a.vel = [a.vel[0] - t[0] * jt * ia, a.vel[1] - t[1] * jt * ia, a.vel[2] - t[2] * jt * ia]; b.vel = [b.vel[0] + t[0] * jt * ib, b.vel[1] + t[1] * jt * ib, b.vel[2] + t[2] * jt * ib]; }
	const corr = (c.depth * 1.0) / w; a.pos = [a.pos[0] - c.normal[0] * corr * ia, a.pos[1] - c.normal[1] * corr * ia, a.pos[2] - c.normal[2] * corr * ia]; b.pos = [b.pos[0] + c.normal[0] * corr * ib, b.pos[1] + c.normal[1] * corr * ib, b.pos[2] + c.normal[2] * corr * ib];
	return -vn;
}
/** Damage fraction from an impact: kinetic energy per kg above a safe threshold (1 m/s). */
export const impactDamage = (speed: number, hullPoints = 1000, mass = 5000) => Math.max(0, 0.5 * mass * (speed * speed - 1)) / (hullPoints * 1000);
export const angularImpulse = (r: V3, J: V3) => cross(r, J);
