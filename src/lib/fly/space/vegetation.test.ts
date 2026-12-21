import { describe, expect, it } from 'vitest';
import { cover, forestness, species } from './vegetation';

describe('plants', () => {
	const spread = (what: 'tree' | 'bush' | 'grass', lat: number) => new Set(Array.from({ length: 200 }, (_, i) => species(what, cover(lat, 8, 300).kind, lat, (i % 100) / 100, (i % 37) / 37)));
	it('mixes several kinds in one place', () => {
		expect(spread('tree', 47).size).toBeGreaterThanOrEqual(4);
		expect(spread('bush', 47).size).toBeGreaterThanOrEqual(3);
		expect(spread('grass', 47).size).toBeGreaterThanOrEqual(5);
	});
	it('grows desert plants in the desert', () => {
		expect(spread('tree', 24).has('cactus')).toBe(true);
		expect([...spread('grass', 24)]).toEqual(['drygrass']);
	});
	it('covers temperate ground with grass', () => expect(cover(47, 8, 300).grass).toBeGreaterThan(0.9));
	it('closes the canopy where the picture shows forest, and only there', () => {
		expect(forestness([34, 52, 26])).toBeGreaterThan(0.9); // rainforest
		expect(forestness([12, 28, 62])).toBe(0); // sea
		expect(forestness([186, 156, 110])).toBe(0); // desert
		expect(forestness([104, 110, 70])).toBeLessThan(0.3); // dry grassland
		expect(cover(22, 100, 300, 1).tree).toBeGreaterThan(0.9); // forest at a desert latitude is still forest
	});
});
