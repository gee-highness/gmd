import { describe, expect, it } from 'vitest';
import { delta, marker, tape, wrap360 } from './compass';
describe('compass', () => {
	it('wraps and diffs', () => { expect(wrap360(-10)).toBe(350); expect(delta(350, 10)).toBe(20); expect(delta(10, 350)).toBe(-20); });
	it('tape crosses north with labels', () => { const t = tape(2, 40, 5); expect(t.find((k) => k.deg === 0)?.label).toBe('N'); expect(t.every((k) => Math.abs(k.x) <= 1.0001)).toBe(true); expect(t.find((k) => k.deg === 0)!.x).toBeLessThan(0); });
	it('marker pins to edge', () => { expect(marker(0, 10).off).toBeNull(); expect(marker(0, 90)).toEqual({ x: 1, off: 'right' }); expect(marker(0, 270).off).toBe('left'); });
	it('bad input', () => { expect(tape(NaN)).toEqual([]); });
});
