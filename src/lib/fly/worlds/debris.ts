// src/lib/fly/worlds/debris.ts
// Earth-orbit debris modelled on the real population (2020s): roughly 35,000 tracked objects over 10 cm, most of them in low orbit with peaks near 550, 800-850 and
// 975 km, inclination clusters at 98° (Sun-synchronous), 82°, 74°, 65°, 53°, 51.6°, a geostationary ring and a thin medium-orbit shell; about 10% spent rocket
// bodies, 25% defunct satellites and the rest fragments (collision and explosion debris, e.g. the 2007 Fengyun-1C and 2009 Cosmos-Iridium clouds).
// Real space is so empty that a ship almost never meets one, so this is a representative sample (DEBRIS_GAME times denser than reality) and every
// object is a real circular orbit that moves with time. Simplification: cloud members share their cloud's mean motion, so a cloud stays a cloud (in reality
// the radial spread shears old clouds into belts over years). Deterministic: the same objects every session.
import { type V3, muOf, radiusOf } from './frames';
export const DEBRIS_COUNT = 12000;
/** Fragmentation clouds (real events plus a 2185 one): a fresh breakup keeps its pieces in one narrow orbit family for years, so a ship that flies through finds hundreds. */
export const CLOUDS = [{ name: 'Fengyun-1C breakup (2007)', altKm: 865, incDeg: 98.8, members: 700 }, { name: 'Cosmos-Iridium collision (2009)', altKm: 790, incDeg: 86.4, members: 600 }, { name: 'Anti-satellite test (2021)', altKm: 480, incDeg: 82.6, members: 500 }, { name: 'Upper-stage explosion', altKm: 800, incDeg: 98.6, members: 500 }, { name: 'Cascade-2161 collision (future)', altKm: 650, incDeg: 53, members: 900 }];
export const cloudOf = (d: { id: number }) => { let a = 0; for (const c of CLOUDS) { a += c.members; if (d.id < a) return c; } return null; };
export type DebrisKind = 'rocket-body' | 'defunct-satellite' | 'fragment' | 'paint-fleck';
export interface Debris { id: number; kind: DebrisKind; r: number; incRad: number; raan: number; phase0: number; n: number; sizeM: number; massKg: number }
const LAYERS: [number, number, number][] = [[400, 500, 0.08], [500, 600, 0.14], [600, 700, 0.08], [700, 800, 0.12], [800, 900, 0.2], [900, 1000, 0.14], [1000, 1500, 0.12], [1500, 2000, 0.03], [19000, 23000, 0.03], [35700, 35900, 0.06]];
const INCS: [number, number][] = [[98.5, 0.28], [82, 0.12], [74, 0.08], [65, 0.08], [53, 0.16], [51.6, 0.1], [97, 0.06], [30, 0.06], [10, 0.06]];
const rng = (seed: number) => () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = (tbl: number[][], u: number): number[] => { let a = 0; for (const e of tbl) { a += e[e.length - 1] as number; if (u <= a) return e; } return tbl[tbl.length - 1]; };
let cache: Debris[] | null = null;
/** The whole sample (generated once). */
export function debrisField(): Debris[] {
	if (cache) return cache; const R = radiusOf('Earth'), mu = muOf('Earth'), r = rng(20185), out: Debris[] = [];
	const cloudTotal = CLOUDS.reduce((a, c) => a + c.members, 0), cr = rng(4242), ccore = CLOUDS.map(() => ({ raan: cr() * Math.PI * 2, phase: cr() * Math.PI * 2 }));
	for (let i = 0; i < DEBRIS_COUNT; i++) {
		if (i < cloudTotal) { let a = 0, ci = 0; for (; ci < CLOUDS.length; ci++) { a += CLOUDS[ci].members; if (i < a) break; } const c = CLOUDS[ci], core = ccore[ci], rr = R + (c.altKm + (r() - 0.5) * 30) * 1000, u = r(), kind: DebrisKind = u < 0.03 ? 'defunct-satellite' : u < 0.9 ? 'fragment' : 'paint-fleck'; out.push({ id: i, kind, r: rr, incRad: ((c.incDeg + (r() - 0.5) * 1) * Math.PI) / 180, raan: core.raan + (r() - 0.5) * 0.004, phase0: core.phase + (r() - 0.5) * 0.12, n: Math.sqrt(mu / (R + c.altKm * 1000) ** 3), sizeM: kind === 'defunct-satellite' ? 2 : kind === 'fragment' ? 0.1 + r() * 0.5 : 0.01, massKg: kind === 'defunct-satellite' ? 400 : kind === 'fragment' ? 0.05 + r() * 4 : 0.0005 }); continue; }
		const L = pick(LAYERS, r()), alt = (L[0] + r() * (L[1] - L[0])) * 1000, geo = L[0] > 35000, inc = geo ? r() * 15 : pick(INCS, r())[0] + (r() - 0.5) * 3, u = r();
		const kind: DebrisKind = u < 0.1 ? 'rocket-body' : u < 0.35 ? 'defunct-satellite' : u < 0.93 ? 'fragment' : 'paint-fleck', sizeM = kind === 'rocket-body' ? 6 + r() * 6 : kind === 'defunct-satellite' ? 1.5 + r() * 4 : kind === 'fragment' ? 0.1 + r() * 0.9 : 0.01;
		const massKg = kind === 'rocket-body' ? 800 + r() * 2500 : kind === 'defunct-satellite' ? 150 + r() * 2500 : kind === 'fragment' ? 0.05 + r() * 8 : 0.0005, rr = R + alt;
		out.push({ id: i, kind, r: rr, incRad: (inc * Math.PI) / 180, raan: r() * Math.PI * 2, phase0: r() * Math.PI * 2, n: Math.sqrt(mu / rr ** 3), sizeM, massKg });
	}
	return (cache = out);
}
export function debrisState(d: Debris, jd: number, mu: number): { pos: V3; vel: V3 } {
	const u = d.phase0 + d.n * (jd - 2451545) * 86400, cu = Math.cos(u), su = Math.sin(u), ci = Math.cos(d.incRad), si = Math.sin(d.incRad), co = Math.cos(d.raan), so = Math.sin(d.raan), v = Math.sqrt(mu / d.r);
	const px = cu, py = su * ci, pz = su * si, vx = -su, vy = cu * ci, vz = cu * si;
	return { pos: [d.r * (px * co - py * so), d.r * (px * so + py * co), d.r * pz], vel: [v * (vx * co - vy * so), v * (vx * so + vy * co), v * vz] };
}
/** Objects whose orbit radius is within `band` metres of `r` (cheap pre-filter before computing states). */
export const debrisNearRadius = (r: number, band: number) => debrisField().filter((d) => Math.abs(d.r - r) < band);
export const kindName = (k: DebrisKind) => ({ 'rocket-body': 'Spent rocket body', 'defunct-satellite': 'Dead satellite', fragment: 'Debris fragment', 'paint-fleck': 'Paint fleck' })[k];
/** Kinetic energy (J) of an impact at relative speed `v` (m/s). */
export const impactEnergy = (massKg: number, v: number) => 0.5 * massKg * v * v;
/** Hull points lost: a 0.1 kg fragment at orbital closing speed (about 10 km/s) is ~250 points, a rocket body is lethal. */
export const impactDamage = (massKg: number, v: number) => Math.min(5000, impactEnergy(massKg, v) / 2e4);
