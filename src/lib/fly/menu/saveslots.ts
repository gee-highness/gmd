// src/lib/fly/menu/saveslots.ts - save slots with autosave, manual save, backup restore and `.save` export/import (no cloud).
export interface SlotMeta { id: string; name: string; at: number; kind: 'auto' | 'manual'; summary: string; bytes: number }
export interface SaveFile { magic: 'UMOYA-SAVE'; v: 1; meta: Omit<SlotMeta, 'bytes'>; data: unknown; sum: number }
export const SLOT_IDS = ['auto', 's1', 's2', 's3', 's4', 's5'] as const;
export const checksum = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const KEY = (id: string) => `fly.slot.${id}`, BAK = (id: string) => `fly.slot.${id}.bak`;
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
export function writeSlot(st: Store, id: string, name: string, data: unknown, summary: string, now = Date.now()): { ok: true; meta: SlotMeta } | { ok: false; error: string } {
	if (!(SLOT_IDS as readonly string[]).includes(id)) return { ok: false, error: 'Unknown slot.' };
	try { const body = JSON.stringify(data), file: SaveFile = { magic: 'UMOYA-SAVE', v: 1, meta: { id, name: name.slice(0, 40) || id, at: now, kind: id === 'auto' ? 'auto' : 'manual', summary: summary.slice(0, 120) }, data, sum: checksum(body) }; const prev = st.getItem(KEY(id)); if (prev) st.setItem(BAK(id), prev); const txt = JSON.stringify(file); st.setItem(KEY(id), txt); return { ok: true, meta: { ...file.meta, bytes: txt.length } }; } catch { return { ok: false, error: 'Storage is full or unavailable.' }; }
}
export function parseSave(txt: string | null): { ok: true; file: SaveFile } | { ok: false; error: string } {
	if (!txt) return { ok: false, error: 'Empty slot.' }; let f: SaveFile; try { f = JSON.parse(txt); } catch { return { ok: false, error: 'This save file is damaged (not readable).' }; }
	if (!f || f.magic !== 'UMOYA-SAVE') return { ok: false, error: 'This is not a save file for this game.' }; if (f.v !== 1) return { ok: false, error: `Save version ${String(f.v)} is not supported.` };
	if (!f.meta || typeof f.meta.id !== 'string' || !(SLOT_IDS as readonly string[]).includes(f.meta.id)) return { ok: false, error: 'This save file has an invalid slot.' };
	if (checksum(JSON.stringify(f.data)) !== f.sum) return { ok: false, error: 'This save file is damaged (checksum mismatch).' }; return { ok: true, file: f };
}
/** Read a slot; if corrupt, fall back to its backup and say so. */
export function readSlot(st: Store, id: string): { ok: true; file: SaveFile; restored: boolean } | { ok: false; error: string } {
	const a = parseSave(st.getItem(KEY(id))); if (a.ok) return { ...a, restored: false }; const raw = st.getItem(KEY(id)); if (!raw) return a; const b = parseSave(st.getItem(BAK(id))); return b.ok ? { ...b, restored: true } : { ok: false, error: `${a.error} No backup could be restored.` };
}
export function listSlots(st: Store): { id: string; meta?: SlotMeta; error?: string }[] { return SLOT_IDS.map((id) => { const raw = st.getItem(KEY(id)); if (!raw) return { id }; const r = readSlot(st, id); return r.ok ? { id, meta: { ...r.file.meta, bytes: raw.length } } : { id, error: r.error }; }); }
export const deleteSlot = (st: Store, id: string) => { st.removeItem(KEY(id)); st.removeItem(BAK(id)); };
export const exportSlot = (st: Store, id: string): { name: string; text: string } | null => { const r = readSlot(st, id); return r.ok ? { name: `umoya-${id}-${new Date(r.file.meta.at).toISOString().slice(0, 10)}.save`, text: JSON.stringify(r.file) } : null; };
export function importSave(st: Store, text: string, intoId?: string): { ok: true; meta: SlotMeta } | { ok: false; error: string } { if (text.length > 5_000_000) return { ok: false, error: 'That file is too large to be a save.' }; const p = parseSave(text); if (!p.ok) return p; return writeSlot(st, intoId ?? p.file.meta.id, p.file.meta.name, p.file.data, p.file.meta.summary, p.file.meta.at); }
/** Autosave when the interval has passed; returns true if it wrote. */
export const autosaveDue = (lastAt: number, now: number, everyMin: number) => now - lastAt >= everyMin * 60_000;
