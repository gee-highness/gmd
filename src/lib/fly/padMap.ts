// src/lib/fly/padMap.ts
// The ship's gamepad layout, in the spirit of Star Citizen's pad scheme and GTA's flight controls:
//   right stick = aim the nose (pitch and yaw), left stick = roll (X) and throttle trim (Y),
//   R2 = accelerate, L2 = brake/reverse (like driving), R1 = fire, L1 = hold for the second layer.
// Pure: it turns a pad frame into stick commands and the keyboard keys the existing flight code already understands.
import type { Control, PadState } from '../input/gamepad';

export interface PadSticks { pitch: number; yaw: number; roll: number; trim: number; accel: number }

/** Analogue commands, each -1..1 (pitch + = nose down as the keyboard S/W path expects: W = +1). */
export function padSticks(p: PadState): PadSticks {
	/* left stick steers (yaw and pitch; hold L3 and it rolls instead), right stick looks around (the flight scene reads it), R2 thrust, L2 reverse */
	return { pitch: -p.ly, yaw: -p.lx, roll: (p.down.l1 ? 1 : 0) - (p.down.r1 ? 1 : 0), trim: 0, accel: p.r2 - p.l2 };
}

/** What each button sends as a key, plain and with L1 held. */
export const PAD_KEYS: Partial<Record<Control, { plain?: string; shift?: string }>> = {
	cross: { plain: 'f', shift: 'e' }, // FIRE · (L1) get in / board
	circle: { plain: 'g' }, // autopilot
	square: { plain: 'l', shift: '-' }, // land assist · (L1) sit / stand
	triangle: { plain: 'v', shift: 'o' }, // seat / outside view · (L1) step out of the ship
	up: { plain: 't', shift: '1' }, // target the nearest ship · (L1) radar ping
	down: { plain: 'b', shift: '3' }, // hold: drive mode SCM/NAV · (L1) vent
	left: { plain: ',', shift: 'n' }, // time warp down · (L1) maneuver node
	right: { plain: '.', shift: 'm' }, // time warp up · (L1) run the node
	l3: { shift: '/' }, // (plain: reload, handled in the flight scene) · (L1) match velocity
	r3: { shift: '\\' }, // (plain: switch gun, handled in the flight scene) · (L1) speed limiter
	share: { plain: 'Tab' }, // map
	touchpad: { plain: 'j', shift: 'z' }, // quantum jump · (L1) full power
	options: { plain: 'Escape' }, // pause
};

/** The key a newly pressed/released button stands for given whether L1 is held. */
export function padKeyFor(c: Control, l1: boolean): string | null { const m = PAD_KEYS[c]; return m ? (l1 ? m.shift ?? null : m.plain ?? null) : null; }

/** On-screen cheat sheet for the pad. */
export const PAD_HELP = 'Left stick steer · L1/R1 roll · right stick look around · R2 thrust · L2 reverse · ✕ fire · R3 switch gun · L3 reload · ○ autopilot · □ land · △ view · D-pad up target, down drive mode, left/right time warp · Share map · touchpad jump · hold L1 for: ✕ board · □ sit/stand · △ step out · R1 hail';
