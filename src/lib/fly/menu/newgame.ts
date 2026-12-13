// src/lib/fly/menu/newgame.ts - new-game flow: callsign, hub, difficulty, hints, controls check, summary. Pure.
export type Difficulty = 'relaxed' | 'standard' | 'hard';
export interface NewGameDraft { callsign: string; hub: string; difficulty: Difficulty; hints: boolean; controlsChecked: boolean }
export const DIFFICULTY: Record<Difficulty, { credits: number; insurance: number; label: string }> = {
	relaxed: { credits: 5000, insurance: 0.9, label: 'Relaxed: more credits, near-full insurance' },
	standard: { credits: 2500, insurance: 0.6, label: 'Standard: the intended game' },
	hard: { credits: 1000, insurance: 0.25, label: 'Hard: thin margins, little insurance' },
};
export const newDraft = (hub = 'mbabane'): NewGameDraft => ({ callsign: '', hub, difficulty: 'standard', hints: true, controlsChecked: false });
/** Callsign: 2-16 chars, letters/digits/space/-/', trimmed, single spaces. */
export function cleanCallsign(raw: string): string { return raw.normalize('NFKC').replace(/[^\p{L}\p{N} '-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16); }
export function validate(d: NewGameDraft, hubs: string[]): string[] {
	const e: string[] = []; const c = cleanCallsign(d.callsign);
	if (c.length < 2) e.push('Callsign needs at least 2 letters or digits.');
	if (!hubs.includes(d.hub)) e.push('Pick a launch hub.');
	if (!(d.difficulty in DIFFICULTY)) e.push('Pick a difficulty.');
	if (!d.controlsChecked) e.push('Run the controls check first.');
	return e;
}
export const canStart = (d: NewGameDraft, hubs: string[]) => validate(d, hubs).length === 0;
export function summary(d: NewGameDraft): string[] { const x = DIFFICULTY[d.difficulty]; return [`Callsign ${cleanCallsign(d.callsign) || '-'}`, `Hub ${d.hub}`, `${x.credits} credits to start`, `Insurance pays ${Math.round(x.insurance * 100)}%`, d.hints ? 'Hints on' : 'Hints off']; }
/** Controls check: every required action must have been pressed once. */
export const REQUIRED_CONTROLS = ['throttle', 'pitch', 'yaw', 'roll', 'map'] as const;
export const controlsDone = (pressed: string[]) => REQUIRED_CONTROLS.every((c) => pressed.includes(c));
