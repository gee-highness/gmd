// Time spent travelling counts: every whole game day that passes in flight moves markets and cools the law's attention.
import { catchUp } from './economy';
import { coolDown } from './factions';
import type { Save } from './career';

/** Add `days` of travel to a save. Returns true when the change is worth writing to disk (a new day started). */
export function passTime(s: Save, days: number): boolean {
	if (!(days > 0) || !Number.isFinite(days)) return false;
	const d = Math.min(3650, days), before = Math.floor(s.day);
	s.day += d;
	for (const m of Object.values(s.markets)) catchUp(m, d * 24); // catchUp counts real hours, and one hour is one game day
	coolDown(s.wanted, d * 0.2);
	return Math.floor(s.day) > before;
}
