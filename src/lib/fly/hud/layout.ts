// src/lib/fly/hud/layout.ts
// The HUD layout system: a catalogue of widgets, placements anchored to the screen, presets, hologram themes, per-ship and per-context layouts, edit operations,
// validation/repair, import/export, and the immersion rules (damage glitch, brownout, heat shimmer). Pure data + functions; the renderer reads a Layout and draws it.
export type Anchor = 'tl' | 't' | 'tr' | 'l' | 'c' | 'r' | 'bl' | 'b' | 'br';
export type Context = 'flight' | 'cruise' | 'landing' | 'docking' | 'combat' | 'orbit' | 'eva' | 'walking' | 'map';
export const CONTEXTS: Context[] = ['flight', 'cruise', 'landing', 'docking', 'combat', 'orbit', 'eva', 'walking', 'map'];
export type Category = 'flight' | 'status' | 'nav' | 'combat' | 'ops' | 'social' | 'info';
export interface WidgetDef { id: string; name: string; cat: Category; w: number; h: number; /** 1 essential .. 5 luxury: luxury goes dark first in a brownout */ priority: 1 | 2 | 3 | 4 | 5; contexts: Context[] | 'all'; binds: string[]; variants: string[]; resizable: boolean; power: number }
const ALL_CTX: Context[] = ['flight', 'cruise', 'landing', 'docking', 'combat', 'orbit'];
const W = (id: string, name: string, cat: Category, w: number, h: number, priority: WidgetDef['priority'], contexts: WidgetDef['contexts'], binds: string[], variants: string[] = ['holo'], resizable = true, power = 1): WidgetDef => ({ id, name, cat, w, h, priority, contexts, binds, variants, resizable, power });
export const WIDGETS: WidgetDef[] = [
	W('speed', 'Speed', 'flight', 8, 4, 1, 'all', ['speed'], ['holo', 'dial', 'tape']), W('altitude', 'Altitude', 'flight', 8, 4, 1, ['flight', 'landing', 'docking', 'orbit', 'cruise'], ['alt', 'vspeed'], ['holo', 'dial', 'tape']),
	W('attitude', 'Attitude ball', 'flight', 10, 10, 2, ['flight', 'landing', 'combat', 'orbit'], ['pitch', 'roll', 'yaw'], ['holo', 'ball', 'ladder']), W('compass', 'Compass tape', 'flight', 24, 3, 2, 'all', ['heading'], ['tape', 'ring']),
	W('throttle', 'Throttle', 'flight', 4, 12, 1, 'all', ['throttle'], ['bar', 'dial']), W('gforce', 'G-force', 'flight', 6, 3, 4, ['flight', 'combat', 'landing'], ['gforce'], ['holo']), W('crosshair', 'Crosshair and velocity vector', 'flight', 10, 10, 1, 'all', ['velvec'], ['holo', 'classic', 'dot'], false),
	W('arcs', 'Side arcs (shield and hull)', 'status', 22, 22, 2, ['combat', 'flight'], ['shield', 'hull'], ['arcs', 'bars']), W('fuel', 'Fuel and Δv', 'status', 8, 4, 1, 'all', ['fuel', 'dv'], ['holo', 'dial', 'bar']),
	W('hull', 'Hull and shield', 'status', 10, 5, 1, 'all', ['hull', 'shield'], ['holo', 'bars', 'wire']), W('heat', 'Heat', 'status', 8, 3, 2, 'all', ['heat'], ['holo', 'bar']), W('power', 'Power allocator', 'status', 10, 8, 2, ['combat', 'flight', 'cruise'], ['power'], ['holo', 'pips']),
	W('wire', 'Ship wireframe damage', 'status', 10, 10, 3, 'all', ['modules'], ['wire']), W('cabin', 'Cabin pressure and crew', 'status', 8, 5, 3, 'all', ['cabin', 'crew'], ['holo']), W('cargo', 'Cargo', 'status', 8, 4, 4, ['flight', 'docking', 'landing'], ['cargo'], ['holo', 'bar']),
	W('radar', 'Scope and contacts', 'nav', 14, 14, 2, 'all', ['contacts'], ['scope', 'sphere', 'list']), W('target', 'Target panel', 'combat', 12, 8, 2, ['combat', 'flight', 'docking'], ['target'], ['holo', 'scan']), W('navmarker', 'Nav markers', 'nav', 40, 22, 1, 'all', ['nav'], ['holo', 'minimal'], false),
	W('orbitglobe', 'Orbit globe', 'nav', 14, 14, 3, ['orbit', 'cruise', 'flight', 'map'], ['orbit'], ['globe', 'flat']), W('maneuver', 'Maneuver node', 'nav', 14, 7, 3, ['orbit', 'cruise'], ['node'], ['holo']), W('route', 'Route plotter', 'nav', 14, 8, 3, ['orbit', 'cruise', 'map'], ['route'], ['holo', 'list']),
	W('aids', 'Rendezvous, scoop, scan', 'nav', 14, 10, 3, ['orbit', 'docking', 'flight'], ['aids'], ['holo']), W('minimap', 'Minimap', 'nav', 12, 12, 3, ['walking', 'eva', 'landing'], ['minimap'], ['round', 'square']),
	W('weapons', 'Weapons and ammo', 'combat', 10, 6, 2, ['combat'], ['weapons'], ['holo', 'ring']), W('threat', 'Threat and collision warning', 'combat', 16, 3, 1, 'all', ['threat'], ['holo', 'banner'], true),
	W('alerts', 'Centre alerts', 'ops', 20, 4, 1, 'all', ['alerts'], ['holo', 'banner'], false), W('objective', 'Objectives', 'info', 16, 6, 3, 'all', ['objective'], ['holo', 'list']), W('resources', 'Resource bar', 'info', 36, 3, 4, 'all', ['credits'], ['holo', 'icons']),
	W('hotbar', 'Hotbar 1 to 0', 'ops', 28, 4, 3, 'all', ['hotbar'], ['holo', 'slots']), W('comms', 'Comms and subtitles', 'social', 20, 6, 2, 'all', ['comms'], ['holo', 'subs']), W('crewstations', 'Crew stations', 'social', 10, 8, 4, ['combat', 'flight'], ['stations'], ['holo']),
	W('docking', 'Docking guidance', 'nav', 14, 14, 1, ['docking', 'landing'], ['dock'], ['holo', 'cross']), W('landing', 'Landing guidance', 'nav', 14, 10, 1, ['landing'], ['landing'], ['holo']), W('clock', 'Clock and date', 'info', 8, 2, 5, 'all', ['time'], ['holo']),
	W('mission', 'Mission log', 'info', 14, 10, 4, 'all', ['mission'], ['holo', 'list']), W('news', 'Newsfeed', 'info', 20, 2, 5, 'all', ['news'], ['ticker']), W('toolbar', 'Toolbar tabs (Research/Politics/Hangar)', 'ops', 28, 8, 4, 'all', ['tabs'], ['holo', 'tabs']),
	W('compassrose', 'Planet and sun markers', 'nav', 16, 16, 4, ['orbit', 'cruise'], ['bodies'], ['holo']), W('scan', 'Scanner', 'nav', 12, 8, 3, ['orbit', 'flight'], ['scan'], ['holo']), W('wanted', 'Wanted level', 'status', 6, 3, 2, 'all', ['wanted'], ['stars', 'holo']),
	W('stamina', 'Health and stamina', 'status', 8, 4, 1, ['walking', 'eva'], ['health', 'stamina'], ['bars', 'holo']), W('suit', 'Suit propellant and oxygen', 'status', 8, 4, 1, ['eva', 'walking'], ['o2', 'prop'], ['holo', 'bars']), W('interact', 'Interaction prompt', 'ops', 12, 3, 1, ['walking', 'eva', 'docking'], ['interact'], ['holo'], false),
];
export const widgetDef = (id: string) => WIDGETS.find((w) => w.id === id);
export const CATEGORIES: Category[] = ['flight', 'status', 'nav', 'combat', 'ops', 'social', 'info'];
// ---- Themes (hologram looks). `bad` always reads as danger, `ok` as fine, in every palette.
export interface Theme { id: string; name: string; main: string; ok: string; warn: string; bad: string; glow: number; scan: number; flicker: number; font: 'mono' | 'techno' | 'clean' }
export const THEMES: Theme[] = [
	{ id: 'ember', name: 'Emberglass', main: '#ffb454', ok: '#8fe388', warn: '#ffcf5a', bad: '#ff6b6b', glow: 0.8, scan: 0.45, flicker: 0.15, font: 'techno' },
	{ id: 'cyan', name: 'Hologram cyan', main: '#6eebff', ok: '#3ddc84', warn: '#ffb020', bad: '#ff4d4d', glow: 0.8, scan: 0.5, flicker: 0.2, font: 'techno' },
	{ id: 'amber', name: 'Amber terminal', main: '#ffb347', ok: '#b6e36a', warn: '#ffd24d', bad: '#ff5a4d', glow: 0.7, scan: 0.7, flicker: 0.3, font: 'mono' },
	{ id: 'green', name: 'Phosphor green', main: '#7dff9a', ok: '#7dff9a', warn: '#ffe14d', bad: '#ff6b6b', glow: 0.8, scan: 0.8, flicker: 0.3, font: 'mono' },
	{ id: 'magenta', name: 'Neon magenta', main: '#ff6ad5', ok: '#6affc8', warn: '#ffd24d', bad: '#ff5c5c', glow: 0.9, scan: 0.3, flicker: 0.2, font: 'techno' },
	{ id: 'ice', name: 'Ice white', main: '#e8f6ff', ok: '#8affc1', warn: '#ffd45c', bad: '#ff6e6e', glow: 0.5, scan: 0.2, flicker: 0.1, font: 'clean' },
	{ id: 'contrast', name: 'High contrast', main: '#ffffff', ok: '#ffffff', warn: '#ffff00', bad: '#ff3030', glow: 0.1, scan: 0, flicker: 0, font: 'clean' },
];
export const themeById = (id: string) => THEMES.find((t) => t.id === id) ?? THEMES[0];
// ---- Layout model
export interface Placement { uid: string; id: string; anchor: Anchor; x: number; y: number; w: number; h: number; scale: number; opacity: number; variant: string; visible: boolean; locked: boolean; contexts?: Context[] }
export type Mode = 'overlay' | 'diegetic' | 'minimal';
export interface Layout { version: 1; name: string; mode: Mode; theme: string; panelStyle: 'glass' | 'frame' | 'bare'; placements: Placement[]; globalScale: number; globalOpacity: number }
export const LIMITS = { maxWidgets: 60, minScale: 0.5, maxScale: 2.5, unitPx: 14, baseW: 1280, baseH: 720 };
export const ANCHORS: Anchor[] = ['tl', 't', 'tr', 'l', 'c', 'r', 'bl', 'b', 'br'];
export interface Viewport { w: number; h: number; safe?: number }
/** One grid unit in pixels for this viewport (scales with the smaller dimension so phones and ultrawides stay readable). */
export const unitPx = (v: Viewport, layout?: Pick<Layout, 'globalScale'>) => LIMITS.unitPx * Math.min(v.w / LIMITS.baseW, v.h / LIMITS.baseH) * (layout?.globalScale ?? 1);
const AX: Record<Anchor, [number, number]> = { tl: [0, 0], t: [0.5, 0], tr: [1, 0], l: [0, 0.5], c: [0.5, 0.5], r: [1, 0.5], bl: [0, 1], b: [0.5, 1], br: [1, 1] };
export interface Rect { x: number; y: number; w: number; h: number }
/** Pixel rectangle of a placement. x and y are offsets in grid units from the anchor towards the screen centre (positive = inward). */
export function rectOf(p: Placement, v: Viewport, layout?: Pick<Layout, 'globalScale'>): Rect { const u = unitPx(v, layout), s = p.scale, w = p.w * u * s, h = p.h * u * s, safe = (v.safe ?? 0) * Math.min(v.w, v.h), [ax, ay] = AX[p.anchor] ?? AX.tl; const ix = ax === 0 ? 1 : ax === 1 ? -1 : 0, iy = ay === 0 ? 1 : ay === 1 ? -1 : 0; return { x: safe + (v.w - 2 * safe) * ax - w * ax + ix * p.x * u, y: safe + (v.h - 2 * safe) * ay - h * ay + iy * p.y * u, w, h }; }
/** Inverse: where should this pixel rect be, relative to the nearest anchor? Used by drag. */
export function placeFromRect(r: Rect, v: Viewport, p: Placement, layout?: Pick<Layout, 'globalScale'>): Placement {
	const cx = r.x + r.w / 2, cy = r.y + r.h / 2, col = cx < v.w / 3 ? 0 : cx > (2 * v.w) / 3 ? 1 : 0.5, row = cy < v.h / 3 ? 0 : cy > (2 * v.h) / 3 ? 1 : 0.5, anchor = ANCHORS.find((a) => AX[a][0] === col && AX[a][1] === row)!;
	const u = unitPx(v, layout), safe = (v.safe ?? 0) * Math.min(v.w, v.h), [ax, ay] = AX[anchor], ix = ax === 0 ? 1 : ax === 1 ? -1 : 0, iy = ay === 0 ? 1 : ay === 1 ? -1 : 0;
	const nx = ix === 0 ? (r.x - (safe + (v.w - 2 * safe) * ax - r.w * ax)) / u : ((r.x - (safe + (v.w - 2 * safe) * ax - r.w * ax)) * ix) / u, ny = iy === 0 ? (r.y - (safe + (v.h - 2 * safe) * ay - r.h * ay)) / u : ((r.y - (safe + (v.h - 2 * safe) * ay - r.h * ay)) * iy) / u;
	return { ...p, anchor, x: Math.round(nx * 2) / 2, y: Math.round(ny * 2) / 2 };
}
export const snap = (n: number, grid = 1) => Math.round(n / grid) * grid;
export const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
export const collisions = (l: Layout, v: Viewport, ctx?: Context): [string, string][] => { const vis = visibleIn(l, ctx).filter((p) => p.id !== 'navmarker' && p.id !== 'crosshair' && p.id !== 'alerts'), out: [string, string][] = []; for (let i = 0; i < vis.length; i++) for (let j = i + 1; j < vis.length; j++) if (overlaps(rectOf(vis[i], v, l), rectOf(vis[j], v, l))) out.push([vis[i].uid, vis[j].uid]); return out; };
let uidN = 0;
export const newUid = (id: string) => `${id}-${Date.now().toString(36)}${(uidN++).toString(36)}`;
export function place(id: string, o: Partial<Placement> = {}): Placement { const d = widgetDef(id); if (!d) throw new Error('unknown widget ' + id); return { uid: o.uid ?? id, id, anchor: 'tl', x: 2, y: 2, w: d.w, h: d.h, scale: 1, opacity: 1, variant: d.variants[0], visible: true, locked: false, ...o }; }
// ---- Edit operations (all pure)
const swap = (l: Layout, uid: string, f: (p: Placement) => Placement): Layout => ({ ...l, placements: l.placements.map((p) => (p.uid === uid && !p.locked ? f(p) : p)) });
export const move = (l: Layout, uid: string, anchor: Anchor, x: number, y: number): Layout => swap(l, uid, (p) => ({ ...p, anchor, x: snap(x, 0.5), y: snap(y, 0.5) }));
export const resize = (l: Layout, uid: string, w: number, h: number): Layout => swap(l, uid, (p) => { const d = widgetDef(p.id); return d?.resizable ? { ...p, w: Math.max(2, Math.min(80, snap(w, 0.5))), h: Math.max(2, Math.min(60, snap(h, 0.5))) } : p; });
export const rescale = (l: Layout, uid: string, s: number): Layout => swap(l, uid, (p) => ({ ...p, scale: Math.max(LIMITS.minScale, Math.min(LIMITS.maxScale, s)) }));
export const setOpacity = (l: Layout, uid: string, o: number): Layout => swap(l, uid, (p) => ({ ...p, opacity: Math.max(0.1, Math.min(1, o)) }));
export const setVariant = (l: Layout, uid: string, v: string): Layout => swap(l, uid, (p) => (widgetDef(p.id)?.variants.includes(v) ? { ...p, variant: v } : p));
export const toggleVisible = (l: Layout, uid: string): Layout => ({ ...l, placements: l.placements.map((p) => (p.uid === uid ? { ...p, visible: !p.visible } : p)) });
export const toggleLock = (l: Layout, uid: string): Layout => ({ ...l, placements: l.placements.map((p) => (p.uid === uid ? { ...p, locked: !p.locked } : p)) });
export const setContexts = (l: Layout, uid: string, c: Context[] | undefined): Layout => swap(l, uid, (p) => ({ ...p, contexts: c && c.length ? c : undefined }));
export const add = (l: Layout, id: string, o: Partial<Placement> = {}): Layout => (l.placements.length >= LIMITS.maxWidgets || !widgetDef(id) ? l : { ...l, placements: [...l.placements, place(id, { uid: newUid(id), x: 4, y: 4, ...o })] });
export const remove = (l: Layout, uid: string): Layout => ({ ...l, placements: l.placements.filter((p) => p.uid !== uid || p.locked) });
export const duplicate = (l: Layout, uid: string): Layout => { const p = l.placements.find((x) => x.uid === uid); return p && l.placements.length < LIMITS.maxWidgets ? { ...l, placements: [...l.placements, { ...p, uid: newUid(p.id), x: p.x + 3, y: p.y + 3, locked: false }] } : l; };
export const reset = (l: Layout, preset: string, ship?: string): Layout => ({ ...presetLayout(preset, ship), name: l.name });
export const align = (l: Layout, uids: string[], axis: 'x' | 'y'): Layout => { const set = l.placements.filter((p) => uids.includes(p.uid) && !p.locked); if (set.length < 2) return l; const ref = set[0]; return { ...l, placements: l.placements.map((p) => (uids.includes(p.uid) && !p.locked ? { ...p, anchor: ref.anchor, [axis]: ref[axis] } : p)) }; };
/** Push overlapping widgets apart (down for top anchors, up for bottom ones) until none overlap, bounded so it always terminates. */
export function resolve(l: Layout, v: Viewport, ctx?: Context): Layout { let cur = l; for (let k = 0; k < 40; k++) { const c = collisions(cur, v, ctx); if (!c.length) break; const [, b] = c[0]; const pb = cur.placements.find((p) => p.uid === b)!; if (pb.locked) { const [a] = c[0]; const pa = cur.placements.find((p) => p.uid === a)!; if (pa.locked) break; cur = nudge(cur, a); } else cur = nudge(cur, b); } return cur; }
const nudge = (l: Layout, uid: string): Layout => ({ ...l, placements: l.placements.map((p) => (p.uid === uid ? { ...p, y: p.y + (p.w >= 0 ? 2 : 0) } : p)) });
// ---- Validation and repair
export function validate(l: Layout, v: Viewport = { w: 1280, h: 720 }): string[] {
	const out: string[] = [], seen = new Set<string>(); if (l.version !== 1) out.push('unknown version'); if (!THEMES.some((t) => t.id === l.theme)) out.push('unknown theme'); if (l.placements.length > LIMITS.maxWidgets) out.push('too many widgets');
	for (const p of l.placements) { if (seen.has(p.uid)) out.push(`duplicate uid ${p.uid}`); seen.add(p.uid); const d = widgetDef(p.id); if (!d) { out.push(`unknown widget ${p.id}`); continue; } if (!d.variants.includes(p.variant)) out.push(`${p.uid}: bad variant`); if (p.scale < LIMITS.minScale || p.scale > LIMITS.maxScale) out.push(`${p.uid}: scale`); if (p.opacity < 0.1 || p.opacity > 1) out.push(`${p.uid}: opacity`); if (!ANCHORS.includes(p.anchor)) out.push(`${p.uid}: anchor`); const r = rectOf(p, v, l), vis = Math.max(0, Math.min(r.x + r.w, v.w) - Math.max(r.x, 0)) * Math.max(0, Math.min(r.y + r.h, v.h) - Math.max(r.y, 0)); if (vis < r.w * r.h * 0.8) out.push(`${p.uid}: off screen`); }
	for (const e of ['speed', 'fuel', 'hull', 'alerts', 'crosshair', 'threat']) if (!l.placements.some((p) => p.id === e)) out.push(`missing essential widget ${e}`);
	return out;
}
/** Bring any layout back to valid: drop unknown widgets, clamp values, pull off-screen widgets on, restore the essentials. */
export function repair(l: Layout, v: Viewport = { w: 1280, h: 720 }): Layout {
	const seen = new Set<string>(); let placements: Placement[] = [];
	for (const p of l.placements.slice(0, LIMITS.maxWidgets)) { const d = widgetDef(p.id); if (!d) continue; let uid = p.uid || p.id; while (seen.has(uid)) uid = newUid(p.id); seen.add(uid); placements.push({ ...place(p.id), ...p, uid, scale: Math.max(LIMITS.minScale, Math.min(LIMITS.maxScale, p.scale || 1)), opacity: Math.max(0.1, Math.min(1, p.opacity || 1)), variant: d.variants.includes(p.variant) ? p.variant : d.variants[0], anchor: ANCHORS.includes(p.anchor) ? p.anchor : 'tl' }); }
	const base: Layout = { ...l, version: 1, theme: THEMES.some((t) => t.id === l.theme) ? l.theme : 'ember', placements, globalScale: Math.max(0.6, Math.min(1.6, l.globalScale || 1)), globalOpacity: Math.max(0.2, Math.min(1, l.globalOpacity || 1)) };
	const home = presetLayout('classic'); for (const e of ['speed', 'fuel', 'hull', 'alerts', 'crosshair', 'threat']) if (!base.placements.some((p) => p.id === e)) base.placements.push(home.placements.find((p) => p.id === e)!);
	const ESS = ['speed', 'fuel', 'hull', 'alerts', 'crosshair', 'threat']; while (base.placements.length > LIMITS.maxWidgets) { const i = base.placements.map((p) => p.id).reverse().findIndex((id) => !ESS.includes(id)); if (i < 0) break; base.placements.splice(base.placements.length - 1 - i, 1); }
	let fixed = base; for (const p of fixed.placements) { const r = rectOf(p, v, fixed), vis = Math.max(0, Math.min(r.x + r.w, v.w) - Math.max(r.x, 0)) * Math.max(0, Math.min(r.y + r.h, v.h) - Math.max(r.y, 0)); if (vis < r.w * r.h * 0.8) fixed = { ...fixed, placements: fixed.placements.map((q) => (q.uid === p.uid ? { ...q, anchor: 'tl' as Anchor, x: 2, y: 2 } : q)) }; }
	return fixed;
}
// ---- Presets
const mk = (name: string, mode: Mode, theme: string, panelStyle: Layout['panelStyle'], list: Placement[]): Layout => ({ version: 1, name, mode, theme, panelStyle, placements: list, globalScale: 1, globalOpacity: 1 });
const P = (id: string, anchor: Anchor, x: number, y: number, o: Partial<Placement> = {}) => place(id, { anchor, x, y, ...o });
const CORE = (): Placement[] => [P('crosshair', 'c', 0, 0), P('navmarker', 'c', 0, 0), P('alerts', 't', 0, 14), P('threat', 't', 0, 20)];
export const PRESET_IDS = ['classic', 'diegetic', 'minimal', 'tactical', 'explorer', 'hauler', 'builder', 'racer'] as const;
/** Presets are written by hand, then nudged apart per flight context at the reference screen so none ship with overlapping widgets. */
export function presetLayout(id: string, shipId?: string): Layout { const raw = presetRaw(id, shipId); let cur = raw; for (const c of CONTEXTS) cur = resolve(cur, { w: 1280, h: 720, safe: 0.02 }, c); return cur; }
function presetRaw(id: string, shipId?: string): Layout {
	switch (id) {
		case 'diegetic': return mk('Diegetic cockpit', 'diegetic', 'ember', 'frame', [...CORE(), P('speed', 'bl', 4, 4, { variant: 'dial' }), P('fuel', 'bl', 14, 4, { variant: 'dial' }), P('hull', 'b', 0, 2, { variant: 'wire', w: 14 }), P('radar', 'b', 0, 9, { variant: 'sphere' }), P('target', 'br', 4, 4, { variant: 'scan' }), P('wire', 'bl', 4, 12), P('heat', 'br', 4, 14), P('comms', 'tl', 3, 3)]);
		case 'minimal': return mk('Minimal', 'minimal', 'ice', 'bare', [...CORE(), P('speed', 'bl', 3, 3, { variant: 'tape' }), P('fuel', 'br', 3, 3, { variant: 'bar' }), P('hull', 'b', 0, 3, { variant: 'bars' })]);
		case 'tactical': return mk('Tactical', 'overlay', 'green', 'frame', [...CORE().filter((q) => q.id !== 'threat'), P('threat', 't', 0, 3), P('arcs', 'c', 0, 0, { w: 34, h: 16, variant: 'arcs', opacity: 0.9 }), P('speed', 'bl', 3, 3), P('fuel', 'bl', 3, 9), P('hull', 'b', 0, 3), P('weapons', 'br', 3, 3, { variant: 'ring' }), P('radar', 'br', 3, 10), P('target', 'tr', 3, 3), P('power', 'bl', 14, 9), P('crewstations', 'l', 3, 0), P('wanted', 'tl', 3, 3), P('comms', 'tl', 3, 8)]);
		case 'explorer': return mk('Explorer', 'overlay', 'ember', 'glass', [...CORE(), P('speed', 'bl', 3, 3), P('altitude', 'bl', 12, 3), P('fuel', 'bl', 3, 9), P('orbitglobe', 'br', 3, 3), P('maneuver', 'br', 3, 18), P('scan', 'tr', 3, 3), P('aids', 'tr', 3, 12), P('route', 'tl', 3, 3), P('objective', 'l', 3, 0), P('compassrose', 'bl', 22, 3), P('hull', 'b', 0, 3)]);
		case 'hauler': return mk('Hauler', 'overlay', 'amber', 'glass', [...CORE(), P('speed', 'bl', 3, 3), P('altitude', 'bl', 12, 3), P('fuel', 'bl', 3, 9), P('cargo', 'bl', 12, 9), P('docking', 'br', 3, 3), P('landing', 'br', 3, 18), P('hull', 'b', 0, 3), P('mission', 'tr', 3, 3), P('resources', 't', 0, 3), P('radar', 'tl', 3, 3, { variant: 'list' })]);
		case 'builder': return mk('Builder and strategist', 'overlay', 'ember', 'frame', [...CORE(), P('resources', 't', 0, 2), P('objective', 't', 0, 8), P('toolbar', 'b', 0, 2), P('orbitglobe', 'br', 3, 12, { variant: 'globe', w: 18, h: 18 }), P('hotbar', 'b', 0, 12), P('speed', 'bl', 3, 3), P('fuel', 'bl', 3, 9), P('hull', 'tl', 3, 3), P('news', 'b', 0, 0)]);
		case 'racer': return mk('Racer', 'overlay', 'magenta', 'bare', [...CORE(), P('speed', 'b', 0, 3, { variant: 'dial', scale: 1.3 }), P('throttle', 'r', 4, 0), P('gforce', 'br', 4, 3), P('compass', 't', 0, 3), P('fuel', 'bl', 3, 3, { variant: 'bar' }), P('hull', 'bl', 3, 8, { variant: 'bars' }), P('radar', 'br', 4, 10, { variant: 'scope' })]);
		default: return mk('Classic holo', 'overlay', 'ember', 'glass', [...CORE(), P('speed', 'bl', 3, 3), P('altitude', 'bl', 12, 3), P('fuel', 'bl', 3, 9), P('hull', 'b', 0, 3), P('throttle', 'l', 3, 0), P('attitude', 'br', 3, 3), P('radar', 'br', 15, 3), P('target', 'tr', 3, 3), P('aids', 'tr', 3, 14), P('compass', 't', 0, 3), P('heat', 'bl', 3, 15), P('comms', 'tl', 3, 3), P('wanted', 'tl', 3, 12), P('maneuver', 'bl', 14, 15)]);
	}
}
// ---- Profiles: one default layout, plus optional per-ship layouts; each layout may adapt by context
export interface HudProfile { version: 1; default: Layout; perShip: Record<string, Layout>; contextRules: boolean; edited: boolean }
export const newProfile = (): HudProfile => ({ version: 1, default: presetLayout('classic'), perShip: {}, contextRules: true, edited: false });
export const layoutFor = (p: HudProfile, shipId: string): Layout => p.perShip[shipId] ?? p.default;
export const hasCustom = (p: HudProfile, shipId: string) => shipId in p.perShip;
export const setShipLayout = (p: HudProfile, shipId: string, l: Layout): HudProfile => ({ ...p, edited: true, perShip: { ...p.perShip, [shipId]: l } });
export const clearShipLayout = (p: HudProfile, shipId: string): HudProfile => { const { [shipId]: _drop, ...rest } = p.perShip; void _drop; return { ...p, perShip: rest }; };
export const setDefault = (p: HudProfile, l: Layout): HudProfile => ({ ...p, edited: true, default: l });
/** Suggested preset for a ship by what it is for, used for "give me a good layout for this ship". */
export const suggestPreset = (career: string, role = ''): string => (/race|rac/.test(career + role) ? 'racer' : career === 'military' || career === 'combat' ? 'tactical' : career === 'exploration' || /survey|science/.test(role) ? 'explorer' : career === 'transport' || career === 'industrial' || /haul|freight|cargo/.test(role) ? 'hauler' : career === 'covert' ? 'minimal' : 'classic');
export function visibleIn(l: Layout, ctx?: Context): Placement[] { return l.placements.filter((p) => p.visible && (!p.contexts || !ctx || p.contexts.includes(ctx)) && (!ctx || contextOk(p.id, ctx))); }
export const contextOk = (id: string, ctx: Context): boolean => { const d = widgetDef(id); return !d || d.contexts === 'all' || d.contexts.includes(ctx); };
/** Which context is the player in? Drives automatic layout changes (landing guidance appears on approach, weapons in a fight, suit gauges on EVA). */
export function contextFrom(s: { inShip: boolean; eva: boolean; docking: boolean; landing: boolean; combat: boolean; cruise: boolean; orbit: boolean; map: boolean }): Context { return s.map ? 'map' : !s.inShip ? (s.eva ? 'eva' : 'walking') : s.combat ? 'combat' : s.docking ? 'docking' : s.landing ? 'landing' : s.cruise ? 'cruise' : s.orbit ? 'orbit' : 'flight'; }
// ---- Immersion: the HUD is part of the ship, so it reacts to what happens to the ship
export interface Fx { glitch: number; flicker: number; shake: number; dim: number; scan: number; static: number; darkIds: string[]; chroma: number; warm: number }
export function immersion(s: { hull: number; power: number; heat: number; emp: number; reduceMotion: boolean; speedFrac: number; theme: Theme }, layout: Layout): Fx {
	const damage = Math.max(0, (0.5 - s.hull) * 2), brown = s.power < 0.4 ? (0.4 - s.power) / 0.4 : 0, rm = s.reduceMotion ? 0 : 1;
	const cut = brown > 0 ? Math.min(3, Math.ceil(brown * 3)) : 0, dark = layout.placements.filter((p) => widgetDef(p.id) && widgetDef(p.id)!.priority > 5 - cut).map((p) => p.uid);
	return { glitch: rm * Math.min(1, damage * 0.8 + s.emp), flicker: rm * s.theme.flicker * (0.2 + damage + brown * 0.6), shake: rm * damage * 0.4, dim: Math.max(0.35, 1 - brown * 0.5 - s.emp * 0.4), scan: s.theme.scan * (1 - 0.5 * s.emp), static: Math.min(1, s.emp), darkIds: dark, chroma: rm * Math.min(1, s.speedFrac * 0.3 + damage * 0.4), warm: Math.min(1, s.heat) };
}
// ---- Import and export (shareable layout codes)
const sum = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
export const exportLayout = (l: Layout): string => { const body = JSON.stringify(l); return `HUD1.${sum(body)}.${typeof btoa === 'function' ? btoa(unescape(encodeURIComponent(body))) : Buffer.from(body).toString('base64')}`; };
export function importLayout(code: string, v: Viewport = { w: 1280, h: 720 }): { layout?: Layout; error?: string } { try { const [tag, check, b64] = code.trim().split('.'); if (tag !== 'HUD1' || !check || !b64) return { error: 'Not a HUD layout code' }; const body = typeof atob === 'function' ? decodeURIComponent(escape(atob(b64))) : Buffer.from(b64, 'base64').toString(); if (sum(body) !== check) return { error: 'Code is damaged' }; const raw = JSON.parse(body) as Layout; if (!raw || !Array.isArray(raw.placements)) return { error: 'Not a layout' }; return { layout: repair(raw, v) }; } catch { return { error: 'Could not read the code' }; } }
/** Summary line for a layout (used in lists). */
export const describe = (l: Layout) => `${l.name}: ${l.placements.filter((p) => p.visible).length} widgets, ${themeById(l.theme).name}, ${l.mode}`;
export const byCategory = (cat: Category) => WIDGETS.filter((w) => w.cat === cat);
