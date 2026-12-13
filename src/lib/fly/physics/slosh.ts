// src/lib/fly/physics/slosh.ts
// Fuel slosh as an equivalent pendulum (the standard spacecraft model): a fraction of the propellant swings on a pendulum of length l, driven by lateral
// acceleration; the reaction force on the tank disturbs the ship. Damped by baffles.
export interface Slosh { theta: number; omega: number }
/** Mass fraction that slosh-es grows with a half-full tank and vanishes when nearly full or empty. */
export const sloshMass = (fuel: number, capacity: number) => { const f = Math.max(0, Math.min(1, fuel / Math.max(1, capacity))); return fuel * 0.6 * 4 * f * (1 - f); };
/** Advance: theta'' = -(a_axial/l) sin(theta) - (a_lat/l) cos(theta) - c theta'. Returns the lateral reaction force (N) on the ship. */
export function stepSlosh(s: Slosh, aAxial: number, aLat: number, mass: number, dt: number, l = 1.2, damp = 0.6): { s: Slosh; force: number } {
	const g = Math.max(0.05, Math.abs(aAxial)); // in zero-g the surface tension keeps it put; keep a small restoring term so the model stays stable
	const alpha = -(g / l) * Math.sin(s.theta) - (aLat / l) * Math.cos(s.theta) - damp * s.omega; const omega = s.omega + alpha * dt, theta = Math.max(-1.2, Math.min(1.2, s.theta + omega * dt));
	return { s: { theta, omega }, force: -mass * (l * alpha) * 0.5 };
}
