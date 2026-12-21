import { describe, expect, it } from 'vitest';
import { WHEEL, itemAt, wheelSlot, wheelSlotFromPointer } from './loadout';
describe('the item wheel', () => {
	it('picks the slot a direction points at, slot 0 on top, going clockwise', () => {
		expect(wheelSlot(0, -1)).toBe(0); /* up */
		expect(wheelSlot(1, 0)).toBe(3); /* right: 90 degrees is the fourth slot (slots are centred on 0, 30, 60 degrees ...) */
		expect(wheelSlot(0, 1)).toBe(6); /* down */
		expect(wheelSlot(-1, 0)).toBe(9); /* left */
	});
	it('chooses nothing inside the dead zone', () => { expect(wheelSlot(0.05, -0.05)).toBe(-1); });
	it('works from a pointer position and finds the items', () => {
		expect(wheelSlotFromPointer(500, 200, 500, 500, 200)).toBe(0);
		expect(itemAt(wheelSlotFromPointer(500, 200, 500, 500, 200))?.id).toBe('hands');
		expect(itemAt(1)?.id).toBe('torch'); expect(itemAt(99)).toBeNull(); expect(WHEEL.length).toBe(12);
	});
});
