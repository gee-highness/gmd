import { describe, expect, it } from 'vitest';
import { NODES } from './routeplan';
import { missionMarkers, nodeOfPlace, stationsAt } from './mapmarks';

describe('map markers', () => {
	it('pins stations to route nodes', () => {
		expect(stationsAt('leo')).toContain('Aegis Ring');
		expect(stationsAt('moon')).toContain('Tycho landing pad');
		expect(stationsAt('geo')).toEqual([]);
		for (const n of NODES) expect(Array.isArray(stationsAt(n))).toBe(true);
	});
	it('groups active jobs by where they end', () => {
		expect(nodeOfPlace('city-nairobi-dock')).toBe('earth');
		expect(nodeOfPlace('moon-tycho')).toBe('moon');
		const m = missionMarkers([{ title: 'Haul tea', to: 'city-nairobi-dock' }, { title: 'Survey', to: 'city-zurich-dock' }]);
		expect(m).toEqual([{ node: 'earth', jobs: ['Haul tea (Nairobi)', 'Survey (Zurich)'] }]);
		expect(missionMarkers([])).toEqual([]);
	});
});
