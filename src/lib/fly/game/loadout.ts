// src/lib/fly/game/loadout.ts - what you hold on foot, chosen from a radial wheel (hold Tab, or hold L1 on a pad; aim at a slot; let go).
// Pure, so the slot picking is unit-tested. Empty slots are kept so the wheel keeps its shape as items are added.
import { ARMS } from './arsenal';
export type HeldId = 'hands' | 'torch' | 'lantern' | (typeof ARMS)[number]['id'];
export interface WheelItem { id: HeldId | null; name: string; icon: string; blurb: string }

export const WHEEL: readonly WheelItem[] = [
	{ id: 'hands', name: 'Hands', icon: '✋', blurb: 'Nothing in your hands' },
	{ id: 'torch', name: 'Torch', icon: '🔦', blurb: 'A beam from your hand: light what you look at' },
	{ id: 'lantern', name: 'Lantern', icon: '🏮', blurb: 'A soft light all around you' },
	...ARMS.map((a): WheelItem => ({ id: a.id, name: a.name, icon: a.icon, blurb: a.blurb })),
	{ id: null, name: 'Empty', icon: '＋', blurb: 'No item here yet' },
];

/** The slot a direction points at. Slot 0 is at the top, then clockwise. dx right, dy down (screen axes). Inside the dead zone nothing is chosen (-1). */
export function wheelSlot(dx: number, dy: number, slots = WHEEL.length, dead = 0.18, mag = Math.hypot(dx, dy)): number {
	if (mag < dead) return -1;
	let a = Math.atan2(dx, -dy); if (a < 0) a += Math.PI * 2; // 0 = up, clockwise
	return Math.floor((a + Math.PI / slots) / ((Math.PI * 2) / slots)) % slots;
}

/** The mouse picks by where the pointer is from the screen centre, as a fraction of the wheel's radius. */
export function wheelSlotFromPointer(px: number, py: number, cx: number, cy: number, radius: number, slots = WHEEL.length): number {
	const dx = (px - cx) / radius, dy = (py - cy) / radius;
	return wheelSlot(dx, dy, slots, 0.18, Math.hypot(dx, dy));
}

export const itemAt = (slot: number): WheelItem | null => (slot >= 0 && slot < WHEEL.length ? WHEEL[slot]! : null);
