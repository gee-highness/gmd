// src/lib/fly/game/tours.ts
// Places worth flying to, offered by Wren one at a time, and the log of the ones you have stood on or above.
import { SITES, siteById } from '../worlds/sites';

export const TOURS: { id: string; why: string }[] = [
	{ id: 'moon-tranquility', why: 'the first footprints are still there' },
	{ id: 'mars-olympus', why: 'a volcano so tall the sky is black at the top' },
	{ id: 'mars-valles', why: 'a canyon that would stretch across a continent' },
	{ id: 'moon-tycho', why: 'bright rays running half way round the Moon' },
	{ id: 'europa-conamara', why: 'broken ice with an ocean underneath' },
	{ id: 'titan-kraken', why: 'a sea of methane under an orange sky' },
	{ id: 'io-loki', why: 'a lake of lava with Jupiter overhead' },
	{ id: 'pluto-sputnik', why: 'a heart of frozen nitrogen at the edge of everything' },
	{ id: 'charon-mordor', why: 'where Pluto never moves in the sky' },
	{ id: 'triton-cryo', why: 'geysers in the cold before the dark' },
];

const KEY = 'fly.seen.v1';
type Store = Pick<Storage, 'getItem' | 'setItem'>;
export function seen(storage: Store): string[] {
	try { const v = JSON.parse(storage.getItem(KEY) ?? '[]'); return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && !!siteById(x)) : []; } catch { return []; }
}
/** The site within `km` of a spot on a body, if any. */
export function siteNear(body: string, lat: number, lon: number, radiusM: number, km = 150): string | null {
	const r = Math.PI / 180;
	for (const s of SITES) {
		if (s.body !== body) continue;
		const c = Math.sin(lat * r) * Math.sin(s.lat * r) + Math.cos(lat * r) * Math.cos(s.lat * r) * Math.cos((lon - s.lon) * r);
		if (Math.acos(Math.min(1, Math.max(-1, c))) * radiusM <= km * 1000) return s.id;
	}
	return null;
}
/** Adds a place to the log; true if it is new. */
export function markSeen(id: string, storage: Store): boolean {
	const all = seen(storage);
	if (all.includes(id) || !siteById(id)) return false;
	try { storage.setItem(KEY, JSON.stringify([...all, id])); } catch { /* storage full */ }
	return true;
}
export function nextTour(done: string[]): { id: string; name: string; line: string } | null {
	const t = TOURS.find((x) => !done.includes(x.id)), s = t && siteById(t.id);
	return t && s ? { id: t.id, name: s.name, line: `${s.name}: ${t.why}. Enter and we go.` } : null;
}
export const logLine = (done: string[]) => (done.length ? `Seen: ${done.map((id) => siteById(id)!.name).join(', ')}` : 'Your log is empty. Ask me to show you somewhere.');
