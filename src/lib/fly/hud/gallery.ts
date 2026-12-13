// Local gallery of saved HUD layouts: tags, search, sort, import/export of packs, and pick-by-ship suggestions.
import { exportLayout, importLayout, repair, type Layout, type Viewport } from './layout';
export interface Entry { id: string; layout: Layout; tags: string[]; author: string; created: number; likes: number; ships: string[] }
export interface Gallery { entries: Entry[]; max: number }
export const newGallery = (max = 100): Gallery => ({ entries: [], max });
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'layout';
export function add(g: Gallery, layout: Layout, o: { tags?: string[]; author?: string; ships?: string[]; now?: number } = {}): { gallery: Gallery; id: string } {
	let id = slug(layout.name), n = 1; while (g.entries.some((e) => e.id === id)) id = `${slug(layout.name)}-${++n}`;
	const entries = [...g.entries, { id, layout, tags: [...new Set((o.tags ?? []).map((t) => t.toLowerCase()))], author: o.author ?? 'you', created: o.now ?? 0, likes: 0, ships: o.ships ?? [] }];
	while (entries.length > g.max) { const i = entries.findIndex((e) => e.likes === 0); entries.splice(i < 0 ? 0 : i, 1); }
	return { gallery: { ...g, entries }, id };
}
export const remove = (g: Gallery, id: string): Gallery => ({ ...g, entries: g.entries.filter((e) => e.id !== id) });
export const like = (g: Gallery, id: string): Gallery => ({ ...g, entries: g.entries.map((e) => e.id === id ? { ...e, likes: e.likes + 1 } : e) });
export const rename = (g: Gallery, id: string, name: string): Gallery => ({ ...g, entries: g.entries.map((e) => e.id === id ? { ...e, layout: { ...e.layout, name } } : e) });
export function search(g: Gallery, q: { text?: string; tag?: string; ship?: string; sort?: 'new' | 'liked' | 'name' }): Entry[] {
	const t = (q.text ?? '').toLowerCase().trim(); let r = g.entries.filter((e) => (!t || e.layout.name.toLowerCase().includes(t) || e.tags.some((x) => x.includes(t)) || e.author.toLowerCase().includes(t)) && (!q.tag || e.tags.includes(q.tag.toLowerCase())) && (!q.ship || !e.ships.length || e.ships.includes(q.ship)));
	const by = q.sort ?? 'new'; r = [...r].sort((a, b) => by === 'liked' ? b.likes - a.likes || b.created - a.created : by === 'name' ? a.layout.name.localeCompare(b.layout.name) : b.created - a.created);
	return r;
}
export const tagsOf = (g: Gallery) => [...new Set(g.entries.flatMap((e) => e.tags))].sort();
/** A pack is plain text, one HUD1 code per line, with an optional name before a tab. Bad lines are reported, not fatal. */
export const exportPack = (g: Gallery, ids?: string[]) => g.entries.filter((e) => !ids || ids.includes(e.id)).map((e) => `${e.layout.name}\t${exportLayout(e.layout)}`).join('\n');
export function importPack(g: Gallery, text: string, v: Viewport = { w: 1280, h: 720 }, author = 'import'): { gallery: Gallery; added: number; errors: string[] } {
	let cur = g, added = 0; const errors: string[] = [];
	text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).forEach((line, i) => { const [a, b] = line.includes('\t') ? line.split('\t') : ['', line], r = importLayout(b, v); if (!r.layout) { errors.push(`line ${i + 1}: ${r.error ?? 'invalid'}`); return; } const layout = repair({ ...r.layout, name: a || r.layout.name }, v); cur = add(cur, layout, { author }).gallery; added++; });
	return { gallery: cur, added, errors };
}
