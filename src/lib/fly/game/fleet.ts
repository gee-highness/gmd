// src/lib/fly/game/fleet.ts
// The ship roster by job class, with price, tier, cargo and fuel type. Only the chosen ship is ever loaded (select = one id). Models: only the
// Kestrel has a built 3D model today; the rest are catalogue entries whose `model` is 'planned' (Blender work, docs/fly/TODO.md P11) and fly
// as a Kestrel stand-in until their model exists.
import { ROSTER } from '../ships/roster';
export type FuelType = 'hydrazine' | 'hydrolox' | 'methalox' | 'fusion';
export type ShipClass = 'courier' | 'hauler' | 'heavy-hauler' | 'tanker' | 'miner' | 'fighter' | 'explorer' | 'tourer';
export interface ShipEntry { id: string; name: string; class: ShipClass; price: number; /** minimum career tier to buy */ tier: number; cargoT: number; fuel: FuelType; fuelCapacity: number; crew: number; model: 'built' | 'planned'; blurb: string }

export const FLEET: ShipEntry[] = [
	{ id: 'kestrel', name: 'Kestrel', class: 'courier', price: 0, tier: 0, cargoT: 0.4, fuel: 'hydrazine', fuelCapacity: 100, crew: 1, model: 'built', blurb: 'Twin-pod tiltrotor courier. Your first ship.' },
	{ id: 'skiff', name: 'Skiff', class: 'tourer', price: 22_000, tier: 1, cargoT: 0.2, fuel: 'hydrazine', fuelCapacity: 90, crew: 2, model: 'planned', blurb: 'Two-seat sightseeing runabout.' },
	{ id: 'wayfarer', name: 'Wayfarer', class: 'explorer', price: 85_000, tier: 2, cargoT: 2, fuel: 'methalox', fuelCapacity: 400, crew: 2, model: 'planned', blurb: 'Long-range survey and beacon layer.' },
	{ id: 'hauler-ps4', name: 'Gamepad Hauler', class: 'hauler', price: 140_000, tier: 3, cargoT: 40, fuel: 'hydrolox', fuelCapacity: 900, crew: 3, model: 'planned', blurb: 'Controller-shaped three-deck hauler: glass touchpad bridge, grip gimbals, rear ramp, side tanks.' },
	{ id: 'miner', name: 'Digger', class: 'miner', price: 210_000, tier: 3, cargoT: 25, fuel: 'methalox', fuelCapacity: 700, crew: 2, model: 'planned', blurb: 'Ice and regolith miner with a drill boom.' },
	{ id: 'frigate', name: 'Picket', class: 'fighter', price: 480_000, tier: 4, cargoT: 4, fuel: 'hydrolox', fuelCapacity: 600, crew: 2, model: 'planned', blurb: 'Armed patrol frigate.' },
	{ id: 'tanker', name: 'Cistern', class: 'tanker', price: 650_000, tier: 4, cargoT: 300, fuel: 'hydrolox', fuelCapacity: 4000, crew: 4, model: 'planned', blurb: 'Orbital fuel tanker.' },
	{ id: 'meridian', name: 'Meridian', class: 'heavy-hauler', price: 2_400_000, tier: 5, cargoT: 2000, fuel: 'fusion', fuelCapacity: 20000, crew: 12, model: 'planned', blurb: 'Fusion-drive heavy hauler for Mars Line runs.' },
];
// Every roster ship (docs/fly/16) joins the catalogue: price from mass, tier from size class, fuel from size. Models are primitives for now.
const CAREER_CLASS: Record<string, ShipClass> = { starter: 'courier', military: 'fighter', transport: 'hauler', exploration: 'explorer', industrial: 'miner', support: 'tanker', competition: 'tourer' };
for (const r of ROSTER) {
	if (FLEET.some((f) => f.id === r.id)) continue;
	FLEET.push({ id: r.id, name: r.name, class: CAREER_CLASS[r.career], price: Math.round((r.mass * 6 + r.cargoT * 800) / 1000) * 1000 + 8000, tier: Math.min(5, r.size + (r.career === 'military' ? 1 : 0)), cargoT: r.cargoT, fuel: (['hydrazine', 'hydrazine', 'methalox', 'hydrolox', 'fusion'] as const)[r.size], fuelCapacity: [40, 120, 350, 1200, 9000][r.size], crew: r.crew, model: 'planned', blurb: `${r.role[0].toUpperCase()}${r.role.slice(1)} · ${r.career} · S${r.size}.` });
}
export const shipById = (id: string) => FLEET.find((s) => s.id === id);

export interface Hangar { owned: string[]; selected: string; /** per ship: fuel units left */ fuel: Record<string, number>; /** per ship: livery colour hex */ paint: Record<string, string> }
export const newHangar = (): Hangar => ({ owned: ['kestrel'], selected: 'kestrel', fuel: { kestrel: 100 }, paint: {} });

/** Career tier from lifetime earnings (credits): the gate for buying bigger ships. */
export const careerTier = (earned: number) => (earned < 20_000 ? 0 : earned < 60_000 ? 1 : earned < 250_000 ? 2 : earned < 1_000_000 ? 3 : earned < 8_000_000 ? 4 : 5);

export function buyShip(h: Hangar, credits: number, id: string, earned: number): { credits: number; error?: string } {
	const s = shipById(id); if (!s) return { credits, error: 'Unknown ship' }; if (h.owned.includes(id)) return { credits, error: 'Already owned' };
	if (careerTier(earned) < s.tier) return { credits, error: `Needs career tier ${s.tier}` }; if (credits < s.price) return { credits, error: 'Not enough credits' };
	h.owned.push(id); h.fuel[id] = s.fuelCapacity; return { credits: credits - s.price };
}
/** Sell for 60% of list price. The ship you are in (selected) and your last ship cannot be sold. */
export function sellShip(h: Hangar, credits: number, id: string): { credits: number; error?: string } {
	const s = shipById(id); if (!s || !h.owned.includes(id)) return { credits, error: 'Not owned' }; if (h.selected === id) return { credits, error: 'Select another ship first' }; if (h.owned.length <= 1) return { credits, error: 'Keep one ship' };
	h.owned = h.owned.filter((x) => x !== id); delete h.fuel[id]; return { credits: credits + Math.round(s.price * 0.6) };
}
/** Choose the ship to load: exactly one id, the console loads only this one. */
export function selectShip(h: Hangar, id: string): boolean { if (!h.owned.includes(id)) return false; h.selected = id; return true; }
export const refuelCost = (id: string, units: number) => Math.round(units * 1.5 * (shipById(id)?.fuel === 'fusion' ? 0.4 : shipById(id)?.fuel === 'hydrolox' ? 1.1 : 1));
export function refuel(h: Hangar, credits: number, id: string): { credits: number; error?: string } {
	const s = shipById(id)!; const need = s.fuelCapacity - (h.fuel[id] ?? 0), cost = refuelCost(id, need);
	if (need <= 0) return { credits }; if (credits < cost) return { credits, error: 'Not enough credits' }; h.fuel[id] = s.fuelCapacity; return { credits: credits - cost };
}
export const PAINT_COST = 500;
