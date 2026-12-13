// Save slots: three named slots plus an automatic backup of the previous save. Storage is injectable like the rest.
import { type StorageLike as Base } from '../settings';
import { migrate, type Save } from './career';
type StorageLike = Base & { removeItem(key: string): void };
export const SLOTS = ['a', 'b', 'c'] as const;
export type Slot = (typeof SLOTS)[number];
const k = (s: Slot) => `fly.slot.${s}`;
export function writeSlot(st: StorageLike, slot: Slot, save: Save): void { const prev = st.getItem(k(slot)); if (prev) st.setItem(`${k(slot)}.bak`, prev); st.setItem(k(slot), JSON.stringify(save)); }
/** Read a slot; a corrupt slot falls back to its backup, then to null. */
export function readSlot(st: StorageLike, slot: Slot): { save: Save; fromBackup: boolean } | null {
	for (const [key, bak] of [[k(slot), false], [`${k(slot)}.bak`, true]] as const) { try { const raw = st.getItem(key); if (raw) { const s = migrate(JSON.parse(raw)); if (s) return { save: s, fromBackup: bak }; } } catch { /* try the backup */ } }
	return null;
}
export const listSlots = (st: StorageLike) => SLOTS.map((s) => { const r = readSlot(st, s); return { slot: s, empty: !r, credits: r?.save.credits ?? 0, day: r?.save.day ?? 0, callsign: r?.save.callsign ?? '', fromBackup: r?.fromBackup ?? false }; });
export const clearSlot = (st: StorageLike, slot: Slot) => { st.removeItem(k(slot)); st.removeItem(`${k(slot)}.bak`); };
