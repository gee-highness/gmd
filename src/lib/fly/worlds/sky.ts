// src/lib/fly/worlds/sky.ts
// What the sky does on each world on a given date: local solar time, sun elevation, daylight, Mars dust and sky colour. Uses the solar engine for
// the body's heliocentric longitude (seasons) and Mars Ls / dust storms from lib/astro/mars.ts.
import { dustLevel, marsLs } from '../../astro/mars';
import { planetStates } from '../../astro/planets';
import { type BodyId, bodyById, solarDayH, yearDaysOf } from './bodies';

const rad = Math.PI / 180;
/** Sub-solar declination (deg) from axial tilt and orbital longitude (`Ls`, 0 at the northern spring equinox); retro/Uranus tilts work naturally. */
export const declination = (tiltDeg: number, lsDeg: number) => Math.asin(Math.sin(tiltDeg * rad) * Math.sin(lsDeg * rad)) / rad;

/** Seasonal longitude Ls of a body: Mars from its own model; others from the planet's heliocentric ecliptic longitude (Earth/Moon: 0 at ~20 March). */
export function seasonLs(id: BodyId, jd: number): number {
	if (id === 'Mars') return marsLs(jd);
	const planet = bodyById(id).parent ?? id; const st = planetStates(jd)?.find((p) => p.id === (planet as string)); if (!st) return 0;
	const lon = Math.atan2(st.y, st.x) / rad; return ((lon + 180 + (planet === 'Earth' ? 0 : 0)) % 360 + 360) % 360; // opposite the planet as seen from the Sun, ≈ Earth's Ls at 0 on equinox
}
/** Sun elevation in degrees at (lat, lon) on `jd` (UT), assuming a circular orbit and the sub-solar longitude advancing with the body's solar day. */
export function sunElevation(id: BodyId, latDeg: number, lonDeg: number, jd: number): number {
	const b = bodyById(id), dayH = solarDayH(b, yearDaysOf(b)), frac = ((jd * 24) / dayH) % 1;
	const subLon = -360 * (frac < 0 ? frac + 1 : frac) * Math.sign(b.rotationH); // east longitudes: the sub-solar point drifts west for prograde spin
	const H = (lonDeg - subLon) * rad, d = declination(b.tiltDeg, seasonLs(id, jd)) * rad, f = latDeg * rad;
	return Math.asin(Math.sin(f) * Math.sin(d) + Math.cos(f) * Math.cos(d) * Math.cos(H)) / rad;
}
/** 0 night … 1 full day, smooth through twilight (airless bodies have a hard terminator, thick atmospheres a long one). */
export function daylight(id: BodyId, latDeg: number, lonDeg: number, jd: number): number {
	const b = bodyById(id), e = sunElevation(id, latDeg, lonDeg, jd), twi = b.pressurePa > 1e4 ? 12 : b.pressurePa > 100 ? 6 : 0.5;
	return Math.min(1, Math.max(0, (e + twi) / (2 * twi)));
}
/** Atmospheric opacity of airborne dust for the sky: Mars follows the dated storm catalogue, others constant. */
export const dust = (id: BodyId, jd: number) => (id === 'Mars' ? dustLevel(jd) : 0);
/** Sky colour at the zenith for rendering (day tint scaled by daylight; black in vacuum). */
export function skyColour(id: BodyId, lat: number, lon: number, jd: number): [number, number, number] {
	const b = bodyById(id), l = daylight(id, lat, lon, jd); if (b.pressurePa < 100) return [0, 0, 0];
	const d = dust(id, jd), c = b.sky; return [(c[0] * (1 - d) + 0.65 * d) * l, (c[1] * (1 - d) + 0.45 * d) * l, (c[2] * (1 - d) + 0.3 * d) * l];
}
