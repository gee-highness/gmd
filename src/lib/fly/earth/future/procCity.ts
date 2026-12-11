// src/lib/fly/earth/future/procCity.ts
// Procedural 2185 cities: where map data is missing (offline, or Overpass empty) every city in cities.ts still gets a believable skyline,
// and every city gets Launch Docks. Pure and deterministic: the same cell always yields the same buildings, so nothing is stored.
import type { Cell, Footprint } from '../buildings';
import { cellBounds } from '../buildings';
import { type City, CITIES, cityRadiusM } from './cities';
import { hash01 } from './styles';

const M_LAT = 110574;
const mLon = (lat: number) => 111320 * Math.cos((lat * Math.PI) / 180);
const PITCH = 88, LOT = 66; // block pitch and block size (street 22 m)

export interface Dock { id: string; city: City; lat: number; lon: number; half: number; height: number; main: boolean }

/** Grid angle of a city (radians): every city's streets run their own way. */
const gridAngle = (c: City) => hash01(Math.round(c.lat * 100) * 7919 + Math.round(c.lon * 100)) * Math.PI / 2;

/** A city's launch docks: one big central dock tower and four satellites on the street axes. Pads are 2×half m square at `height` m. */
export function docksOf(c: City): Dock[] {
	const a = gridAngle(c), big = 170 + 150 * Math.sqrt(Math.min(1, c.pop / 45));
	const out: Dock[] = [{ id: `${c.id}-dock`, city: c, lat: c.lat, lon: c.lon, half: 38, height: Math.round(big), main: true }];
	for (let i = 0; i < 4; i++) {
		const ang = a + (i * Math.PI) / 2, r = 520;
		out.push({ id: `${c.id}-dock-${i + 1}`, city: c, lat: c.lat + (Math.sin(ang) * r) / M_LAT, lon: c.lon + (Math.cos(ang) * r) / mLon(c.lat), half: 24, height: Math.round(big * 0.55), main: false });
	}
	return out;
}

const dockRing = (d: Dock, grow = 1): [number, number][] => {
	const h = d.half * grow, dl = h / mLon(d.lat), dt = h / M_LAT;
	return [[d.lon - dl, d.lat - dt], [d.lon + dl, d.lat - dt], [d.lon + dl, d.lat + dt], [d.lon - dl, d.lat + dt]];
};

/** Megastructures: an orbital-lift tether anchor in each equatorial city (|lat| < 5°, where a tether can hang) and an arcology in every 25M+ megacity. */
export interface Mega { id: string; city: City; kind: 'tether' | 'arcology'; lat: number; lon: number; half: number; height: number }
export function megasOf(c: City): Mega[] {
	const out: Mega[] = [], a = gridAngle(c);
	if (Math.abs(c.lat) < 5) out.push({ id: `${c.id}-tether`, city: c, kind: 'tether', lat: c.lat + 1400 / M_LAT, lon: c.lon, half: 10, height: 1500 });
	if (c.pop >= 25) out.push({ id: `${c.id}-arcology`, city: c, kind: 'arcology', lat: c.lat + (Math.sin(a + 0.8) * 1900) / M_LAT, lon: c.lon + (Math.cos(a + 0.8) * 1900) / mLon(c.lat), half: 110, height: 430 });
	return out;
}

/** Footprints for one 0.01° cell: docks inside it, plus (when `fill`) the procedural blocks of any city covering it. */
export function proceduralFootprints(cell: Cell, opts: { fill: boolean; isLand?: (lat: number, lon: number) => boolean }): Footprint[] {
	const b = cellBounds(cell), cLat = (b.south + b.north) / 2, cLon = (b.west + b.east) / 2;
	const out: Footprint[] = [];
	for (const city of CITIES) {
		const R = cityRadiusM(city), dy = (cLat - city.lat) * M_LAT, dx = (cLon - city.lon) * mLon(city.lat);
		if (Math.hypot(dx, dy) > R + 1000) continue;
		const docks = docksOf(city);
		for (const d of docks) if (d.lat >= b.south && d.lat < b.north && d.lon >= b.west && d.lon < b.east) out.push({ id: 900000000 + Math.floor(hash01(d.id.length * 131 + Math.round(d.lat * 1e4)) * 1e6), ring: dockRing(d), height: d.height, estimated: false, kind: 'dock' });
		for (const m of megasOf(city)) {
			if (m.lat < b.south || m.lat >= b.north || m.lon < b.west || m.lon >= b.east) continue;
			const dl = m.half / mLon(m.lat), dt = m.half / M_LAT;
			out.push({ id: 910000000 + Math.floor(hash01(Math.round(m.lat * 1e4) + m.kind.length) * 1e6), ring: [[m.lon - dl, m.lat - dt], [m.lon + dl, m.lat - dt], [m.lon + dl, m.lat + dt], [m.lon - dl, m.lat + dt]], height: m.height, estimated: false, kind: m.kind });
		}
		if (!opts.fill) continue;
		const a = gridAngle(city), ca = Math.cos(a), sa = Math.sin(a), ml = mLon(city.lat);
		// Block (i,j) in the city's rotated frame; walk the frame's bounding box of this cell.
		const half = 0.5 * Math.hypot((b.east - b.west) * ml, (b.north - b.south) * M_LAT);
		const cu = dx * ca + dy * sa, cv = -dx * sa + dy * ca;
		for (let i = Math.floor((cu - half) / PITCH); i <= Math.ceil((cu + half) / PITCH); i++) {
			for (let j = Math.floor((cv - half) / PITCH); j <= Math.ceil((cv + half) / PITCH); j++) {
				const u = (i + 0.5) * PITCH, v = (j + 0.5) * PITCH;
				const ex = u * ca - v * sa, ny = u * sa + v * ca; // metres east/north of the city centre
				const lat = city.lat + ny / M_LAT, lon = city.lon + ex / ml;
				if (lat < b.south || lat >= b.north || lon < b.west || lon >= b.east) continue; // each block belongs to exactly one cell
				const k = Math.hypot(ex, ny) / R;
				if (k >= 1) continue;
				if (megasOf(city).some((m) => Math.hypot((lat - m.lat) * M_LAT, (lon - m.lon) * ml) < m.half * 1.5 + 60)) continue;
				if (docks.some((d) => Math.hypot((lat - d.lat) * M_LAT, (lon - d.lon) * ml) < d.half * 1.6 + 60)) continue; // keep the dock clear
				const seed = Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ Math.round(city.lat * 1000);
				const dens = 1 - k ** 3; // stays dense out to the edge: a city, not a scatter
				if (hash01(seed) > 0.62 + 0.36 * dens) continue; // gaps: parks, plazas, water edges
				if (opts.isLand && !opts.isLand(lat, lon)) continue;
				const core = Math.pow(dens, 5) * Math.sqrt(Math.min(1, city.pop / 40)) * (0.4 + 0.9 * hash01(seed + 1) ** 2);
				const tall = 14 + 380 * core + 40 * hash01(seed + 5) * dens;
				const lots = core > 0.06 ? 1 : 4, size = lots === 1 ? LOT - 8 : (LOT - 12) / 2;
				for (let n = 0; n < lots; n++) {
					const ou = lots === 1 ? 0 : ((n % 2) - 0.5) * (size + 6), ov = lots === 1 ? 0 : ((n >> 1) - 0.5) * (size + 6);
					const h = lots === 1 ? tall : 8 + 16 * hash01(seed + 10 + n) + 20 * core;
					const w = size * (0.8 + 0.2 * hash01(seed + 20 + n)), l = size * (0.8 + 0.2 * hash01(seed + 30 + n));
					const ring: [number, number][] = ([[-w / 2, -l / 2], [w / 2, -l / 2], [w / 2, l / 2], [-w / 2, l / 2]] as [number, number][]).map(([p, q]) => {
						const uu = u + ou + p, vv = v + ov + q;
						return [city.lon + (uu * ca - vv * sa) / ml, city.lat + (uu * sa + vv * ca) / M_LAT];
					});
					out.push({ id: 1 + ((Math.abs(seed) * 4 + n) % 899999999), ring, height: Math.round(h * 10) / 10, estimated: true, kind: lots === 1 && h > 60 ? 'commercial' : h > 20 ? 'apartments' : 'house' });
				}
			}
		}
	}
	return out;
}
