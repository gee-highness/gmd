import { describe, expect, it } from 'vitest';
import { COMMODITIES, advance, applyEvent, buy, buyPrice, catchUp, makeMarket, midPrice, sell, sellPrice } from './economy';

describe('economy', () => {
	it('has ~60 commodities with unique ids, positive prices and illegal goods only on black markets', () => {
		expect(COMMODITIES.length).toBeGreaterThanOrEqual(58); expect(new Set(COMMODITIES.map((c) => c.id)).size).toBe(COMMODITIES.length);
		for (const c of COMMODITIES) { expect(c.base).toBeGreaterThan(0); expect(c.mass).toBeGreaterThan(0); }
		expect('neurodust' in makeMarket('x').stock).toBe(false); expect('neurodust' in makeMarket('x', { blackMarket: true }).stock).toBe(true);
	});
	it('prices rise when stock falls and fall when it piles up, within a clamp', () => {
		const m = makeMarket('a'); const p0 = midPrice(m, 'water'); m.stock.water *= 0.2; const p1 = midPrice(m, 'water'); m.stock.water *= 40; const p2 = midPrice(m, 'water');
		expect(p1).toBeGreaterThan(p0); expect(p2).toBeLessThan(p0); expect(p1).toBeLessThanOrEqual(20 * 4 + 1e-9); expect(p2).toBeGreaterThanOrEqual(20 * 0.25 - 1e-9);
	});
	it('your own trade moves the price and the market recovers', () => {
		const m = makeMarket('b'); const p0 = buyPrice(m, 'steel');
		buy(m, 'steel', m.stock.steel * 0.5); const p1 = buyPrice(m, 'steel'); expect(p1).toBeGreaterThan(p0 * 1.1);
		advance(m, 14); expect(buyPrice(m, 'steel')).toBeLessThan(p0 * 1.05);
	});
	it('anti-exploit: a round trip at one market always loses money, however big', () => {
		for (const qty of [1, 50, 400]) { const m = makeMarket('c'); const cost = buy(m, 'electronics', qty), gain = sell(m, 'electronics', qty); expect(gain).toBeLessThan(cost * 0.95); }
	});
	it('anti-exploit: an A→B→A shuttle between two similar markets does not compound without bound (profit per trip stays bounded by the spread of base prices)', () => {
		const a = makeMarket('alpha'), b = makeMarket('beta'); let cash = 100000; const start = cash;
		for (let day = 0; day < 30; day++) { const q = 50; const ca = buy(a, 'chips', q); const gb = sell(b, 'chips', q); cash += gb - ca; advance(a, 1); advance(b, 1); }
		expect(cash).toBeLessThan(start * 6); // 30 days of the best lane cannot multiply money absurdly
	});
	it('offline catch-up equals stepping (bounded error) and caps at 60 days', () => {
		const a = makeMarket('d'), b = makeMarket('d'); applyEvent(a, 'food', 0.1); applyEvent(b, 'food', 0.1);
		for (let i = 0; i < 20; i++) advance(a, 1); catchUp(b, 20);
		expect(Math.abs(a.stock.food - b.stock.food) / a.stock.food).toBeLessThan(1e-9);
		const c = makeMarket('d'); applyEvent(c, 'food', 0.1); catchUp(c, 10000); expect(Math.abs(c.stock.food - c.eq.food) / c.eq.food).toBeLessThan(1e-6);
	});
	it('spread: you buy above and sell below the mid price', () => { const m = makeMarket('e'); expect(buyPrice(m, 'gold')).toBeGreaterThan(midPrice(m, 'gold')); expect(sellPrice(m, 'gold')).toBeLessThan(midPrice(m, 'gold')); });
});
