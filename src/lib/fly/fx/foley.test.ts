import { describe, expect, it } from 'vitest';
import { clunk, footstep, hatch, pinkNoise, touchdownSound } from './foley';

const RATE = 16000;
const energy = (a: Float32Array, from: number, to: number) => { let e = 0; for (let i = Math.floor(from * RATE); i < Math.floor(to * RATE) && i < a.length; i++) e += a[i] * a[i]; return e; };
const ok = (a: Float32Array) => { expect(a.every((v) => Number.isFinite(v) && Math.abs(v) <= 1)).toBe(true); expect(Math.abs(a[a.length - 1])).toBe(0); expect(energy(a, 0, a.length / RATE)).toBeGreaterThan(0); };

describe('foley', () => {
	it('makes clean, bounded sounds', () => { for (const a of [footstep(RATE, 'metal', 1), footstep(RATE, 'carpet', 2, true), hatch(RATE, 3), clunk(RATE, 4), touchdownSound(RATE, 1, 5)]) ok(a); });
	it('rings on metal far longer than on concrete or carpet', () => {
		const tail = (f: 'metal' | 'concrete' | 'carpet') => energy(footstep(RATE, f, 7), 0.22, 0.5);
		expect(tail('metal')).toBeGreaterThan(tail('concrete') * 5);
		expect(tail('metal')).toBeGreaterThan(tail('carpet') * 5);
	});
	it('lands harder when you hit harder, and no two steps are the same', () => {
		expect(energy(touchdownSound(RATE, 1, 9), 0, 1)).toBeGreaterThan(energy(touchdownSound(RATE, 0.1, 9), 0, 1) * 2);
		expect(footstep(RATE, 'concrete', 1)).not.toEqual(footstep(RATE, 'concrete', 2));
	});
	it('pink noise has more low end than high', () => {
		const a = pinkNoise(8192, 1); let low = 0, high = 0;
		for (let i = 1; i < a.length; i++) { low += (a[i] + a[i - 1]) ** 2; high += (a[i] - a[i - 1]) ** 2; }
		expect(low).toBeGreaterThan(high * 2);
	});
});
