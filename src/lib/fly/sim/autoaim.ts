/** Which ship the guns and missiles go for when the pilot just presses fire: the one selected, else the nearest hostile, else whatever is dead ahead. */
import type { Contact } from './contacts';

export const AIM_RANGE = 6000;
const range = (c: Contact) => Math.hypot(...c.pos);

export function pickTarget(contacts: Contact[], selected: string, nose: [number, number, number], on = true): Contact | undefined {
	const live = contacts.filter((c) => c.hull > 0 && range(c) < AIM_RANGE);
	const off = (c: Contact) => Math.acos(Math.max(-1, Math.min(1, (c.pos[0] * nose[0] + c.pos[1] * nose[1] + c.pos[2] * nose[2]) / (range(c) || 1))));
	if (!on) return live.filter((c) => off(c) < Math.atan2(40, range(c)) + 0.012).sort((a, b) => range(a) - range(b))[0];
	const chosen = live.find((c) => c.id === selected);
	if (chosen) return chosen;
	const hostile = live.filter((c) => c.hostile).sort((a, b) => range(a) - range(b))[0];
	if (hostile) return hostile;
	return live.filter((c) => off(c) < 0.2).sort((a, b) => off(a) - off(b))[0];
}

let enabled = (() => { try { return localStorage.getItem('fly.autoaim') !== 'off'; } catch { return true; } })();
export const autoAimOn = () => enabled;
export function setAutoAim(on: boolean): void { enabled = on; try { localStorage.setItem('fly.autoaim', on ? 'on' : 'off'); } catch { /* kept for now only */ } }
