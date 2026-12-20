import { describe, expect, it } from 'vitest';
import { applyEvent, makeMarket } from './economy';
import { economyNews, priceMove } from './newsfeed';

describe('economy newsfeed', () => {
	it('is quiet when every market is at its normal level', () => {
		const n = economyNews({ markets: { 'city-nairobi-dock': makeMarket('city-nairobi-dock') }, activeContracts: 0, heat: 0 });
		expect(n).toHaveLength(1);
		expect(n[0].tag).toBe('world');
	});
	it('reports a shortage and a glut with the direction the market actually moved', () => {
		const m = makeMarket('city-nairobi-dock');
		applyEvent(m, 'water', 0.3);
		applyEvent(m, 'steel', 3);
		expect(priceMove(m, 'water')).toBeGreaterThan(0);
		expect(priceMove(m, 'steel')).toBeLessThan(0);
		const text = economyNews({ markets: { [m.id]: m }, activeContracts: 0, heat: 0 }).map((h) => h.text).join(' ');
		expect(text).toMatch(/Water scarce at Nairobi: price up \d+%/);
		expect(text).toMatch(/Steel glut at Nairobi: price down \d+%/);
	});
	it('limits market lines and adds contract and law lines from the save', () => {
		const m = makeMarket('city-nairobi-dock');
		for (const id of ['water', 'food', 'grain', 'coffee', 'tea', 'steel']) applyEvent(m, id, 0.2);
		const n = economyNews({ markets: { [m.id]: m }, activeContracts: 2, heat: 1 }, 3);
		expect(n.filter((h) => h.tag === 'market')).toHaveLength(3);
		expect(n.some((h) => h.text === 'You have 2 active contracts.')).toBe(true);
		expect(n.some((h) => h.tag === 'safety')).toBe(true);
	});
});
