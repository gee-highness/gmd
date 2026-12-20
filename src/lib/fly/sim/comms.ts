// Radar ping and ship-to-ship comms. A ping lights up every contact your scanner reaches; a hail gets an answer after the light delay.
import type { Contact } from './contacts';
export const PING_SECONDS = 8, PING_COOLDOWN = 15;
export const pingRange = (scannerSlots: number) => 20_000 * Math.max(1, scannerSlots);
const d = (c: Contact) => Math.hypot(...c.pos);
export const ping = (contacts: Contact[], scannerSlots: number) => contacts.filter((c) => c.hull > 0 && d(c) <= pingRange(scannerSlots)).sort((a, b) => d(a) - d(b));
export const lightDelay = (metres: number) => metres / 299_792_458;
const FRIENDLY = ['Copy, pilot. Clear skies.', 'Reading you. Watch the debris lane.', 'Good to hear a voice out here.', 'Heading to port. Safe flying.'];
const HOSTILE = ['Heave to and dump your hold.', 'You picked the wrong lane.', 'No reply needed. Just run.'];
/** The nearest living contact answers; hostility and a stable per-ship seed pick the line. */
export function hail(contacts: Contact[], selected: string | null): { from: string; text: string; delay: number } | null {
	const live = contacts.filter((c) => c.hull > 0), c = live.find((x) => x.id === selected) ?? live.sort((a, b) => d(a) - d(b))[0];
	if (!c || d(c) > 1_000_000) return null;
	const lines = c.hostile ? HOSTILE : FRIENDLY, seed = [...c.id].reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7) >>> 0;
	return { from: c.ship.name, text: lines[seed % lines.length], delay: lightDelay(d(c)) };
}
