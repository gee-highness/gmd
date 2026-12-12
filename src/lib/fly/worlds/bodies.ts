// src/lib/fly/worlds/bodies.ts
// Every body the game can reach, from the /stars solar-system engine: radii and semi-major axes come from lib/astro/planets.ts (PLANETS),
// positions/phase from astronomy-engine, Mars seasons/dust from lib/astro/mars.ts. The extra physical constants here (mass, rotation,
// tilt, atmosphere) are standard published values typed from memory and are UNVERIFIED (⚠ docs/fly/verification.md): they feed gameplay
// (gravity, drag, day length), not science claims.
import { PLANETS, type PlanetId } from '../../astro/planets';

/** Helio-centric bodies: the eight planets plus the dwarf planet Pluto (ephemeris from astronomy-engine, not in the /stars PLANETS table). */
export type HelioId = PlanetId | 'Pluto';
export type BodyId = HelioId | 'Charon' | 'Moon' | 'Io' | 'Europa' | 'Ganymede' | 'Callisto' | 'Titan' | 'Triton';
export type BodyKind = 'rocky' | 'icy' | 'gas-giant' | 'ice-giant';
export interface WorldBody {
	id: BodyId; name: string; kind: BodyKind; parent: HelioId | null; radiusKm: number; massKg: number;
	/** sidereal rotation period, hours (negative = retrograde) */ rotationH: number; /** axial tilt, degrees */ tiltDeg: number;
	/** surface (or 1-bar level) pressure, Pa; 0 = airless */ pressurePa: number; scaleHeightKm: number; /** surface air temperature, K */ tempK: number; airMolarMass: number;
	/** can a ship stand on it? (gas and ice giants have only an atmosphere to fly in) */ landable: boolean; colour: string; sky: [number, number, number];
}
const G = 6.6743e-11;
const radiusOf = (id: PlanetId) => PLANETS.find((p) => p.id === id)!.radiusKm;
const colourOf = (id: PlanetId) => PLANETS.find((p) => p.id === id)!.color;

export const BODIES: WorldBody[] = [
	{ id: 'Mercury', name: 'Mercury', kind: 'rocky', parent: null, radiusKm: radiusOf('Mercury'), massKg: 3.3011e23, rotationH: 1407.6, tiltDeg: 0.034, pressurePa: 0, scaleHeightKm: 0, tempK: 440, airMolarMass: 0, landable: true, colour: colourOf('Mercury'), sky: [0, 0, 0] },
	{ id: 'Venus', name: 'Venus', kind: 'rocky', parent: null, radiusKm: radiusOf('Venus'), massKg: 4.8675e24, rotationH: -5832.5, tiltDeg: 177.36, pressurePa: 9.2e6, scaleHeightKm: 15.9, tempK: 737, airMolarMass: 0.0435, landable: true, colour: colourOf('Venus'), sky: [0.75, 0.55, 0.25] },
	{ id: 'Earth', name: 'Earth', kind: 'rocky', parent: null, radiusKm: radiusOf('Earth'), massKg: 5.972e24, rotationH: 23.9345, tiltDeg: 23.44, pressurePa: 101_325, scaleHeightKm: 8.5, tempK: 288, airMolarMass: 0.02897, landable: true, colour: colourOf('Earth'), sky: [0.3, 0.55, 0.95] },
	{ id: 'Moon', name: 'The Moon', kind: 'rocky', parent: 'Earth', radiusKm: 1737.4, massKg: 7.342e22, rotationH: 655.72, tiltDeg: 6.68, pressurePa: 0, scaleHeightKm: 0, tempK: 250, airMolarMass: 0, landable: true, colour: '#b9b6ae', sky: [0, 0, 0] },
	{ id: 'Mars', name: 'Mars', kind: 'rocky', parent: null, radiusKm: radiusOf('Mars'), massKg: 6.4171e23, rotationH: 24.6229, tiltDeg: 25.19, pressurePa: 610, scaleHeightKm: 11.1, tempK: 210, airMolarMass: 0.04334, landable: true, colour: colourOf('Mars'), sky: [0.78, 0.55, 0.4] },
	{ id: 'Jupiter', name: 'Jupiter', kind: 'gas-giant', parent: null, radiusKm: radiusOf('Jupiter'), massKg: 1.8982e27, rotationH: 9.925, tiltDeg: 3.13, pressurePa: 1e5, scaleHeightKm: 27, tempK: 165, airMolarMass: 0.00229, landable: false, colour: colourOf('Jupiter'), sky: [0.7, 0.55, 0.4] },
	{ id: 'Saturn', name: 'Saturn', kind: 'gas-giant', parent: null, radiusKm: radiusOf('Saturn'), massKg: 5.6834e26, rotationH: 10.656, tiltDeg: 26.73, pressurePa: 1e5, scaleHeightKm: 59.5, tempK: 134, airMolarMass: 0.00207, landable: false, colour: colourOf('Saturn'), sky: [0.75, 0.65, 0.45] },
	{ id: 'Uranus', name: 'Uranus', kind: 'ice-giant', parent: null, radiusKm: radiusOf('Uranus'), massKg: 8.681e25, rotationH: -17.24, tiltDeg: 97.77, pressurePa: 1e5, scaleHeightKm: 27.7, tempK: 76, airMolarMass: 0.00264, landable: false, colour: colourOf('Uranus'), sky: [0.5, 0.8, 0.85] },
	{ id: 'Neptune', name: 'Neptune', kind: 'ice-giant', parent: null, radiusKm: radiusOf('Neptune'), massKg: 1.02413e26, rotationH: 16.11, tiltDeg: 28.32, pressurePa: 1e5, scaleHeightKm: 19.7, tempK: 72, airMolarMass: 0.00269, landable: false, colour: colourOf('Neptune'), sky: [0.25, 0.4, 0.9] },
	{ id: 'Io', name: 'Io', kind: 'rocky', parent: 'Jupiter', radiusKm: 1821.6, massKg: 8.9319e22, rotationH: 42.46, tiltDeg: 0, pressurePa: 1e-4, scaleHeightKm: 10, tempK: 130, airMolarMass: 0.064, landable: true, colour: '#e5d34a', sky: [0, 0, 0] },
	{ id: 'Europa', name: 'Europa', kind: 'icy', parent: 'Jupiter', radiusKm: 1560.8, massKg: 4.8e22, rotationH: 85.23, tiltDeg: 0.1, pressurePa: 1e-7, scaleHeightKm: 20, tempK: 102, airMolarMass: 0.032, landable: true, colour: '#d8cdb8', sky: [0, 0, 0] },
	{ id: 'Ganymede', name: 'Ganymede', kind: 'icy', parent: 'Jupiter', radiusKm: 2634.1, massKg: 1.4819e23, rotationH: 171.7, tiltDeg: 0.2, pressurePa: 1e-6, scaleHeightKm: 20, tempK: 110, airMolarMass: 0.032, landable: true, colour: '#a89f94', sky: [0, 0, 0] },
	{ id: 'Callisto', name: 'Callisto', kind: 'icy', parent: 'Jupiter', radiusKm: 2410.3, massKg: 1.0759e23, rotationH: 400.5, tiltDeg: 0.3, pressurePa: 7.5e-7, scaleHeightKm: 20, tempK: 134, airMolarMass: 0.044, landable: true, colour: '#6f6458', sky: [0, 0, 0] },
	{ id: 'Titan', name: 'Titan', kind: 'icy', parent: 'Saturn', radiusKm: 2574.7, massKg: 1.3452e23, rotationH: 382.7, tiltDeg: 26.7, pressurePa: 146_700, scaleHeightKm: 21, tempK: 94, airMolarMass: 0.028, landable: true, colour: '#d9a441', sky: [0.85, 0.6, 0.25] },
	{ id: 'Pluto', name: 'Pluto', kind: 'icy', parent: null, radiusKm: 1188.3, massKg: 1.303e22, rotationH: 153.2928, tiltDeg: 122.53, pressurePa: 1.1, scaleHeightKm: 50, tempK: 40, airMolarMass: 0.028, landable: true, colour: '#cdb8a2', sky: [0.12, 0.15, 0.3] },
	{ id: 'Charon', name: 'Charon', kind: 'icy', parent: 'Pluto', radiusKm: 606, massKg: 1.586e21, rotationH: 153.2928, tiltDeg: 0, pressurePa: 0, scaleHeightKm: 0, tempK: 53, airMolarMass: 0, landable: true, colour: '#9a9490', sky: [0, 0, 0] },
	{ id: 'Triton', name: 'Triton', kind: 'icy', parent: 'Neptune', radiusKm: 1353.4, massKg: 2.14e22, rotationH: -141.04, tiltDeg: 0, pressurePa: 1.4, scaleHeightKm: 8, tempK: 38, airMolarMass: 0.028, landable: true, colour: '#cfd0c8', sky: [0, 0, 0] },
];
export const bodyById = (id: BodyId) => BODIES.find((b) => b.id === id)!;

/** Surface gravity m/s² and at height h metres. */
export const surfaceGravity = (b: WorldBody) => (G * b.massKg) / (b.radiusKm * 1000) ** 2;
export const gravityAt = (b: WorldBody, hM: number) => (G * b.massKg) / (b.radiusKm * 1000 + hM) ** 2;
/** Circular orbital speed m/s at altitude h and escape speed at the surface. */
export const orbitSpeed = (b: WorldBody, hM: number) => Math.sqrt((G * b.massKg) / (b.radiusKm * 1000 + hM));
export const escapeSpeed = (b: WorldBody) => Math.sqrt((2 * G * b.massKg) / (b.radiusKm * 1000));
/** Air density kg/m³ at height h above the surface (exponential atmosphere, ideal gas: ρ = pM/(RT)); 0 for airless bodies. */
export function airDensity(b: WorldBody, hM: number): number {
	if (b.pressurePa <= 1 || b.scaleHeightKm <= 0) return b.pressurePa > 0 && hM < 1000 ? (b.pressurePa * b.airMolarMass) / (8.314 * b.tempK) * Math.exp(-hM / (b.scaleHeightKm * 1000)) : 0;
	return ((b.pressurePa * b.airMolarMass) / (8.314 * b.tempK)) * Math.exp(-hM / (b.scaleHeightKm * 1000));
}
/** Δv (m/s) from the surface to a 100 km circular orbit: orbital speed + gravity/drag losses (≈1.5 km/s on Earth, scaled by gravity and air). Gas giants: from the 1-bar level, no surface. */
export function ascentDv(b: WorldBody): number {
	const loss = 150 * Math.sqrt(surfaceGravity(b)) * (b.pressurePa > 1000 ? 1 + Math.min(2, Math.log10(b.pressurePa / 1000) * 0.4) : 1);
	return orbitSpeed(b, 100_000) + loss;
}
/** Length of a solar day in Earth hours at orbital period `yearDays` of the body (or its parent planet for moons). Retrograde bodies have longer days. */
export function solarDayH(b: WorldBody, yearDays: number): number {
	const yearH = yearDays * 24; const w = 1 / b.rotationH - 1 / yearH; return Math.abs(1 / w);
}
export const YEAR_DAYS: Record<HelioId, number> = { Pluto: 90_560, Mercury: 87.97, Venus: 224.7, Earth: 365.256, Mars: 686.98, Jupiter: 4332.6, Saturn: 10759, Uranus: 30688, Neptune: 60182 };
export const yearDaysOf = (b: WorldBody) => YEAR_DAYS[(b.parent ?? b.id) as HelioId];
