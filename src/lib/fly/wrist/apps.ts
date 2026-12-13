// src/lib/fly/wrist/apps.ts - state and rules for the Band's built-in apps: contacts, messages, calendar, alarms/timers, music, gallery, news, health.
export interface Contact { id: string; name: string; role: string; online: boolean }
export interface Message { id: string; from: string; to: string; text: string; at: number; read: boolean }
export interface CalEvent { id: string; title: string; at: number; mins: number }
export interface Alarm { id: string; hour: number; minute: number; label: string; on: boolean }
export interface Track { id: string; title: string; mood: 'calm' | 'upbeat' | 'focus' | 'night'; secs: number }
export interface Photo { id: string; at: number; where: string; note: string }
export interface Vitals { heart: number; o2: number; stress: number; hydration: number; rest: number }
export interface BandState { contacts: Contact[]; messages: Message[]; events: CalEvent[]; alarms: Alarm[]; photos: Photo[]; music: { playing: string | null; vol: number; queue: string[] }; me: string; nextId: number }
export const CONTACTS: Contact[] = [{ id: 'elena', name: 'Elena Vasquez', role: 'Dockmaster, Vault', online: true }, { id: 'kofi', name: 'Kofi Mensah', role: 'Fuel-depot veteran', online: true }, { id: 'mei', name: 'Mei Tanaka', role: 'Rival hauler', online: false }, { id: 'juno', name: 'Juno', role: 'Your assistant', online: true }, { id: 'amara', name: 'Amara Okafor', role: 'Medic', online: true }, { id: 'lars', name: 'Lars Nilsson', role: 'Rescue pilot', online: false }];
export const TRACKS: Track[] = [{ id: 't1', title: 'Low Orbit Drift', mood: 'calm', secs: 214 }, { id: 't2', title: 'Hangar Lights', mood: 'focus', secs: 187 }, { id: 't3', title: 'Burn Window', mood: 'upbeat', secs: 201 }, { id: 't4', title: 'Far Side Radio', mood: 'night', secs: 243 }, { id: 't5', title: 'Tether Climb', mood: 'upbeat', secs: 176 }, { id: 't6', title: 'Earthrise', mood: 'calm', secs: 262 }];
export const newBand = (me = 'You'): BandState => ({ contacts: CONTACTS, messages: [{ id: 'm0', from: 'elena', to: me, text: 'Welcome to the Vault. Your ship is fuelled and waiting.', at: 0, read: false }], events: [], alarms: [], photos: [], music: { playing: null, vol: 0.6, queue: [] }, me, nextId: 1 });
const id = (s: BandState, p: string) => `${p}${s.nextId}`;
export const unread = (s: BandState) => s.messages.filter((m) => m.to === s.me && !m.read).length;
export const findContact = (s: BandState, q: string) => s.contacts.find((c) => c.id === q.toLowerCase() || c.name.toLowerCase().startsWith(q.toLowerCase()) || c.name.toLowerCase().includes(q.toLowerCase())) ?? null;
/** Send a message. Offline contacts get it queued; Juno answers immediately via `junoReply`. */
export function sendMessage(s: BandState, to: string, text: string, now: number): { state: BandState; error?: string } {
	const c = findContact(s, to); if (!c) return { state: s, error: 'No such contact.' }; const t = text.trim().slice(0, 500); if (!t) return { state: s, error: 'Message is empty.' };
	return { state: { ...s, nextId: s.nextId + 1, messages: [...s.messages, { id: id(s, 'm'), from: s.me, to: c.id, text: t, at: now, read: true }] } };
}
export const receive = (s: BandState, from: string, text: string, now: number): BandState => ({ ...s, nextId: s.nextId + 1, messages: [...s.messages, { id: id(s, 'm'), from, to: s.me, text, at: now, read: false }] });
export const markRead = (s: BandState, withId: string): BandState => ({ ...s, messages: s.messages.map((m) => (m.from === withId && m.to === s.me ? { ...m, read: true } : m)) });
export const thread = (s: BandState, withId: string): Message[] => s.messages.filter((m) => (m.from === withId && m.to === s.me) || (m.from === s.me && m.to === withId)).sort((a, b) => a.at - b.at);
export function addEvent(s: BandState, title: string, at: number, mins = 30): { state: BandState; error?: string } {
	if (!title.trim()) return { state: s, error: 'Give the event a title.' }; if (!Number.isFinite(at)) return { state: s, error: 'Invalid time.' }; const clash = s.events.find((e) => at < e.at + e.mins * 60_000 && e.at < at + mins * 60_000);
	return { state: { ...s, nextId: s.nextId + 1, events: [...s.events, { id: id(s, 'e'), title: title.trim().slice(0, 80), at, mins }].sort((a, b) => a.at - b.at) }, error: clash ? `Added, but it overlaps "${clash.title}".` : undefined };
}
export const removeEvent = (s: BandState, eid: string): BandState => ({ ...s, events: s.events.filter((e) => e.id !== eid) });
export const upcoming = (s: BandState, now: number, n = 3): CalEvent[] => s.events.filter((e) => e.at + e.mins * 60_000 >= now).slice(0, n);
export function addAlarm(s: BandState, hour: number, minute: number, label = 'Alarm'): { state: BandState; error?: string } { if (!Number.isInteger(hour) || !Number.isInteger(minute) || hour < 0 || hour > 23 || minute < 0 || minute > 59) return { state: s, error: 'Time must be 00:00 to 23:59.' }; if (s.alarms.some((a) => a.hour === hour && a.minute === minute)) return { state: s, error: 'You already have an alarm at that time.' }; return { state: { ...s, nextId: s.nextId + 1, alarms: [...s.alarms, { id: id(s, 'a'), hour, minute, label, on: true }].sort((a, b) => a.hour * 60 + a.minute - (b.hour * 60 + b.minute)) } }; }
export const toggleAlarm = (s: BandState, aid: string): BandState => ({ ...s, alarms: s.alarms.map((a) => (a.id === aid ? { ...a, on: !a.on } : a)) });
/** Alarms that ring between two clock times (UTC), handling midnight wrap. */
export function ringing(s: BandState, prev: Date, now: Date): Alarm[] { const p = prev.getUTCHours() * 60 + prev.getUTCMinutes(), n = now.getUTCHours() * 60 + now.getUTCMinutes(); if (p === n) return []; return s.alarms.filter((a) => { const m = a.hour * 60 + a.minute; return a.on && (p < n ? m > p && m <= n : m > p || m <= n); }); }
export function play(s: BandState, q: string): { state: BandState; track?: Track } {
	const k = q.toLowerCase(); const mood = (['calm', 'upbeat', 'focus', 'night'] as const).find((m) => k.includes(m) || (m === 'calm' && /chill|relax|quiet/.test(k)) || (m === 'upbeat' && /energetic|workout|fast/.test(k)) || (m === 'focus' && /work|study/.test(k)) || (m === 'night' && /sleep|dark/.test(k)));
	const t = TRACKS.find((x) => k.includes(x.title.toLowerCase())) ?? (mood ? TRACKS.find((x) => x.mood === mood) : undefined) ?? TRACKS[0]; return { state: { ...s, music: { ...s.music, playing: t.id, queue: TRACKS.filter((x) => x.id !== t.id && x.mood === t.mood).map((x) => x.id) } }, track: t };
}
export const stop = (s: BandState): BandState => ({ ...s, music: { ...s.music, playing: null } });
export const next = (s: BandState): BandState => { const q = s.music.queue; if (!q.length) return stop(s); return { ...s, music: { ...s.music, playing: q[0], queue: q.slice(1) } }; };
export const setVolume = (s: BandState, v: number): BandState => ({ ...s, music: { ...s.music, vol: Math.min(1, Math.max(0, Number.isFinite(v) ? v : s.music.vol)) } });
export const takePhoto = (s: BandState, where: string, now: number, note = ''): BandState => ({ ...s, nextId: s.nextId + 1, photos: [{ id: id(s, 'p'), at: now, where, note }, ...s.photos].slice(0, 200).map((p, i) => (i >= 24 && p.note.startsWith('data:image') ? { ...p, note: '' } : p)) });
export const deletePhoto = (s: BandState, pid: string): BandState => ({ ...s, photos: s.photos.filter((p) => p.id !== pid) });
/** Health: derived from how long the player has been flying and sleeping. Deterministic for tests. */
export function vitals(minutesFlying: number, minutesSinceRest: number, g = 1): Vitals { const f = Math.min(1, minutesFlying / 240), r = Math.min(1, minutesSinceRest / 480); return { heart: Math.round(62 + 18 * f + 12 * Math.max(0, g - 1)), o2: 98 - Math.round(f), stress: Math.round(100 * Math.min(1, 0.1 + 0.5 * f + 0.3 * r)), hydration: Math.round(100 - 40 * f - 20 * r), rest: Math.round(100 - 80 * r) }; }
export function healthAdvice(v: Vitals): string[] { const a: string[] = []; if (v.rest < 30) a.push('You are tired. Dock and rest.'); if (v.hydration < 50) a.push('Drink some water.'); if (v.stress > 70) a.push('Stress is high. Try a calm playlist.'); if (v.o2 < 95) a.push('Oxygen is low. Check the cabin.'); return a.length ? a : ['All vitals look good.']; }
export interface Headline { id: string; text: string; tag: 'market' | 'flight' | 'world' | 'safety' }
/** News is generated from game facts (never invented prices): pass what the simulation currently knows. */
export function newsFrom(f: { fuelPrice?: number; fuelPriceYesterday?: number; openContracts?: number; solar?: 'quiet' | 'active' | 'storm'; hub?: string }): Headline[] { const h: Headline[] = []; if (f.fuelPrice !== undefined && f.fuelPriceYesterday !== undefined && f.fuelPrice !== f.fuelPriceYesterday) { const up = f.fuelPrice > f.fuelPriceYesterday; h.push({ id: 'fuel', tag: 'market', text: `Fuel ${up ? 'rises' : 'falls'} to ${f.fuelPrice} cr${f.hub ? ` at ${f.hub}` : ''}.` }); } if (f.openContracts) h.push({ id: 'jobs', tag: 'flight', text: `${f.openContracts} haulage contract${f.openContracts > 1 ? 's' : ''} open.` }); if (f.solar && f.solar !== 'quiet') h.push({ id: 'solar', tag: 'safety', text: f.solar === 'storm' ? 'Solar storm warning: avoid exposed orbits.' : 'Solar activity rising. Radiation advisories in force.' }); if (!h.length) h.push({ id: 'calm', tag: 'world', text: 'A quiet day across the system.' }); return h; }
