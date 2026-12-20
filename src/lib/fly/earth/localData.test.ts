import { describe, expect, it, vi } from 'vitest';
import { localBuildings } from './buildingsLayer';
import { cellOf } from './buildings';
import { overpassQuery } from './buildings';
import { DEFAULT_PROVIDERS, LOCAL_COLOUR } from './imagery';
import { makeImageLoader } from './loaders';

const hub = { id: 'hub-x', lat: 10.005, lon: 20.005 };
const way = (lat: number, lon: number) => ({ type: 'way', geometry: [{ lat, lon }] });

describe('downloaded world data', () => {
	it('answers a cell in a home city from disk, with only that cell’s buildings', async () => {
		const next = vi.fn(async () => ({ elements: [] }));
		const get = localBuildings(next, [hub], async () => ({ elements: [way(10.005, 20.005), way(10.015, 20.005)] }));
		const res = await get(overpassQuery(cellOf(hub.lat, hub.lon)), new AbortController().signal);
		expect(res.elements).toHaveLength(1);
		expect(next).not.toHaveBeenCalled();
	});
	it('goes to the next source away from a city, or when the city was not downloaded', async () => {
		const next = vi.fn(async () => ({ elements: [1] }));
		const signal = new AbortController().signal;
		await localBuildings(next, [hub], async () => null)(overpassQuery(cellOf(hub.lat, hub.lon)), signal);
		await localBuildings(next, [hub], async () => ({ elements: [] }))(overpassQuery(cellOf(40, 40)), signal);
		expect(next).toHaveBeenCalledTimes(2);
	});
	it('keeps asking the local tiles after misses', async () => {
		const asked: string[] = [];
		const load = makeImageLoader([{ ...LOCAL_COLOUR, url: (t) => `l/${t.x}` }], { fetchBlob: async (u) => { asked.push(u); throw new Error('404'); }, decode: async () => null as never });
		for (let x = 0; x < 6; x++) await load({ z: 3, x, y: 0 }, new AbortController().signal);
		expect(asked).toHaveLength(6);
		expect(DEFAULT_PROVIDERS[0]!.optional).toBe(true);
	});
});
