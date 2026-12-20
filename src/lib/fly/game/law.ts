// The wanted level: patrols come for you, and you can pay up, or get away and let it cool.
import { coolDown, stars, type Wanted } from './factions';

export const fineFor = (w: Wanted) => Math.round(stars(w) * stars(w) * 600 + w.heat * 400);
export const patrolsFor = (w: Wanted) => Math.min(3, Math.ceil(stars(w) / 2));
/** Metres beyond which a patrol has lost you. */
export const LOSE_M = 30_000;

export function payFine(w: Wanted, credits: number): { credits: number; paid: number; error?: string } {
	const fine = fineFor(w);
	if (w.heat <= 0) return { credits, paid: 0, error: 'You are not wanted' };
	if (credits < fine) return { credits, paid: 0, error: `The fine is ${fine} cr` };
	w.heat = 0; return { credits: credits - fine, paid: fine };
}
/** Out of every patrol's sight, the heat goes down: one star in about a minute and a half. */
export function escape(w: Wanted, nearest: number, dt: number): boolean {
	if (w.heat <= 0 || nearest < LOSE_M) return false;
	const before = stars(w); coolDown(w, dt / 90, true); return stars(w) < before;
}
