// src/lib/fly/wrist/copilot.ts
// Juno in the pilot's seat: one short offer at a time, read from what the ship is doing, and a few typed commands.
// Pure rules, on this computer only: no network, instant, and every offer says what Enter will do.
import { DESTINATIONS, type Destination } from '../sim/quantum';

export interface CoState {
	landed: boolean; /** height above the ground, m */ agl: number; /** speed over the ground, m/s */ speed: number; /** up is positive, m/s */ climb: number;
	inOrbit: boolean; /** nose up, 0 level … 1 straight up */ nose: number; /** world below */ body: string;
	/** what the nose points at, if it is another world */ facing: string | null; /** seconds since a flight key */ idle: number;
	fuel: number; hull: number; busy: boolean;
}
export type CoAct =
	| { type: 'liftoff' } | { type: 'jump'; dest: string } | { type: 'land' } | { type: 'orbit' } | { type: 'slow' } | { type: 'map' } | { type: 'stop' } | { type: 'where' } | { type: 'help' }
	| { type: 'level'; level: Level } | { type: 'log' } | { type: 'tour' } | { type: 'relaxed'; on: boolean };
export interface Offer { id: string; line: string; act: CoAct | null; /** acts by itself, for safety */ urgent?: boolean }
export type Level = 'guide' | 'warn' | 'silent';

const km = (m: number) => (m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(m < 10_000 ? 1 : 0)} km`);

/** The one thing worth saying now, or nothing. Warnings come first and survive the "only warnings" setting. */
export function offerFor(s: CoState, level: Level = 'guide', dismissed: ReadonlySet<string> = new Set()): Offer | null {
	if (level === 'silent' || s.busy) return null;
	const pick = (o: Offer, warning = false): Offer | null => (dismissed.has(o.id) || (level === 'warn' && !warning) ? null : o);
	const sink = -s.climb;
	if (!s.landed && sink > 25 && s.agl / sink < 20) return pick({ id: 'sink', line: `Coming down fast: ${Math.round(sink)} m/s at ${km(s.agl)}. I can slow us.`, act: { type: 'slow' }, urgent: s.agl / sink < 8 }, true);
	if (s.fuel < 0.12) return pick({ id: 'fuel', line: 'Fuel is low. Shall I put us down?', act: { type: 'land' } }, true);
	if (s.hull < 0.35) return pick({ id: 'hull', line: 'Hull is badly damaged. Shall I put us down?', act: { type: 'land' } }, true);
	if (s.landed) return pick({ id: 'liftoff', line: 'Lift off?', act: { type: 'liftoff' } });
	if (s.facing && s.facing !== s.body && s.agl > 80_000) return pick({ id: `jump:${s.facing}`, line: `${s.facing} ahead. Jump?`, act: { type: 'jump', dest: `orbit:${s.facing}` } });
	if (s.agl < 400 && s.speed < 30 && Math.abs(s.climb) < 8) return pick({ id: 'land-here', line: 'Land here?', act: { type: 'land' } });
	if (!s.inOrbit && s.nose > 0.5 && s.climb > 30) return pick({ id: 'orbit', line: 'Going to orbit. Shall I hold the climb?', act: { type: 'orbit' } });
	if (s.inOrbit && s.idle > 20) return pick({ id: 'map', line: 'Holding orbit. Open the map?', act: { type: 'map' } });
	return null;
}

const clean = (t: string) => t.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

/** The destination a phrase names: an exact name first, then a world's own orbit, then any name containing the words. */
export function findDestination(words: string): Destination | null {
	const w = clean(words).replace(/^the /, '');
	if (!w) return null;
	return DESTINATIONS.find((d) => clean(d.name) === w) ?? DESTINATIONS.find((d) => d.kind === 'orbit' && clean(d.body) === w)
		?? DESTINATIONS.find((d) => clean(d.name).includes(w)) ?? null;
}

/** A typed or spoken-style command. Returns null when it is not one she knows. */
export function parseCommand(text: string): CoAct | null {
	const t = clean(text);
	if (!t) return null;
	const go = /^(?:(?:please )?(?:take (?:me|us) to|fly (?:me |us )?to|jump to|go to|set course for|head (?:to|for))) (.+)$/.exec(t);
	if (go) { const d = findDestination(go[1]!); return d ? { type: 'jump', dest: d.id } : null; }
	if (/^(lift ?off|take ?off|launch)\b/.test(t)) return { type: 'liftoff' };
	if (/^(land|put (us )?down|set (us )?down)\b/.test(t)) return { type: 'land' };
	if (/^(orbit|go (in)?to orbit|take (me|us) (up|to orbit))\b/.test(t)) return { type: 'orbit' };
	if (/^(slow( down)?|brake|stop the ship|hold)\b/.test(t)) return { type: 'slow' };
	if (/^(open (the )?map|map|show (me )?the map)\b/.test(t)) return { type: 'map' };
	if (/^(stop|cancel|i have (the )?control|my controls?)\b/.test(t)) return { type: 'stop' };
	if (/^(where (am i|are we)|status|report)\b/.test(t)) return { type: 'where' };
	if (/^(help|what can you do)\b/.test(t)) return { type: 'help' };
	if (/^(be quiet|quiet|silence|shut up)\b/.test(t)) return { type: 'level', level: 'silent' };
	if (/^(only warnings|warnings only|warn me)\b/.test(t)) return { type: 'level', level: 'warn' };
	if (/^(guide me|talk to me|help me fly)\b/.test(t)) return { type: 'level', level: 'guide' };
	if (/^(relaxed|easy mode|go easy)\b/.test(t)) return { type: 'relaxed', on: true };
	if (/^(realistic|hard mode|full realism)\b/.test(t)) return { type: 'relaxed', on: false };
	if (/^(log|what (have i|ve i) seen|my log)\b/.test(t)) return { type: 'log' };
	if (/^(show me (something|somewhere)|surprise me|somewhere beautiful|got (a )?job)\b/.test(t)) return { type: 'tour' };
	return null;
}

/** The first flight, taught by flying it: up to orbit, across to the Moon, down. Each step ends when you have done it. */
export const LESSON = [
	{ say: 'First flight together. Press Enter and I will lift us off.', act: { type: 'liftoff' } as CoAct, done: (s: CoState) => !s.landed && s.agl > 30 },
	{ say: 'Good. Point the nose up and hold W, or press Enter and I will hold the climb.', act: { type: 'orbit' } as CoAct, done: (s: CoState) => s.inOrbit },
	{ say: 'Orbit. You are falling around the world and missing it. Enter takes us to the Moon.', act: { type: 'jump', dest: 'moon-tranquility' } as CoAct, done: (s: CoState) => s.body === 'Moon' && !s.busy },
	{ say: 'There it is. Press Enter and I will set us down; any flight key takes over.', act: { type: 'land' } as CoAct, done: (s: CoState) => s.body === 'Moon' && s.landed },
] as const;
/** How far the lesson has got: a step already done is passed over. */
export function lessonAt(step: number, s: CoState): number {
	while (step < LESSON.length && LESSON[step]!.done(s)) step++;
	return step;
}
