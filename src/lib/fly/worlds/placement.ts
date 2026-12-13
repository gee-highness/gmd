// src/lib/fly/worlds/placement.ts
// Places the satellite catalogue in 3D: every entry for a body becomes one or more circular orbiters (constellations show up to MAX_MEMBERS representative
// members spread over phase and node). Pure: position and velocity at a Julian date, relative to the body, same axes as the ship state.
import { SATELLITES, type Sat } from './satellites';
import { type V3, muOf, radiusOf } from './frames';
export const MAX_MEMBERS = 24;
export interface Placed { key: string; sat: Sat; member: number; r: number; incRad: number; raan: number; phase0: number; n: number }
const hash = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h / 4294967296; };
/** Orbiters around `ref` (not the Sun, and not the Aegis Ring which has its own co-orbit model). */
export function placedFor(ref: string): Placed[] {
	if (ref === 'Sun') return []; const out: Placed[] = []; let mu = 0, R = 0; try { mu = muOf(ref as never); R = radiusOf(ref as never); } catch { return []; }
	for (const sat of SATELLITES) {
		if (sat.body !== ref || sat.id === 'ring') continue; const members = Math.min(sat.count ?? 1, MAX_MEMBERS), r = R + sat.alt * 1000;
		for (let m = 0; m < members; m++) { const k = `${sat.id}#${m}`, spread = members > 1; out.push({ key: k, sat, member: m, r: r * (spread ? 1 + 0.004 * (hash(k + 'r') - 0.5) : 1), incRad: (sat.incDeg * Math.PI) / 180, raan: spread ? hash(k + 'n') * Math.PI * 2 : hash(sat.id) * Math.PI * 2, phase0: hash(k + 'p') * Math.PI * 2, n: Math.sqrt(mu / r ** 3) }); }
	}
	return out;
}
export function stateOf(p: Placed, jd: number, mu: number): { pos: V3; vel: V3 } {
	const u = p.phase0 + p.n * (jd - 2451545) * 86400, cu = Math.cos(u), su = Math.sin(u), ci = Math.cos(p.incRad), si = Math.sin(p.incRad), co = Math.cos(p.raan), so = Math.sin(p.raan), v = Math.sqrt(mu / p.r);
	// in-plane (cu, su) rotated by inclination about x then node about z
	const px = cu, py = su * ci, pz = su * si, vx = -su, vy = cu * ci, vz = cu * si;
	return { pos: [p.r * (px * co - py * so), p.r * (px * so + py * co), p.r * pz], vel: [v * (vx * co - vy * so), v * (vx * so + vy * co), v * vz] };
}
