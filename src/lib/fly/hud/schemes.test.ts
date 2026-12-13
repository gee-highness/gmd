import { describe, expect, it } from 'vitest';
import * as S from './schemes';
describe('bindings', () => {
	it('every scheme binds every action', () => { for (const sc of ['kbm', 'gamepad', 'touch'] as S.Scheme[]) for (const a of S.ACTIONS) expect(S.DEFAULT_BINDINGS[sc][a], `${sc}/${a}`).toBeTruthy(); });
	it('defaults have no key clashes', () => { for (const sc of ['kbm', 'gamepad', 'touch'] as S.Scheme[]) expect(S.conflicts(S.newBindings(sc)), sc).toEqual([]); });
	it('remap clears the displaced action', () => { const r = S.remap(S.newBindings('kbm'), 'fire', 'G'); expect(r.displaced).toEqual(['autopilot']); expect(S.bindingFor(r.bindings, 'fire')).toBe('G'); expect(S.bindingFor(r.bindings, 'autopilot')).toBe(''); expect(S.conflicts(r.bindings)).toEqual([]); });
});
describe('stick', () => {
	const b = { deadzone: 0.15, sensitivity: 1 };
	it('ignores drift', () => { expect(S.stick(0.1, b)).toBe(0); expect(S.stick(-0.14, b)).toBe(0); });
	it('is monotonic and signed, reaching full deflection', () => { let prev = 0; for (let v = 0.2; v <= 1; v += 0.1) { const x = S.stick(v, b); expect(x).toBeGreaterThanOrEqual(prev); prev = x; } expect(S.stick(1, b)).toBeCloseTo(1); expect(S.stick(-1, b)).toBeCloseTo(-1); });
	it('never exceeds 1 at high sensitivity', () => { expect(S.stick(1, { deadzone: 0.1, sensitivity: 2 })).toBeLessThanOrEqual(1); });
});
describe('radial', () => {
	it('slots map to compass directions', () => { expect(S.radialSlot(8, 0, -100, 20, 100)).toBe(0); expect(S.radialSlot(8, 100, 0, 20, 100)).toBe(2); expect(S.radialSlot(8, 0, 100, 20, 100)).toBe(4); expect(S.radialSlot(8, -100, 0, 20, 100)).toBe(6); });
	it('centre and far away select nothing', () => { expect(S.radialSlot(8, 3, 3, 20, 100)).toBe(-1); expect(S.radialSlot(8, 900, 0, 20, 100)).toBe(-1); });
	it('item positions round-trip to their slot', () => { for (let i = 0; i < 8; i++) { const p = S.radialPos(8, i, 100); expect(S.radialSlot(8, p.x, p.y, 20, 100)).toBe(i); } });
});
describe('touch layout', () => {
	for (const [w, h] of [[844, 390], [667, 375], [1280, 720], [2400, 1080]]) it(`valid at ${w}x${h}`, () => { expect(S.touchProblems(S.touchLayout(w, h), w, h)).toEqual([]); expect(S.touchProblems(S.touchLayout(w, h, true), w, h)).toEqual([]); });
	it('left-handed mirrors', () => { const a = S.touchLayout(844, 390).find((z) => z.id === 'fire')!, b = S.touchLayout(844, 390, true).find((z) => z.id === 'fire')!; expect(a.x + b.x + a.w).toBeCloseTo(844); });
	it('flags tiny targets', () => { expect(S.touchProblems([{ id: 'x', action: 'fire', x: 0, y: 0, w: 20, h: 20 }], 800, 400)).toContain('x below 44px'); });
});
describe('haptics', () => { it('respects the setting', () => { expect(S.haptic('crash', { vibration: false })).toEqual([]); expect(S.haptic('crash', { vibration: true }).length).toBeGreaterThan(0); expect(S.haptic('unknown', { vibration: true })).toEqual([]); }); });
