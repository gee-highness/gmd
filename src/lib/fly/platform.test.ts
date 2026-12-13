import { describe, expect, it, vi } from 'vitest';
import { readErrors, recordError, installErrorLog, exportErrors } from './errorlog';
import { Profiler } from './profiler';
import { checkForUpdate, DEFAULT_UPDATE, newer } from './updater';
import { clearSlot, listSlots, readSlot, writeSlot } from './game/slots';
import { newSave, migrate } from './game/career';
import { exportSave, importSave } from './game/savefile';
const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), m }; };
describe('error log', () => {
	it('records, guards floods, caps at 50, exports', () => { const st = mem(); recordError(st, new Error('boom'), 'x', 1000); recordError(st, new Error('boom'), 'x', 1200); expect(readErrors(st)).toHaveLength(1); for (let i = 0; i < 80; i++) recordError(st, new Error('e' + i), 'x', 5000 + i * 2000); expect(readErrors(st)).toHaveLength(50); expect(exportErrors(st)).toContain('e79'); });
	it('hooks window events and uninstalls', () => { const st = mem(), h: Record<string, (e: unknown) => void> = {}; const w = { addEventListener: (n: string, f: (e: unknown) => void) => { h[n] = f; }, removeEventListener: (n: string) => { delete h[n]; } } as never; const off = installErrorLog(st, w); h.error({ error: new Error('x1') }); h.unhandledrejection({ reason: 'nope' }); expect(readErrors(st).map((e) => e.msg)).toEqual(['x1', 'nope']); off(); expect(h.error).toBeUndefined(); });
});
describe('profiler', () => { it('reports fps, p95 and slowest system', () => { let t = 0; const p = new Profiler(() => t); p.time('a', () => { t += 2; }); p.time('b', () => { t += 8; }); for (let i = 0; i < 100; i++) p.frame(10); p.frame(40); const r = p.report(); expect(r.systems[0].name).toBe('b'); expect(r.fps).toBeGreaterThan(90); expect(r.fps).toBeLessThan(100); expect(r.p95Ms).toBe(10); }); });
describe('updater', () => {
	it('is off by default and makes no request', async () => { const f = vi.fn(); expect(await checkForUpdate(DEFAULT_UPDATE, '1.0.0', f as never)).toBeNull(); expect(f).not.toHaveBeenCalled(); });
	it('compares versions and reports newer only', async () => { expect(newer('1.2.0', '1.1.9')).toBe(true); expect(newer('1.0.0', '1.0.0')).toBe(false); const f = (async () => ({ json: async () => ({ version: '2.0.0' }) })) as never; expect(await checkForUpdate({ enabled: true, url: 'u' }, '1.0.0', f)).toBe('2.0.0'); });
});
describe('slots and save fuzz', () => {
	it('slots are independent, back up the previous save and recover from corruption', () => { const st = mem(), a = newSave(1); a.credits = 111; writeSlot(st, 'a', a); const b2 = newSave(2); b2.credits = 222; writeSlot(st, 'a', b2); expect(readSlot(st, 'a')?.save.credits).toBe(222); st.setItem('fly.slot.a', '{not json'); const r = readSlot(st, 'a'); expect(r?.fromBackup).toBe(true); expect(r?.save.credits).toBe(111); expect(listSlots(st)[1].empty).toBe(true); clearSlot(st, 'a'); expect(readSlot(st, 'a')).toBeNull(); });
	it('fuzz: garbage never throws and never yields a broken save', () => { const junk: unknown[] = [null, 1, 'x', [], {}, { version: 'a' }, { version: 99 }, { version: 2, credits: -5 }, { version: 2, credits: NaN, hangar: 5 }, { version: 2, hangar: { owned: [], selected: 'ghost' } }]; for (const j of junk) { const s = migrate(j); if (s) { expect(Number.isFinite(s.credits)).toBe(true); expect(s.hangar.owned).toContain(s.hangar.selected); } } let seed = 5; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32; const good = exportSave(newSave(1)); for (let i = 0; i < 300; i++) { const cut = Math.floor(rnd() * good.length), pos = Math.floor(rnd() * good.length); const t = i % 2 ? good.slice(0, cut) : good.slice(0, pos) + String.fromCharCode(33 + Math.floor(rnd() * 90)) + good.slice(pos + 1); expect(() => importSave(t)).not.toThrow(); const r = importSave(t); if (r.save) expect(Number.isFinite(r.save.credits)).toBe(true); } });
});
