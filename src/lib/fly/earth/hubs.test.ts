import { describe, expect, it } from 'vitest';
import { HUBS, distanceKm, hubById, hubForCountry, nearestHub, searchCountries } from './hubs';

describe('launch hubs', () => {
	it('has the 12 launch cities with unique ids and valid coordinates', () => {
		expect(HUBS).toHaveLength(12);
		expect(new Set(HUBS.map((h) => h.id)).size).toBe(12);
		for (const h of HUBS) { expect(Math.abs(h.lat)).toBeLessThanOrEqual(90); expect(Math.abs(h.lon)).toBeLessThanOrEqual(180); expect(h.id.startsWith('hub-')).toBe(true); }
	});
	it('great-circle distance is sane (Mbabane to Nairobi ≈ 2 850 km, zero to itself)', () => {
		const m = hubById('hub-mbabane')!, n = hubById('hub-nairobi')!;
		expect(distanceKm(m.lat, m.lon, n.lat, n.lon)).toBeGreaterThan(2700); expect(distanceKm(m.lat, m.lon, n.lat, n.lon)).toBeLessThan(3000);
		expect(distanceKm(m.lat, m.lon, m.lat, m.lon)).toBe(0);
	});
	it('picks the nearest hub', () => {
		expect(nearestHub(-26.5, 31.5).hub.id).toBe('hub-mbabane');
		expect(nearestHub(51.5, -0.12).hub.id).toBe('hub-esrange'); // London: nearest of the twelve
		expect(nearestHub(-33.9, 18.4).hub.id).toBe('hub-mbabane'); // Cape Town
	});
	it('maps a typed country to a hub, ignoring case and accents, and own-country hubs win', () => {
		expect(hubForCountry('eswatini')?.id).toBe('hub-mbabane');
		expect(hubForCountry('SWAZILAND')?.id).toBe('hub-mbabane');
		expect(hubForCountry('South Africa')?.id).toBe('hub-mbabane');
		expect(hubForCountry('Zimbabwe')?.id).toBe('hub-mbabane');
		expect(hubForCountry('Kenya')?.id).toBe('hub-nairobi');
		expect(hubForCountry('Brazil')?.id).toBe('hub-alcantara');
		expect(hubForCountry('Atlantis')).toBeNull();
	});
	it('autocompletes countries, prefix matches first', () => {
		expect(searchCountries('swa')[0]).toBe('Swaziland');
		expect(searchCountries('eswa')).toContain('Eswatini');
		expect(searchCountries('')).toEqual([]);
		expect(searchCountries('an').length).toBeGreaterThan(1);
	});
});
