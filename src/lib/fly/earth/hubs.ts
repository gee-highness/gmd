// src/lib/fly/earth/hubs.ts
// The 2185 launch cities (docs/fly/13-world-game-plan.md §3.1) and the "where are you from?" lookup that picks a player's home hub.
// Coordinates are public geographic facts (about 0.01°); the cities themselves are fiction laid over the real places.
import type { Place } from './places';

export interface Hub extends Place { country: string; tagline: string }

export const HUBS: Hub[] = [
	{ id: 'hub-canaveral', name: 'Canaveral Gate, USA', country: 'USA', lat: 28.5729, lon: -80.649, heading: 90, blurb: 'The oldest launch coast, rebuilt as a ring of towers over the Atlantic.', tagline: 'Where it all started' },
	{ id: 'hub-kourou', name: 'Kourou Reach, French Guiana', country: 'French Guiana', lat: 5.2322, lon: -52.7693, heading: 90, blurb: 'Equatorial launch city on the jungle coast.', tagline: 'Free ride from the equator' },
	{ id: 'hub-mahia', name: 'Mahia Point, New Zealand', country: 'New Zealand', lat: -39.2597, lon: 177.8648, heading: 90, blurb: 'A windswept peninsula port for small, fast launchers.', tagline: 'First sunrise on Earth' },
	{ id: 'hub-wenchang', name: 'Wenchang Ring, China', country: 'China', lat: 19.6145, lon: 110.951, heading: 90, blurb: 'A tropical island spaceport with the biggest heavy-lift pads.', tagline: 'Heavy lift capital' },
	{ id: 'hub-baikonur', name: 'Baikonur-Tyuratam, Kazakhstan', country: 'Kazakhstan', lat: 45.965, lon: 63.305, heading: 90, blurb: 'The steppe where the space age began, now a freight junction.', tagline: 'The steppe legend' },
	{ id: 'hub-sriharikota', name: 'Sriharikota, India', country: 'India', lat: 13.7199, lon: 80.2304, heading: 90, blurb: 'A barrier island on the Bay of Bengal, busy with satellite tenders.', tagline: 'Satellite shipyard' },
	{ id: 'hub-esrange', name: 'Esrange Arc, Sweden', country: 'Sweden', lat: 67.8933, lon: 21.104, heading: 180, blurb: 'Polar launch site under the aurora.', tagline: 'Aurora launches' },
	{ id: 'hub-alcantara', name: 'Alcântara, Brazil', country: 'Brazil', lat: -2.373, lon: -44.396, heading: 90, blurb: 'Almost on the equator: the cheapest orbit on the Atlantic.', tagline: 'Cheapest orbit' },
	{ id: 'hub-nairobi', name: 'Nairobi Skyport, Kenya', country: 'Kenya', lat: -1.2921, lon: 36.8219, heading: 90, blurb: 'Africa’s equatorial gateway with the continent’s first lift tether.', tagline: 'Africa’s gateway' },
	{ id: 'hub-mbabane', name: 'Mbabane Hub, Eswatini', country: 'Eswatini', lat: -26.3054, lon: 31.1367, heading: 90, blurb: 'A small kingdom’s mountain hub where small haulers get their start.', tagline: 'Start small, fly far' },
	{ id: 'hub-singapore', name: 'Singapore Sky Dock, Singapore', country: 'Singapore', lat: 1.3521, lon: 103.8198, heading: 90, blurb: 'Container port in the sky, the busiest dock on the equator.', tagline: 'Busiest dock' },
	{ id: 'hub-dubai', name: 'Dubai Spire, UAE', country: 'UAE', lat: 25.2048, lon: 55.2708, heading: 0, blurb: 'Gold towers and a desert runway for luxury and freight alike.', tagline: 'Gold and glass' },
];

/** Approximate country centres (lat, lon) for the offline "where are you from?" box. */
const COUNTRIES: [string, number, number][] = [
	['Eswatini', -26.5, 31.5], ['Swaziland', -26.5, 31.5], ['South Africa', -30, 25], ['Mozambique', -18.7, 35.5], ['Zimbabwe', -19, 29.2], ['Zambia', -13.1, 27.8], ['Botswana', -22.3, 24.7],
	['Namibia', -22, 17], ['Angola', -11.2, 17.9], ['DR Congo', -4, 21.8], ['Tanzania', -6.4, 34.9], ['Kenya', 0, 37.9], ['Uganda', 1.4, 32.3], ['Ethiopia', 9.1, 40.5], ['Nigeria', 9.1, 8.7],
	['Ghana', 7.9, -1], ['Senegal', 14.5, -14.5], ['Cameroon', 7.4, 12.4], ['Egypt', 26.8, 30.8], ['Morocco', 31.8, -7.1], ['Algeria', 28, 1.7], ['Lesotho', -29.6, 28.2], ['Malawi', -13.3, 34.3],
	['Madagascar', -18.8, 46.9], ['USA', 39.8, -98.6], ['United States', 39.8, -98.6], ['Canada', 56, -106], ['Mexico', 23.6, -102.5], ['Brazil', -14.2, -51.9], ['Argentina', -38.4, -63.6],
	['Chile', -35.7, -71.5], ['Colombia', 4.6, -74.3], ['Peru', -9.2, -75], ['UK', 54, -2], ['United Kingdom', 54, -2], ['England', 52.5, -1.5], ['Ireland', 53.4, -8], ['France', 46.2, 2.2],
	['Spain', 40.5, -3.7], ['Portugal', 39.4, -8.2], ['Germany', 51.2, 10.5], ['Italy', 41.9, 12.6], ['Netherlands', 52.1, 5.3], ['Sweden', 60.1, 18.6], ['Norway', 60.5, 8.5], ['Finland', 61.9, 25.7],
	['Poland', 51.9, 19.1], ['Ukraine', 48.4, 31.2], ['Russia', 61.5, 105.3], ['Turkey', 38.9, 35.2], ['Saudi Arabia', 23.9, 45.1], ['UAE', 23.4, 53.8], ['Israel', 31, 34.9], ['Iran', 32.4, 53.7],
	['Pakistan', 30.4, 69.3], ['India', 20.6, 78.9], ['Bangladesh', 23.7, 90.4], ['China', 35.9, 104.2], ['Japan', 36.2, 138.3], ['South Korea', 35.9, 127.8], ['Indonesia', -0.8, 113.9],
	['Philippines', 12.9, 121.8], ['Vietnam', 14.1, 108.3], ['Thailand', 15.9, 101], ['Malaysia', 4.2, 102], ['Singapore', 1.35, 103.8], ['Australia', -25.3, 133.8], ['New Zealand', -40.9, 174.9],
	['Kazakhstan', 48, 66.9],
];

const R = 6371;
export const distanceKm = (aLat: number, aLon: number, bLat: number, bLon: number): number => {
	const p = Math.PI / 180, dLat = (bLat - aLat) * p, dLon = (bLon - aLon) * p;
	const h = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * p) * Math.cos(bLat * p) * Math.sin(dLon / 2) ** 2;
	return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
};

/** The hub closest to a point, with the distance in km. */
export function nearestHub(lat: number, lon: number): { hub: Hub; km: number } {
	let best = HUBS[0], bestKm = Infinity;
	for (const h of HUBS) { const km = distanceKm(lat, lon, h.lat, h.lon); if (km < bestKm) { best = h; bestKm = km; } }
	return { hub: best, km: bestKm };
}

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z ]/g, '').trim();

/** Countries whose name starts with (or contains) what the player typed, best matches first. */
export function searchCountries(query: string, limit = 6): string[] {
	const q = norm(query);
	if (!q) return [];
	const seen = new Set<string>(), starts: string[] = [], has: string[] = [];
	for (const [name] of COUNTRIES) {
		const n = norm(name);
		if (seen.has(name)) continue;
		if (n.startsWith(q)) { starts.push(name); seen.add(name); } else if (n.includes(q)) { has.push(name); seen.add(name); }
	}
	return [...starts, ...has].slice(0, limit);
}

/** Home hub for a typed country, or null when the country is unknown. A hub's own country always maps to that hub. */
export function hubForCountry(country: string): Hub | null {
	const q = norm(country);
	const direct = HUBS.find((h) => norm(h.country) === q);
	if (direct) return direct;
	const c = COUNTRIES.find(([name]) => norm(name) === q);
	return c ? nearestHub(c[1], c[2]).hub : null;
}

export const hubById = (id: string) => HUBS.find((h) => h.id === id);
