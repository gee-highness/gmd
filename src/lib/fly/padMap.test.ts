import { describe, expect, it } from 'vitest';
import { padKeyFor, padSticks, PAD_KEYS } from './padMap';
import type { PadState } from '../input/gamepad';
const pad = (o: Partial<PadState>) => ({ lx: 0, ly: 0, rx: 0, ry: 0, l2: 0, r2: 0, down: {}, ...o }) as PadState;
describe('pad layout', () => {
	it('left stick steers (up pitches, left yaws, L1/R1 roll), R2 thrusts, L2 reverses', () => {
		const s = padSticks(pad({ ly: -1, lx: -0.5, r2: 1, l2: 0.25 }));
		expect(s.pitch).toBe(1); expect(s.yaw).toBe(0.5); expect(s.roll).toBe(0); expect(s.accel).toBe(0.75);
		expect(padSticks(pad({ down: { l1: true } as PadState['down'] })).roll).toBe(1); expect(padSticks(pad({ down: { r1: true } as PadState['down'] })).roll).toBe(-1);
	});
	it('L1 switches to the second layer and every layer-two key differs from its first', () => {
		for (const [c, m] of Object.entries(PAD_KEYS)) if (m?.shift) expect(m.shift).not.toBe(m.plain);
		expect(padKeyFor('cross', false)).toBe('f'); expect(padKeyFor('cross', true)).toBe('e'); expect(padKeyFor('down', false)).toBe('b'); expect(padKeyFor('l2', false)).toBeNull();
	});
});
