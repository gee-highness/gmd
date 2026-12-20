import { describe, expect, it } from 'vitest';
import { blueSeas, mercatorToGlobe, mapTiles } from './realMaps';

describe('real planet maps', () => {
	it('lays the tiles over the whole map once, west to east and north to south', () => {
		const t = mapTiles('moon', 2, 2048);
		expect(t).toHaveLength(32);
		expect(t[0]).toMatchObject({ x: 0, y: 0, size: 256, url: '/fly/data/planets/moon/2/0/0.jpg' });
		expect(t[31]).toMatchObject({ x: 1792, y: 768, url: '/fly/data/planets/moon/2/3/7.jpg' });
		expect(t.reduce((a, q) => a + q.size * q.size, 0)).toBe(2048 * 1024);
	});
});

it('turns web-map rows into an even-latitude globe, equator in the middle', () => {
	const size = 64, src = new Uint8Array(size * size * 4);
	for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) src[(y * size + x) * 4] = y;
	const out = mercatorToGlobe(src, size), row = (y: number) => out[y * size * 4];
	expect(out.length).toBe(size * (size / 2) * 4);
	expect(row(0)).toBe(0); expect(row(size / 2 - 1)).toBe(size - 1);
	expect(Math.abs(row(size / 4) - size / 2)).toBeLessThanOrEqual(2);
});

it('turns black ocean blue and leaves land and ice alone', () => {
	const p = blueSeas(new Uint8Array([2, 5, 20, 255, 90, 110, 60, 255, 230, 235, 240, 255]));
	expect([...p.slice(0, 3)]).toEqual([8, 35, 82]);
	expect([...p.slice(4, 7)]).toEqual([90, 110, 60]);
	expect([...p.slice(8, 11)]).toEqual([230, 235, 240]);
});
