// src/lib/fly/wrist/junoMind.ts - what Wren remembers about you, what she makes of the moment, and the jobs she can see through on her own.
// All of it runs and stays on this computer (no service, no model download): memory in the browser's storage, judgement as plain rules.
import type { CoAct } from './copilot';

export interface Place { name: string; dest: string; at: number }
export interface Visit { n: number; last: number; name: string }
export interface Standing { defend: boolean; decoys: boolean; maintain: boolean }
export interface Mind {
	v: 1;
	/** worlds and places you have been, by destination id */ visits: Record<string, Visit>;
	/** places you asked her to remember */ marks: Place[];
	/** what you asked for, newest last: the menu label and the order as data */ asked: { label: string; pick: unknown; at: number }[];
	/** where you were when last seen */ last: { body: string; agl: number; landed: boolean; at: number } | null;
	/** the body before this one, for "take me back" */ before: string | null;
	sessions: number; crashes: number; standing: Standing;
}
export const KEY = 'fly.juno.mind.v1';
export const fresh = (): Mind => ({ v: 1, visits: {}, marks: [], asked: [], last: null, before: null, sessions: 0, crashes: 0, standing: { defend: false, decoys: true, maintain: false } });

type Store = Pick<Storage, 'getItem' | 'setItem'>;
export function load(store: Store): Mind {
	try { const m = JSON.parse(store.getItem(KEY) ?? '') as Mind; return m?.v === 1 ? { ...fresh(), ...m, standing: { ...fresh().standing, ...m.standing } } : fresh(); } catch { return fresh(); }
}
export function save(store: Store, m: Mind): void { try { store.setItem(KEY, JSON.stringify(m)); } catch { /* storage blocked: she forgets when you leave */ } }

/** Where you are now. Arriving somewhere new counts as a visit and becomes what "take me back" returns from. */
export function noticed(m: Mind, now: { body: string; agl: number; landed: boolean }, at = Date.now()): Mind {
	const moved = m.last?.body !== now.body, id = `orbit:${now.body}`, v = m.visits[id];
	return {
		...m, last: { ...now, at },
		before: moved && m.last ? m.last.body : m.before,
		visits: moved && now.body !== 'Sun' ? { ...m.visits, [id]: { n: (v?.n ?? 0) + 1, last: at, name: now.body } } : m.visits,
	};
}
export const asked = (m: Mind, label: string, pick: unknown, at = Date.now()): Mind => ({ ...m, asked: [...m.asked, { label, pick, at }].slice(-30) });
export const mark = (m: Mind, place: Omit<Place, 'at'>, at = Date.now()): Mind => ({ ...m, marks: [...m.marks.filter((p) => p.dest !== place.dest), { ...place, at }].slice(-9) });
export const forget = (m: Mind): Mind => ({ ...fresh(), standing: m.standing, sessions: m.sessions });

/** what you ask for most, most often first */
export function habits(m: Mind, n = 5): { label: string; pick: unknown }[] {
	const count = new Map<string, { n: number; pick: unknown }>();
	for (const a of m.asked) count.set(a.label, { n: (count.get(a.label)?.n ?? 0) + 1, pick: a.pick });
	return [...count].sort((a, b) => b[1].n - a[1].n).slice(0, n).map(([label, x]) => ({ label, pick: x.pick }));
}

export interface Now { body: string; agl: number; speed: number; climb: number; landed: boolean; inOrbit: boolean; fuel: number; hull: number; busy: boolean }

/** What would help right now, most pressing first. `id` names a menu entry Wren already has. */
export function suggest(now: Now | null, m: Mind): string[] {
	if (!now) return ['Bring my ship to me', 'What have I seen?', 'Show me something'];
	const out: string[] = [];
	const sink = -now.climb;
	if (!now.landed && sink > 25 && now.agl / sink < 30) out.push('Get me out of danger');
	if (now.hull < 0.35) out.push('Get me out of danger', 'Repair');
	if (now.fuel < 0.25) out.push('Refuel', 'Land for me');
	if (now.landed) out.push('Lift off', 'Get the ship ready', 'Remember this place');
	else if (now.inOrbit) out.push('Circularise the orbit', 'Open the map', 'Show me something');
	else out.push(now.agl < 20_000 ? 'Land for me' : 'Take us to orbit', 'Slow down');
	if (m.before && m.before !== now.body) out.push('Take me back');
	if (m.marks.length) out.push('Go to a remembered place');
	return [...new Set(out)].slice(0, 6);
}

const ago = (ms: number) => { const min = Math.round(ms / 60_000); if (min < 2) return 'a moment ago'; if (min < 90) return `${min} minutes ago`; const h = Math.round(min / 60); if (h < 36) return `${h} hours ago`; return `${Math.round(h / 24)} days ago`; };

/** What she says when you come back. */
export function greeting(m: Mind, at = Date.now()): string {
	if (!m.last) return 'I am Wren. Press F2 and choose what you want: I will do the flying.';
	return `Welcome back. We were ${m.last.landed ? 'on the ground' : 'flying'} at ${m.last.body}, ${ago(at - m.last.at)}.`;
}
/** "What do you remember?" */
export function recall(m: Mind): string {
	const worlds = Object.values(m.visits).map((v) => v.name);
	const often = habits(m, 1)[0]?.label;
	return [worlds.length ? `We have been to ${worlds.join(', ')}.` : 'We have not been anywhere yet.',
		m.marks.length ? `You asked me to remember ${m.marks.map((p) => p.name).join(', ')}.` : '',
		often ? `You ask me most to ${often.toLowerCase()}.` : ''].filter(Boolean).join(' ');
}

/* ── jobs she sees through on her own: each step starts when the one before has finished ─────────────────────────────── */
export interface Step { say: string; act: CoAct; /** true once this step is finished */ done: (now: Now, ms: number) => boolean }
const arrived = (body: string) => (now: Now, ms: number) => ms > 4000 && !now.busy && now.body === body;
const down = (now: Now) => now.landed;
const up = (now: Now, ms: number) => ms > 3000 && !now.landed && now.agl > 60;

export function jobGoAndLand(dest: string, body: string, name: string): Step[] {
	return [{ say: `Taking us to ${name}.`, act: { type: 'jump', dest }, done: arrived(body) }, { say: 'Now I will put us down.', act: { type: 'land' }, done: down }];
}
export const jobSafety: Step[] = [{ say: 'Putting us down somewhere safe.', act: { type: 'land' }, done: down }];
export const jobTour = (dest: string, body: string): Step[] => [{ say: 'Lifting off.', act: { type: 'liftoff' }, done: up }, { say: 'On our way.', act: { type: 'jump', dest }, done: arrived(body) }];

export interface Job { steps: Step[]; at: number; started: number }
export const startJob = (steps: Step[], at = Date.now()): Job => ({ steps, at: 0, started: at });
/** Move the job on if its step is finished: the next step to carry out, `'finished'`, `'gave up'` (a step taking too long), or nothing yet. */
export function advance(job: Job, now: Now, at = Date.now()): { job: Job | null; step?: Step; end?: 'finished' | 'gave up' } {
	const step = job.steps[job.at]!, ms = at - job.started;
	if (ms > 240_000) return { job: null, end: 'gave up' };
	if (!step.done(now, ms)) return { job };
	const next = job.steps[job.at + 1];
	return next ? { job: { ...job, at: job.at + 1, started: at }, step: next } : { job: null, end: 'finished' };
}
