// src/lib/fly/game/newsfeed.ts - the in-game economy newsfeed. Every line is read from the live save (market stocks, active contracts, wanted level):
// nothing is invented, so what the News app says is what the Market tab will show. Pure.
import { COMMODITIES, type Market, midPrice } from './economy';
import { prettyPlace } from './missions';
import type { Headline } from '../wrist/apps';

export interface NewsFacts { markets: Record<string, Market>; activeContracts: number; heat: number }
/** Smallest price move (fraction of the local normal) worth a headline. */
export const NEWS_THRESHOLD = 0.08;

/** How far a commodity's price sits from what is normal in this market (+0.2 = 20 % above), from the same price curve the market trades on. */
export function priceMove(m: Market, id: string): number {
	const normal = midPrice({ ...m, stock: { ...m.stock, [id]: m.eq[id] } }, id);
	return midPrice(m, id) / normal - 1;
}

export function economyNews(f: NewsFacts, limit = 4): Headline[] {
	const moves: { place: string; id: string; name: string; move: number }[] = [];
	for (const m of Object.values(f.markets)) for (const c of COMMODITIES) {
		if (!(c.id in m.stock) || c.legality === 'illegal') continue;
		const move = priceMove(m, c.id);
		if (Math.abs(move) >= NEWS_THRESHOLD) moves.push({ place: m.id, id: c.id, name: c.name, move });
	}
	moves.sort((a, b) => Math.abs(b.move) - Math.abs(a.move) || a.place.localeCompare(b.place) || a.id.localeCompare(b.id));
	const out: Headline[] = moves.slice(0, limit).map((x) => ({
		id: `mkt:${x.place}:${x.id}`, tag: 'market',
		text: `${x.name} ${x.move > 0 ? 'scarce' : 'glut'} at ${prettyPlace(x.place)}: price ${x.move > 0 ? 'up' : 'down'} ${Math.round(Math.abs(x.move) * 100)}%.`,
	}));
	if (f.activeContracts > 0) out.push({ id: 'contracts', tag: 'flight', text: `You have ${f.activeContracts} active contract${f.activeContracts > 1 ? 's' : ''}.` });
	if (f.heat > 0) out.push({ id: 'law', tag: 'safety', text: 'Patrols are asking about your ship.' });
	if (!out.length) out.push({ id: 'calm', tag: 'world', text: 'Markets are steady. Trade to move them.' });
	return out;
}
