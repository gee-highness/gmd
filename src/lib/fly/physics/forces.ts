// src/lib/fly/physics/forces.ts
// Environmental forces: J2 oblateness, atmospheric drag (exponential scale-height), solar radiation pressure, gravity-gradient torque, tidal acceleration.
import { cross, type M3, type V3, mulMV } from './rigidbody';
export const J2: Record<string, number> = { Earth: 1.08263e-3, Mars: 1.9555e-3, Moon: 2.027e-4, Venus: 4.458e-6, Jupiter: 1.4736e-2, Saturn: 1.6298e-2, Mercury: 6e-5, Pluto: 0 };
/** J2 acceleration at body-centred inertial position r (pole = +z): the dominant perturbation of any low orbit. */
export function j2Accel(r: V3, mu: number, R: number, j2: number): V3 {
	const x = r[0], y = r[1], z = r[2], d2 = x * x + y * y + z * z, d = Math.sqrt(d2), k = 1.5 * j2 * mu * R * R / (d2 * d2 * d), z2 = 5 * z * z / d2;
	return [k * x * (z2 - 1), k * y * (z2 - 1), k * z * (z2 - 3)];
}
/** Atmospheric drag deceleration: 0.5 ρ v² Cd A / m opposite the airspeed vector. */
export function dragAccel(vRel: V3, rho: number, cdA: number, mass: number): V3 { const s = Math.hypot(...vRel); if (s < 1e-6 || rho <= 0) return [0, 0, 0]; const k = -0.5 * rho * s * cdA / mass; return [vRel[0] * k, vRel[1] * k, vRel[2] * k]; }
export const density = (rho0: number, scaleHeight: number, alt: number) => (rho0 <= 0 || scaleHeight <= 0 ? 0 : rho0 * Math.exp(-Math.max(0, alt) / scaleHeight));
/** Solar radiation pressure acceleration at heliocentric distance `rAU`: P = 4.56e-6 N/m² at 1 AU × reflectivity factor, away from the Sun. */
export function srpAccel(sunDir: V3, rAU: number, area: number, mass: number, cr = 1.3): V3 { const p = 4.56e-6 * cr * area / (mass * rAU * rAU); return [sunDir[0] * p, sunDir[1] * p, sunDir[2] * p]; }
/** Gravity-gradient torque (body frame) for a body at body-frame unit direction `rHat` (toward the attractor) at distance r: 3 μ/r³ (r̂ × I r̂). */
export function gravityGradient(rHat: V3, r: number, mu: number, I: M3): V3 { const c = cross(rHat, mulMV(I, rHat)); const k = 3 * mu / (r * r * r); return [k * c[0], k * c[1], k * c[2]]; }
/** Tidal (differential) acceleration at offset d from the ship's centre due to a body of μ at distance r along unit u. */
export function tidalAccel(d: V3, u: V3, r: number, mu: number): V3 { const k = mu / (r * r * r), du = d[0] * u[0] + d[1] * u[1] + d[2] * u[2]; return [k * (3 * du * u[0] - d[0]), k * (3 * du * u[1] - d[1]), k * (3 * du * u[2] - d[2])]; }
/** Dynamic pressure q = ½ρv² and the stagnation heating rate (Sutton-Graves). */
export const dynamicPressure = (rho: number, v: number) => 0.5 * rho * v * v;
