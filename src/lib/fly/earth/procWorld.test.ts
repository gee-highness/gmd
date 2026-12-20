import { describe, expect, it } from 'vitest';
import { CITIES } from './future/cities';
import { biomeAt, isLand, nightLights, procHeight, procTile } from './procWorld';

describe('procedural world', () => {
	it('puts every city on dry, low, level ground', () => {
		for (const c of CITIES) { expect(isLand(c.lat, c.lon), c.name).toBe(true); const h = procHeight(c.lat, c.lon, -6); expect(h, c.name).toBeGreaterThan(0); expect(h, c.name).toBeLessThan(400); }
	});
	it('has the real big shapes: oceans where they are, the Himalaya high, the Sahara dry', () => {
		expect(isLand(-30, -140)).toBe(false); expect(isLand(0, -150)).toBe(false); expect(isLand(0, 75)).toBe(false);
		expect(isLand(25, 15)).toBe(true); expect(isLand(-25, 135)).toBe(true); expect(isLand(60, 90)).toBe(true);
		expect(procHeight(30.5, 85, -3)).toBeGreaterThan(2500);
		expect(procHeight(-30, -140, -3)).toBeLessThan(-1500);
		expect(biomeAt(24, 12, 400)).toBe('desert');
		expect(biomeAt(-80, 0, 2500)).toBe('ice');
	});
	it('is the same ground at every zoom, and the same across a tile edge', () => {
		const a = procTile({ z: 9, x: 266, y: 179 }), b = procTile({ z: 9, x: 267, y: 179 });
		let worst = 0; for (let y = 0; y < 256; y += 8) worst = Math.max(worst, Math.abs(a.tile.heights[y * 256 + 255]! - b.tile.heights[y * 256]!));
		expect(worst).toBeLessThan(60);
		expect(a.tile.heights).toBe(procTile({ z: 9, x: 266, y: 179 }).tile.heights);
	});
	it('makes a picture the same size as the tile, fully opaque', () => {
		const t = procTile({ z: 3, x: 4, y: 2 });
		expect(t.rgba.length).toBe(256 * 256 * 4); expect(t.rgba.every((v, i) => i % 4 !== 3 || v === 255)).toBe(true);
	});
	it('lights the cities at night and leaves the ocean dark', () => { expect(nightLights(35.68, 139.69)).toBeGreaterThan(0.5); expect(nightLights(-40, -140)).toBe(0); });
});
