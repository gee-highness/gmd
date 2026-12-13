import { describe, expect, it } from 'vitest';
import { bus, fixedSteps, rng, STEP } from './rng';
describe('core', () => {
	it('same seed, same stream; different seed differs', () => { const a = rng(7), b = rng(7), c = rng(8); const xs = [a.next(), a.next(), a.next()]; expect(xs).toEqual([b.next(), b.next(), b.next()]); expect(c.next()).not.toBe(xs[0]); xs.forEach((x) => { expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThan(1); }); });
	it('int and pick stay in range', () => { const r = rng(1); for (let i = 0; i < 500; i++) { expect(r.int(5)).toBeLessThan(5); expect(['a', 'b']).toContain(r.pick(['a', 'b'])); } });
	it('fixed steps are whole and carry the remainder', () => { let n = 0; const left = fixedSteps(0, STEP * 3.5, () => n++); expect(n).toBe(3); expect(left).toBeCloseTo(STEP * 0.5, 9); });
	it('a huge frame is capped', () => { let n = 0; expect(fixedSteps(0, 100, () => n++, 10)).toBe(0); expect(n).toBe(10); });
	it('bus delivers and unsubscribes', () => { const b = bus<{ hit: number }>(); const got: number[] = []; const off = b.on('hit', (v) => got.push(v)); b.emit('hit', 1); off(); b.emit('hit', 2); expect(got).toEqual([1]); });
});
