// src/lib/fly/law/zones.ts
// Protected and restricted zones on other worlds (docs/fly/TODO P5/P8): heritage buffers, science reserves, military ranges. Landing or flying low inside one
// costs a fine and raises heat; the zone says why, so the HUD can state the rule (and the "reality vs fiction" panel can cite it).
export type ZoneKind = 'heritage' | 'science' | 'range' | 'wildlife';
export interface Zone { id: string; name: string; body: string; lat: number; lon: number; radiusKm: number; kind: ZoneKind; fine: number; heat: number; rule: string }
export const ZONES: Zone[] = [
	{ id: 'tranquility-buffer', name: 'Tranquility Base heritage zone', body: 'Moon', lat: 0.67, lon: 23.47, radiusKm: 2, kind: 'heritage', fine: 8000, heat: 20, rule: 'Landing inside the buffer is prohibited: the 1969 footprints and hardware are protected. Land outside and walk.' },
	{ id: 'apollo-buffer', name: 'Apollo landing sites', body: 'Moon', lat: -3.0, lon: -23.4, radiusKm: 1, kind: 'heritage', fine: 5000, heat: 10, rule: 'Apollo 12 hardware is protected within 1 km.' },
	{ id: 'sputnik-reserve', name: 'Sputnik Planitia nitrogen ice reserve', body: 'Pluto', lat: 25, lon: 175, radiusKm: 150, kind: 'science', fine: 3000, heat: 5, rule: 'Surface contact outside the Tombaugh Station pad is a sampling violation.' },
	{ id: 'olympus-range', name: 'Olympus Mons test range', body: 'Mars', lat: 18.65, lon: -133.8, radiusKm: 60, kind: 'range', fine: 6000, heat: 15, rule: 'Closed during test-fire windows: no flight below 20 km.' },
];
const R: Record<string, number> = { Moon: 1737.4, Mars: 3389.5, Pluto: 1188.3, Earth: 6371 };
/** Great-circle distance (km) on a body. */
export function distKm(body: string, lat1: number, lon1: number, lat2: number, lon2: number): number {
	const r = R[body] ?? 1000, p = Math.PI / 180, a = Math.sin(((lat2 - lat1) * p) / 2) ** 2 + Math.cos(lat1 * p) * Math.cos(lat2 * p) * Math.sin(((lon2 - lon1) * p) / 2) ** 2; return 2 * r * Math.asin(Math.min(1, Math.sqrt(a)));
}
export const zonesAt = (body: string, lat: number, lon: number) => ZONES.filter((z) => z.body === body && distKm(body, z.lat, z.lon, lat, lon) <= z.radiusKm);
/** Is a landing at (lat, lon) a violation? Pads of listed sites are exempt (`padOk`). */
export function landingViolation(body: string, lat: number, lon: number, padOk = false): Zone | null { if (padOk) return null; return zonesAt(body, lat, lon).find((z) => z.kind === 'heritage' || z.kind === 'science' || z.kind === 'range') ?? null; }
