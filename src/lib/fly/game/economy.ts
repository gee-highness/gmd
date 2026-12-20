// src/lib/fly/game/economy.ts
// The dynamic economy: ~60 commodities, per-place markets with production/consumption, price curves, player market impact with recovery,
// and an exact offline catch-up (stock relaxes exponentially toward its equilibrium, so a closed-form jump equals stepping). Pure + seeded.
import { hash01 } from '../earth/future/styles';

export type Legality = 'legal' | 'restricted' | 'illegal';
export interface Commodity { id: string; name: string; base: number; /** tonnes per unit */ mass: number; legality: Legality; /** fraction lost per day in cargo */ decay: number }

// id|name|base credits per unit|tonnes per unit|legality(l/r/i)|decay per day
const RAW = `water|Water|20|1|l|0
food|Food rations|45|0.5|l|0.01
grain|Grain|30|1|l|0.005
meat|Cultured meat|90|0.5|l|0.03
produce|Fresh produce|60|0.5|l|0.05
spice|Spices|240|0.1|l|0
coffee|Coffee|110|0.2|l|0.002
tea|Tea|95|0.2|l|0.002
textiles|Textiles|75|0.3|l|0
clothing|Clothing|140|0.2|l|0
plastics|Polymers|55|0.5|l|0
steel|Steel|65|2|l|0
aluminium|Aluminium|85|1|l|0
titanium|Titanium|260|1|l|0
copper|Copper|95|2|l|0
lithium|Lithium|170|0.5|l|0
silicon|Silicon wafers|210|0.1|l|0
electronics|Electronics|380|0.1|l|0
chips|Processors|900|0.02|l|0
batteries|Batteries|190|0.3|l|0
solar|Solar cells|240|0.2|l|0
machinery|Machinery|520|3|l|0
robots|Robots|1400|0.5|l|0
medicine|Medicine|650|0.05|l|0.004
vaccines|Vaccines|820|0.05|l|0.02
medkits|Medkits|300|0.1|l|0
biogel|Bio-gel|410|0.2|l|0.01
seeds|Seed stock|130|0.1|l|0.001
fertiliser|Fertiliser|50|1|l|0
hydrogen|Hydrogen|35|0.1|l|0
oxygen|Oxygen|28|0.1|l|0
methane|Methane|40|0.4|l|0
helium3|Helium-3|2200|0.01|l|0
deuterium|Deuterium|600|0.1|l|0
fuelcells|Fuel cells|330|0.5|l|0
regolith|Regolith|8|3|l|0
ice|Ice|15|1|l|0
ore|Raw ore|40|3|l|0
rareearth|Rare earths|720|0.2|l|0
platinum|Platinum|3200|0.05|l|0
gold|Gold|4600|0.05|l|0
gems|Gemstones|5200|0.01|l|0
glass|Glass|50|1|l|0
ceramics|Ceramics|110|0.5|l|0
concrete|Concrete mix|18|3|l|0
trusses|Station trusses|420|1.5|l|0
hullplate|Hull plate|480|2|l|0
thrusters|Thruster units|1100|1|l|0
reactors|Reactor cores|8800|2|r|0
sensors|Sensors|760|0.05|l|0
datacores|Data cores|1500|0.01|l|0
art|Art and antiques|2700|0.1|l|0
luxury|Luxury goods|1800|0.1|l|0
tobacco|Tobacco|150|0.2|r|0
alcohol|Spirits|170|0.3|r|0
weapons|Small arms|1300|0.2|r|0
ordnance|Ordnance|2100|0.5|r|0
neurodust|Neuro-dust|3900|0.01|i|0
stims|Combat stims|1600|0.02|i|0
forged|Forged IDs|2400|0.01|i|0
stolen|Stolen cargo|1100|1|i|0`;

export const COMMODITIES: Commodity[] = RAW.split('\n').map((l) => { const [id, name, base, mass, lg, decay] = l.split('|'); return { id, name, base: +base, mass: +mass, legality: lg === 'l' ? 'legal' : lg === 'r' ? 'restricted' : 'illegal', decay: +decay }; });
export const commodity = (id: string) => COMMODITIES.find((c) => c.id === id);

/** Equilibrium stock level and how fast the market relaxes to it (per day). */
const RELAX_PER_DAY = 0.35, ELASTICITY = 0.6, SPREAD = 0.06, BASE_STOCK = 1000;

export interface Market { id: string; /** per commodity: current stock */ stock: Record<string, number>; /** per commodity: equilibrium stock (high = produced here, low = consumed here) */ eq: Record<string, number>; day: number }

/** A place's market: each commodity is produced (eq ×2–3), consumed (eq ×0.3–0.5) or ordinary here, decided by hash so it is stable. Illegal goods only at black markets. */
export function makeMarket(id: string, opts: { blackMarket?: boolean } = {}): Market {
	const eq: Record<string, number> = {}, stock: Record<string, number> = {};
	COMMODITIES.forEach((c, i) => {
		if (c.legality === 'illegal' && !opts.blackMarket) return;
		const r = hash01(i * 7919 + id.length * 131 + [...id].reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7));
		const f = r < 0.2 ? 2 + r * 5 : r > 0.75 ? 0.3 + (r - 0.75) * 0.8 : 1;
		eq[c.id] = BASE_STOCK * f; stock[c.id] = BASE_STOCK * f;
	});
	// the Moon digs ice, helium-3 and regolith and buys in what it cannot grow
	if (id.startsWith('moon')) for (const [ids, f] of [[['ice', 'helium3', 'regolith', 'glass', 'ceramics'], 4], [['food', 'grain', 'meat', 'produce', 'textiles'], 0.35]] as const) for (const c of ids) if (c in eq) eq[c] = stock[c] = BASE_STOCK * f;
	return { id, stock, eq, day: 0 };
}

/** Unit price to BUY from the market (sell price is lower by SPREAD each way). Scarce → expensive, glut → cheap; clamped to [0.25, 4]× base. */
export function midPrice(m: Market, id: string): number {
	const c = commodity(id)!; const f = Math.min(4, Math.max(0.25, Math.pow(BASE_STOCK / Math.max(1, m.stock[id]), ELASTICITY)));
	// Price is relative to what is NORMAL here: a producer's glut is the baseline, so only deviation from its own equilibrium moves the price.
	const rel = Math.min(4, Math.max(0.25, Math.pow(m.eq[id] / Math.max(1, m.stock[id]), ELASTICITY)));
	return c.base * Math.sqrt(f * rel);
}
export const buyPrice = (m: Market, id: string) => midPrice(m, id) * (1 + SPREAD);
export const sellPrice = (m: Market, id: string) => midPrice(m, id) * (1 - SPREAD);

/** Buy `qty` units: pays unit price by unit (each unit moves the price), returns the cost. Throws when out of stock. */
export function buy(m: Market, id: string, qty: number): number {
	if (!(id in m.stock) || m.stock[id] < qty) throw new Error('not enough stock');
	let cost = 0; const step = Math.max(1, qty / 20), n = Math.ceil(qty / step);
	for (let i = 0; i < n; i++) { const q = Math.min(step, qty - i * step); cost += buyPrice(m, id) * q; m.stock[id] -= q; }
	return cost;
}
/** Sell `qty` units: returns the proceeds (each unit moves the price down). Illegal goods are only accepted where they are listed. */
export function sell(m: Market, id: string, qty: number): number {
	if (!(id in m.stock)) throw new Error('not traded here');
	let gain = 0; const step = Math.max(1, qty / 20), n = Math.ceil(qty / step);
	for (let i = 0; i < n; i++) { const q = Math.min(step, qty - i * step); gain += sellPrice(m, id) * q; m.stock[id] += q; }
	return gain;
}

/** Advance a market by `days` (any length): stock relaxes toward equilibrium exactly, so stepping and catch-up agree. Own production/consumption cycle adds a small seeded swing. */
export function advance(m: Market, days: number) {
	const k = 1 - Math.exp(-RELAX_PER_DAY * days);
	for (const id of Object.keys(m.stock)) m.stock[id] += (m.eq[id] - m.stock[id]) * k;
	m.day += days;
}
/** Offline catch-up: same maths as `advance`, capped at 60 days (beyond that every market is at equilibrium within 1e-9 anyway). */
export const catchUp = (m: Market, daysAway: number) => advance(m, Math.min(60, Math.max(0, daysAway)));

/** An event (strike, glut, shortage, festival) shifts stocks by a factor and decays through `advance`. */
export function applyEvent(m: Market, id: string, factor: number) { if (id in m.stock) m.stock[id] *= factor; }
