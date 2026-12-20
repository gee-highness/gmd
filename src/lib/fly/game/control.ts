// Traffic control: call, wait your turn, get a pad, set down on it, and put the ship away in the hangar.
import { newCtl, request, tick, type Ctl } from './stations';

export type Phase = 'idle' | 'queued' | 'cleared' | 'down' | 'hangared';
export interface Tower { place: string; name: string; phase: Phase; pad: number; ctl: Ctl }
export const PADS = 4;
/** Inside this many metres a place is controlled: set down without clearance and it is noticed. */
export const ZONE_M = 3000;

const seed = (s: string) => [...s].reduce((a, c) => (Math.imul(a, 31) + c.charCodeAt(0)) >>> 0, 7);
/** A place with some of its pads already taken by other traffic, the same ones for everyone who looks at this hour. */
export function newTower(place: string, name: string, now: number): Tower {
	const k = seed(`${place}:${Math.floor(now / 3600)}`), taken = k % (PADS + 1), ctl = newCtl(PADS);
	ctl.busy = Array.from({ length: taken }, (_, i) => ({ id: `other${i}`, until: now + 12 + ((k >>> (i * 3)) % 7) * 6 }));
	return { place, name, phase: 'idle', pad: 0, ctl };
}

const grant = (t: Tower, now: number): { tower: Tower; say?: string } => {
	const r = tick(t.ctl, now, 120), mine = r.granted.find((g) => g.id === 'me');
	if (!mine) return { tower: { ...t, ctl: r.ctl } };
	const pad = 1 + ((r.ctl.busy.length - 1) % PADS);
	return { tower: { ...t, ctl: r.ctl, phase: 'cleared', pad }, say: `${t.name} control: cleared to pad ${pad}. Gear down, come in slow.` };
};

/** Call the tower: a pad at once if one is free, otherwise a place in the queue. */
export function call(t: Tower, now: number, size: number): { tower: Tower; say: string } {
	if (t.phase === 'cleared') return { tower: t, say: `${t.name} control: you already have pad ${t.pad}.` };
	if (t.phase === 'down' || t.phase === 'hangared') return { tower: t, say: `${t.name} control: you are on the ground, pad ${t.pad}.` };
	const asked = { ...t, ctl: request(t.ctl, { id: 'me', kind: 'dock', size, t: now }), phase: 'queued' as Phase };
	const g = grant(asked, now);
	return { tower: g.tower, say: g.say ?? `${t.name} control: all pads busy, hold position. You are next.` };
}

/** What the tower says as you go: clearance when a pad frees up, a welcome on touchdown, a warning if you never asked. */
export function watch(t: Tower, now: number, s: { range: number; landed: boolean }): { tower: Tower; say?: string; offence?: boolean } {
	if (t.phase === 'queued') return grant(t, now);
	if (s.landed && s.range < ZONE_M) {
		if (t.phase === 'cleared') return { tower: { ...t, phase: 'down' }, say: `${t.name} control: down on pad ${t.pad}. Welcome.` };
		if (t.phase === 'idle') return { tower: { ...t, phase: 'down' }, say: `${t.name} control: you set down without clearance. Fined.`, offence: true };
	}
	if (!s.landed && (t.phase === 'down' || t.phase === 'hangared')) return { tower: { ...t, phase: 'idle', pad: 0 }, say: `${t.name} control: you are clear to go. Safe flight.` };
	return { tower: t };
}

export function hangar(t: Tower): { tower: Tower; say: string } {
	if (t.phase === 'down') return { tower: { ...t, phase: 'hangared' }, say: `${t.name} control: doors opening. Your ship is going inside.` };
	if (t.phase === 'hangared') return { tower: { ...t, phase: 'down' }, say: `${t.name} control: bringing your ship out to pad ${t.pad}.` };
	return { tower: t, say: 'Land first, then ask for the hangar' };
}
