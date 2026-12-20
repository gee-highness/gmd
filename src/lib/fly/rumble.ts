// src/lib/fly/rumble.ts - controller vibration for the game: a faint engine hum while you thrust, a kick when you fire,
// a thump for every hit on the hull and a long heavy shake when the ship is lost. Does nothing without a pad that can rumble.
import { padHub } from '@/lib/input/hub';

const KEY = 'fly.rumble';
/** Player switch (Controls panel). Default on. */
export const rumbleOn = (): boolean => { try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; } };
export const setRumbleOn = (on: boolean) => { try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* private mode */ } };
/** True when the connected pad reports a rumble motor to the browser. */
export const rumbleSupported = (): boolean => { const r = padHub.rawPad(); return !!(r && (r.vibrationActuator || (r.hapticActuators && r.hapticActuators.length))); };

let humAt = 0, lastHull = -1, heavyUntil = 0;
const now = () => (typeof performance !== 'undefined' ? performance.now() : 0);
function play(strong: number, weak: number, ms: number) { if (rumbleOn()) padHub.rumble({ strong, weak, ms }); }

/** Call every frame with how hard the engines are working, 0..1 (and a little extra for speed). Throttled to ~10 per second. */
export function hum(thrust: number, speed01 = 0) {
	const t = now(); if (t < humAt || t < heavyUntil) return; humAt = t + 100;
	const k = Math.min(1, Math.abs(thrust)); if (k < 0.04 && speed01 < 0.05) return;
	/* normal flight is nearly still: 100 times fainter than before; turbulence, hits and shots are what you feel */
	play(0.0005 + 0.0022 * k, 0.0003 + 0.001 * k + 0.0008 * Math.min(1, speed01), 150);
}
/** Rough air: 0 smooth .. 1 violent (dynamic pressure, shock-wave buffeting, hard manoeuvres). Rumbles in proportion, with a flutter. */
export function turbulence(k: number) {
	const t = now(); if (t < humAt || t < heavyUntil || k < 0.04) return; humAt = t + 90;
	const j = 0.75 + 0.5 * Math.random(), v = Math.min(1, k) * j;
	play(0.12 + 0.6 * v, 0.1 + 0.5 * v, 110);
}
/** A shot leaves the guns. */
export function fire() { const t = now(); heavyUntil = t + 110; play(0.35, 0.8, 110); }
/** Pass the hull fraction every frame (1 = whole): a drop in it is a hit, and the bigger the drop the harder the kick. */
export function hull(frac: number) {
	if (lastHull >= 0 && frac < lastHull - 0.002) { const sev = Math.min(1, (lastHull - frac) * 8); heavyUntil = now() + 160 + 240 * sev; play(0.3 + 0.7 * sev, 0.2 + 0.6 * sev, 160 + 240 * sev); }
	lastHull = frac;
}
/** The ship is lost. */
export function crash(severity = 1) { const s = Math.max(0.4, Math.min(1, severity)); heavyUntil = now() + 1400; play(s, s, 900 + 500 * s); }
/** Something small: a docking clamp, a touchdown on the gear, a menu confirm. */
export function tick() { play(0.15, 0.3, 40); }
/** Strength test from the Controls panel. */
export function test() { heavyUntil = now() + 700; play(0.3, 0.3, 200); setTimeout(() => play(1, 0.6, 400), 300); }
