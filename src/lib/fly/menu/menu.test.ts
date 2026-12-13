import { describe, expect, it } from 'vitest';
import { DEFAULTS, THEMES, applyTier, contrast, loadSettings, sanitize, saveSettings, themeOf } from './settings';
import { SLOT_IDS, autosaveDue, deleteSlot, exportSlot, importSave, listSlots, parseSave, readSlot, writeSlot } from './saveslots';
import { URLS, back, canBack, canGo, current, escape, fromUrl, go, reset, start } from './screens';
const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), m }; };

describe('settings', () => {
	it('sanitize accepts garbage and returns valid defaults', () => { for (const x of [null, undefined, 5, 'x', [], {}, { graphics: 7 }, { audio: { master: 'loud' } }]) expect(sanitize(x)).toEqual(DEFAULTS); });
	it('clamps values and rejects unknown enums', () => { const s = sanitize({ audio: { master: 9, sfx: -1 }, graphics: { tier: 'insane', renderScale: 0 }, interface: { theme: 'neon', textScale: 5 }, language: 'EN!!' }); expect(s.audio.master).toBe(1); expect(s.audio.sfx).toBe(0); expect(s.graphics.tier).toBe('medium'); expect(s.graphics.renderScale).toBe(0.5); expect(s.interface.theme).toBe('emberglass'); expect(s.interface.textScale).toBe(1.6); expect(s.language).toBe('en'); });
	it('keeps valid input and high contrast forces its theme', () => { const s = sanitize({ interface: { theme: 'aurora' }, language: 'fr-FR', accessibility: { highContrast: true } }); expect(s.language).toBe('fr-FR'); expect(s.interface.theme).toBe('high-contrast'); expect(themeOf(s).text).toBe('#ffffff'); });
	it('tier presets change graphics only', () => { const s = applyTier(DEFAULTS, 'low'); expect(s.graphics.shadows).toBe(false); expect(s.audio).toEqual(DEFAULTS.audio); expect(applyTier(DEFAULTS, 'ultra').graphics.fpsCap).toBe(0); });
	it('every theme has readable text (WCAG AA 4.5:1) and distinct warn/ok', () => { for (const [k, t] of Object.entries(THEMES)) { expect(contrast(t.text, t.bg), k).toBeGreaterThanOrEqual(4.5); expect(contrast(t.text, t.panel), k).toBeGreaterThanOrEqual(4.5); expect(t.warn).not.toBe(t.ok); } expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 0); });
	it('persists, survives corrupt JSON and failing storage', () => { const st = mem(); expect(saveSettings(st, DEFAULTS)).toBe(true); expect(loadSettings(st)).toEqual(DEFAULTS); st.setItem('fly.settings.v1', '{bad'); expect(loadSettings(st)).toEqual(DEFAULTS); expect(saveSettings({ setItem: () => { throw new Error('full'); } }, DEFAULTS)).toBe(false); });
});

describe('save slots', () => {
	it('writes, lists, reads and deletes', () => { const st = mem(); const w = writeSlot(st, 's1', 'My run', { credits: 5 }, 'Moon orbit', 1000); expect(w.ok).toBe(true); const l = listSlots(st); expect(l.length).toBe(SLOT_IDS.length); expect(l.find((x) => x.id === 's1')?.meta?.summary).toBe('Moon orbit'); const r = readSlot(st, 's1'); expect(r.ok && r.file.data).toEqual({ credits: 5 }); deleteSlot(st, 's1'); expect(readSlot(st, 's1').ok).toBe(false); });
	it('rejects unknown slot ids and tags auto', () => { expect(writeSlot(mem(), '../etc', 'x', {}, '').ok).toBe(false); const w = writeSlot(mem(), 'auto', 'a', {}, ''); expect(w.ok && w.meta.kind).toBe('auto'); });
	it('detects damage and restores from the backup', () => { const st = mem(); writeSlot(st, 's2', 'a', { v: 1 }, ''); writeSlot(st, 's2', 'a', { v: 2 }, ''); st.m.set('fly.slot.s2', st.m.get('fly.slot.s2')!.replace('"v":2', '"v":3')); const r = readSlot(st, 's2'); expect(r.ok && r.restored).toBe(true); expect(r.ok && r.file.data).toEqual({ v: 1 }); st.m.set('fly.slot.s2', '{'); st.m.delete('fly.slot.s2.bak'); const bad = readSlot(st, 's2'); expect(!bad.ok && bad.error).toMatch(/damaged/); });
	it('export then import round-trips; foreign and tampered files are refused', () => { const a = mem(), b = mem(); writeSlot(a, 's3', 'Trip', { x: [1, 2] }, 'sum', 5); const e = exportSlot(a, 's3')!; expect(e.name).toMatch(/\.save$/); const i = importSave(b, e.text); expect(i.ok).toBe(true); expect(readSlot(b, 's3').ok).toBe(true); expect(importSave(b, '{"hello":1}').ok).toBe(false); expect(importSave(b, 'nope').ok).toBe(false); expect(importSave(b, e.text.replace('[1,2]', '[1,9]')).ok).toBe(false); expect(importSave(b, 'x'.repeat(6_000_000)).ok).toBe(false); expect(parseSave(null).ok).toBe(false); });
	it('autosave interval', () => { expect(autosaveDue(0, 299_000, 5)).toBe(false); expect(autosaveDue(0, 300_000, 5)).toBe(true); });
});

describe('screen navigation', () => {
	it('walks forward and back, refuses illegal jumps', () => { let n = start(); expect(canGo(n, 'settings')).toBe(false); n = go(n, 'home'); n = go(n, 'settings'); expect(current(n)).toBe('settings'); expect(current(go(n, 'crash'))).toBe('settings'); n = back(n); expect(current(n)).toBe('home'); expect(canBack(n)).toBe(true); expect(canBack(start())).toBe(false); expect(back(start()).stack).toEqual(['boot']); });
	it('revisiting a screen pops to it instead of growing', () => { let n = go(go(go(start(), 'home'), 'settings'), 'home'); expect(n.stack).toEqual(['boot', 'home']); for (let i = 0; i < 40; i++) { n = go(n, 'hub'); n = go(n, 'map'); n = go(n, 'hub'); } expect(n.stack.length).toBeLessThanOrEqual(12); });
	it('Escape: flight pauses, pause resumes, elsewhere backs out', () => { let n = reset('flight'); n = escape(n); expect(current(n)).toBe('pause'); n = escape(n); expect(current(n)).toBe('flight'); expect(current(escape(go(go(start(), 'home'), 'about')))).toBe('home'); });
	it('every screen has a URL and reachable edges; URLs parse back', () => { for (const k of Object.keys(URLS)) expect(URLS[k as keyof typeof URLS]).toMatch(/^\/fly/); expect(fromUrl('?screen=load')).toBe('load'); expect(fromUrl('?screen=bogus')).toBe('boot'); expect(fromUrl('?mode=space')).toBe('flight'); expect(fromUrl('')).toBe('boot'); });
});

import { gfx } from './settings';
describe('gfx helper', () => { it('uses defaults without storage and clamps pixel ratio', () => { const g = gfx(3, 2); expect(g.pr).toBe(2); expect(g.shadows).toBe(true); expect(gfx(0.1).pr).toBe(0.4); }); });
