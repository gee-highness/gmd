// src/lib/fly/fx/explosion.ts
// Physically-based explosion model (pure, deterministic). Vacuum: a brief flash, a free-expanding hot gas shell that dilutes (no sustained fireball, no
// shockwave, no sound), ballistic debris that keeps going forever. Atmosphere: Sedov-Taylor fireball R = ξ (E t² / ρ)^(1/5), a blast front, buoyant smoke,
// debris slowed by drag, and a sound that arrives after distance/340 s. Energies in joules; hydrazine/hydrolox tank ≈ 1.5e7 J/kg TNT-equivalent fraction.
export type V3 = [number, number, number];
export interface Debris { pos: V3; vel: V3; mass: number; size: number; /** K, cools radiatively */ temp: number; spin: V3 }
export interface Explosion { id: number; t: number; pos: V3; vel: V3; energy: number; vacuum: boolean; rho: number; debris: Debris[]; seed: number; flash: number; shellV: number }
export const TNT = 4.184e6; // J/kg
const XI = 1.033; // Sedov constant for gamma 1.4 (air)
const rng = (seed: number) => { let s = seed >>> 0 || 1; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); };
/** Energy of a ship loss: structural kinetic energy plus a fraction of its remaining propellant burning at once. */
export const shipExplosionEnergy = (dryKg: number, fuelKg: number, speed = 0) => 0.5 * dryKg * speed * speed * 0.3 + fuelKg * 1.3e7 * 0.5 + dryKg * 2e5;
export function makeExplosion(id: number, pos: V3, vel: V3, energy: number, mass: number, rho: number, seed: number, n = 48): Explosion {
	const r = rng(seed); const debris: Debris[] = []; const eKin = energy * 0.35; // share of the energy that goes into fragment motion
	const raw: { m: number; v: V3 }[] = [];
	for (let i = 0; i < n; i++) { const m = Math.pow(r(), 2.2) + 0.02; const a = r() * Math.PI * 2, c = r() * 2 - 1, s = Math.sqrt(1 - c * c); raw.push({ m, v: [s * Math.cos(a), c, s * Math.sin(a)] }); }
	const mTot = raw.reduce((a, d) => a + d.m, 0); raw.forEach((d) => (d.m = (d.m / mTot) * mass));
	// give each fragment a speed ~ m^-1/3 (smaller pieces fly faster), then rescale so total KE = eKin, then remove net momentum so the centre of mass keeps the original velocity
	const base = raw.map((d) => Math.pow(d.m / mass, -1 / 3)); let ke = 0; raw.forEach((d, i) => (ke += 0.5 * d.m * (base[i] * 1) ** 2)); const k = Math.sqrt(eKin / ke);
	const vs: V3[] = raw.map((d, i) => [d.v[0] * base[i] * k, d.v[1] * base[i] * k, d.v[2] * base[i] * k]);
	const p: V3 = [0, 0, 0]; raw.forEach((d, i) => { p[0] += d.m * vs[i][0]; p[1] += d.m * vs[i][1]; p[2] += d.m * vs[i][2]; });
	raw.forEach((d, i) => { vs[i] = [vs[i][0] - p[0] / mass, vs[i][1] - p[1] / mass, vs[i][2] - p[2] / mass]; });
	raw.forEach((d, i) => debris.push({ pos: [pos[0], pos[1], pos[2]], vel: [vel[0] + vs[i][0], vel[1] + vs[i][1], vel[2] + vs[i][2]], mass: d.m, size: Math.cbrt(d.m / 2700) * 1.6, temp: 1800 + r() * 900, spin: [(r() - 0.5) * 8, (r() - 0.5) * 8, (r() - 0.5) * 8] }));
	return { id, t: 0, pos: [...pos], vel: [...vel], energy, vacuum: rho < 1e-6, rho, debris, seed, flash: 1, shellV: Math.sqrt((2 * energy * 0.4) / Math.max(1, mass)) };
}
/** Sedov-Taylor fireball radius in air (m); in vacuum the hot gas just coasts outward at shellV and is far too dilute to glow for long. */
export const fireballRadius = (e: Explosion) => (e.vacuum ? Math.min(e.shellV * e.t, 200) : XI * Math.pow((e.energy * e.t * e.t) / e.rho, 0.2));
/** 0..1 brightness: vacuum flash dies in ~0.25 s (gas density falls as t^-3); in air the fireball glows for seconds, longer for bigger yields. */
export const brightness = (e: Explosion) => (e.vacuum ? Math.exp(-e.t / 0.12) : Math.exp(-e.t / (0.8 + 0.25 * Math.log10(Math.max(10, e.energy)))));
/** Blast front radius (m): Sedov in air, none in vacuum. Peak overpressure (Pa) from scaled distance, Kinney-Graham-style fit. */
export const blastRadius = (e: Explosion) => (e.vacuum ? 0 : fireballRadius(e));
export function overpressure(energyJ: number, distM: number, rho = 1.225, p0 = 101325): number { if (rho < 1e-6) return 0; const W = energyJ / TNT, z = distM / Math.cbrt(W); return z < 0.5 ? 1e7 : Math.max(0, p0 * (808 * (1 + (z / 4.5) ** 2)) / (Math.sqrt(1 + (z / 0.048) ** 2) * Math.sqrt(1 + (z / 0.32) ** 2) * Math.sqrt(1 + (z / 1.35) ** 2))); }
export const soundDelay = (distM: number, vacuum: boolean) => (vacuum ? Infinity : distM / 340);
/** Advance the debris: ballistic in vacuum, drag-decelerated in air; radiative cooling (T^4). */
export function stepExplosion(e: Explosion, dt: number): Explosion {
	e.t += dt; e.flash = brightness(e);
	for (const d of e.debris) {
		if (!e.vacuum) { const sp = Math.hypot(d.vel[0] - e.vel[0], d.vel[1] - e.vel[1], d.vel[2] - e.vel[2]); const a = (0.5 * e.rho * sp * 1.0 * d.size * d.size) / d.mass; const f = Math.exp(-a * dt); for (let i = 0; i < 3; i++) d.vel[i] = e.vel[i] + (d.vel[i] - e.vel[i]) * f; }
		for (let i = 0; i < 3; i++) d.pos[i] += d.vel[i] * dt;
		const rad = 5.67e-8 * 0.8 * 6 * d.size * d.size * d.temp ** 4, c = 900 * d.mass; d.temp = Math.max(300, d.temp - (rad / c) * dt * 1);
	}
	return e;
}
export const finished = (e: Explosion) => e.t > (e.vacuum ? 6 : 14);
