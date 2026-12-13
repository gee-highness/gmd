import { describe, expect, it } from 'vitest';
import { arcPath, polar, speedText, sweepAt, ticks, toneOf } from './arc';
describe('arc gauge helpers', () => {
	it('polar: 0 deg is +x, 90 deg is down (SVG y)', () => { const p = polar(10, 10, 5, 0), q = polar(10, 10, 5, 90); expect(p.x).toBeCloseTo(15); expect(p.y).toBeCloseTo(10); expect(q.x).toBeCloseTo(10); expect(q.y).toBeCloseTo(15); });
	it('arcPath sets large-arc and direction flags', () => { expect(arcPath(0, 0, 10, 0, 90)).toMatch(/A 10 10 0 0 1 /); expect(arcPath(0, 0, 10, 0, 270)).toMatch(/A 10 10 0 1 1 /); expect(arcPath(0, 0, 10, 90, 0)).toMatch(/A 10 10 0 0 0 /); expect(arcPath(0, 0, 10, 0, 90).startsWith('M 10.00 0.00')).toBe(true); });
	it('sweepAt clamps and survives NaN', () => { expect(sweepAt(0.5, 0, 100)).toBe(50); expect(sweepAt(2, 0, 100)).toBe(100); expect(sweepAt(-1, 10, 100)).toBe(10); expect(sweepAt(NaN, 10, 100)).toBe(10); });
	it('tone: low fuel warns then goes critical; high heat warns then goes critical; healthy is ok', () => { expect(toneOf(0.9, true)).toBe('ok'); expect(toneOf(0.25, true)).toBe('warn'); expect(toneOf(0.05, true)).toBe('crit'); expect(toneOf(0.5, false)).toBe('ok'); expect(toneOf(0.8, false)).toBe('warn'); expect(toneOf(0.95, false)).toBe('crit'); expect(toneOf(NaN, true)).toBe('crit'); });
	it('ticks: n+1 ticks, majors every 5th and longer', () => { const t = ticks(0, 0, 50, 0, 100, 10); expect(t.length).toBe(11); expect(t.filter((x) => x.major).length).toBe(3); const maj = t[0], min = t[1]; expect(Math.hypot(maj.a.x - maj.b.x, maj.a.y - maj.b.y)).toBeGreaterThan(Math.hypot(min.a.x - min.b.x, min.a.y - min.b.y)); });
	it('speedText switches to km/s', () => { expect(speedText(7.5)).toEqual({ v: '7.5', u: 'm/s' }); expect(speedText(7200)).toEqual({ v: '7200', u: 'm/s' }); expect(speedText(44800)).toEqual({ v: '44.80', u: 'km/s' }); expect(speedText(NaN).v).toBe('—'); });
});
