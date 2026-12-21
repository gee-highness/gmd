import { describe, expect, it } from 'vitest';
import { pickTarget } from './autoaim';
import type { Contact } from './contacts';

const c = (id: string, pos: [number, number, number], hostile = false): Contact => ({ id, ship: { name: id } as never, pos, vel: [0, 0, 0], heat: 0, power: 0, hostile, hull: 1, lock: 0, locked: false });
const nose: [number, number, number] = [0, 0, 1];

describe('auto-aim', () => {
	const ships = [c('far-hostile', [0, 0, 5000], true), c('near-hostile', [900, 0, 100], true), c('trader', [0, 10, 800])];
	it('takes the selected ship first', () => expect(pickTarget(ships, 'trader', nose)?.id).toBe('trader'));
	it('then the nearest hostile, wherever it is', () => expect(pickTarget(ships, '', nose)?.id).toBe('near-hostile'));
	it('never picks a peaceful ship by itself unless it is dead ahead', () => {
		expect(pickTarget([c('trader', [3000, 0, 100])], '', nose)).toBeUndefined();
		expect(pickTarget([c('trader', [0, 0, 800])], '', nose)?.id).toBe('trader');
	});
	it('ignores ships out of range or already destroyed', () => {
		expect(pickTarget([c('gone', [0, 0, 100], true)].map((x) => ({ ...x, hull: 0 })), '', nose)).toBeUndefined();
		expect(pickTarget([c('far', [0, 0, 9000], true)], '', nose)).toBeUndefined();
	});
	it('off: only what the nose points at', () => expect(pickTarget(ships, '', nose, false)?.id).toBe('trader'));
});
