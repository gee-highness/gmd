// src/lib/fly/game/cargoui.ts - inventory/cargo/loadout rules for the UI: capacity, mass, slot fitting, sorting. Pure.
export interface Item { id: string; name: string; tons: number; qty: number; slot?: string }
export interface Hold { capacity: number; items: Item[] }
export const used = (h: Hold) => h.items.reduce((s, i) => s + i.tons * i.qty, 0);
export const free = (h: Hold) => Math.max(0, h.capacity - used(h));
/** Add up to qty; returns what actually fit. */
export function add(h: Hold, it: Item): { hold: Hold; added: number } {
	if (!(it.qty > 0) || !(it.tons > 0)) return { hold: h, added: 0 };
	const fit = Math.min(it.qty, Math.floor((free(h) + 1e-9) / it.tons)); if (fit <= 0) return { hold: h, added: 0 };
	const ex = h.items.find((x) => x.id === it.id);
	return { hold: { ...h, items: ex ? h.items.map((x) => (x.id === it.id ? { ...x, qty: x.qty + fit } : x)) : [...h.items, { ...it, qty: fit }] }, added: fit };
}
export function remove(h: Hold, id: string, qty: number): { hold: Hold; removed: number } {
	const ex = h.items.find((x) => x.id === id); if (!ex || !(qty > 0)) return { hold: h, removed: 0 };
	const r = Math.min(qty, ex.qty); return { hold: { ...h, items: h.items.map((x) => (x.id === id ? { ...x, qty: x.qty - r } : x)).filter((x) => x.qty > 0) }, removed: r };
}
export type Loadout = Record<string, string | null>;
export function fit(slots: Record<string, number>, lo: Loadout, slot: string, item: string): { ok: boolean; loadout: Loadout; reason?: string } {
	if (!(slot in slots)) return { ok: false, loadout: lo, reason: 'No such slot.' };
	const key = `${slot}#`; const taken = Object.keys(lo).filter((k) => k.startsWith(key) && lo[k]).length;
	if (taken >= slots[slot]) return { ok: false, loadout: lo, reason: 'Slot full.' };
	return { ok: true, loadout: { ...lo, [`${key}${taken}`]: item } };
}
export const sortBy = (h: Hold, k: 'name' | 'tons'): Item[] => [...h.items].sort((a, b) => (k === 'name' ? a.name.localeCompare(b.name) : b.tons * b.qty - a.tons * a.qty));
