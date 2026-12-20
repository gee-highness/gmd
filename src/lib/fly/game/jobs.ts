// Contracts: delivery, bounty, salvage and mining. What is offered depends on where you are, your standing and your record.
import { SITES } from '../worlds/sites';

export type JobKind = 'delivery' | 'bounty' | 'salvage' | 'mining';
export interface Job { id: string; kind: JobKind; title: string; pay: number; need: number; done: number; /** delivery: where to */ site?: string; /** delivery: crates still on the dock */ loading?: number }
export type JobEvent = { type: 'load' } | { type: 'landed'; site: string } | { type: 'kill' } | { type: 'salvage' } | { type: 'ore'; kg: number };
export const MAX_JOBS = 3;

const hash = (s: string) => [...s].reduce((a, c) => (Math.imul(a ^ c.charCodeAt(0), 16777619)) >>> 0, 2166136261);

/** The same place on the same day always offers the same work. */
export function offers(place: string, day: number, standing: number, wanted: number, only?: { kinds: JobKind[]; places: { id: string; name: string; body?: string }[] }): Job[] {
	const out: Job[] = [], here = SITES.find((s) => s.id === place), body = here?.body ?? only?.places[0]?.body ?? 'Moon', bonus = 1 + Math.max(0, standing) / 200;
	const near = only ? only.places.filter((s) => s.id !== place) : SITES.filter((s) => s.body === body && s.id !== place);
	for (let i = 0; i < 6; i++) {
		const k = hash(`${place}:${Math.floor(day)}:${i}`), kind = (['delivery', 'mining', 'salvage', 'bounty', 'delivery', 'mining'] as const)[i]!, id = `${kind}-${k.toString(36)}`;
		if (only && !only.kinds.includes(kind)) continue;
		if (kind === 'delivery') {
			const to = (near.length ? near[k % near.length]! : SITES[k % SITES.length]!) as { id: string; name: string; body?: string }, crates = 1 + (k % 3);
			out.push({ id, kind, site: to.id, need: 1, done: 0, loading: crates, title: `Take ${crates} crate${crates > 1 ? 's' : ''} to ${to.name}`, pay: Math.round((900 + crates * 450 + ((to.body ?? body) === body ? 0 : 1500)) * bonus) });
		} else if (kind === 'mining') { const kg = 100 + (k % 5) * 50; out.push({ id, kind, need: kg, done: 0, title: `Mine ${kg} kg of ore`, pay: Math.round(kg * 9 * bonus) }); }
		else if (kind === 'salvage') { if (wanted >= 2) continue; const n = 1 + (k % 2); out.push({ id, kind, need: n, done: 0, title: `Clear ${n} piece${n > 1 ? 's' : ''} of orbital wreckage`, pay: Math.round(n * 2100 * bonus) }); }
		else { if (wanted >= 1 || standing < -20) continue; out.push({ id, kind, need: 1, done: 0, title: 'Bounty: stop a raider', pay: Math.round(3400 * bonus) }); } // no hunting licence for the hunted
	}
	return out;
}

export function accept(jobs: Job[], job: Job): { jobs: Job[]; error?: string } {
	if (jobs.length >= MAX_JOBS) return { jobs, error: 'Three contracts at most' };
	if (jobs.some((j) => j.id === job.id)) return { jobs, error: 'Already accepted' };
	return { jobs: [...jobs, { ...job }] };
}

/** Feed what just happened to every contract; finished ones come back in `paid`. */
export function progress(jobs: Job[], e: JobEvent): { jobs: Job[]; paid: Job[] } {
	const paid: Job[] = [], left: Job[] = [];
	for (const j of jobs) {
		let n = j;
		if (e.type === 'load' && j.kind === 'delivery' && (j.loading ?? 0) > 0) n = { ...j, loading: j.loading! - 1 };
		else if (e.type === 'landed' && j.kind === 'delivery' && j.site === e.site && !j.loading) n = { ...j, done: 1 };
		else if (e.type === 'kill' && j.kind === 'bounty') n = { ...j, done: j.done + 1 };
		else if (e.type === 'salvage' && j.kind === 'salvage') n = { ...j, done: j.done + 1 };
		else if (e.type === 'ore' && j.kind === 'mining') n = { ...j, done: j.done + e.kg };
		(n.done >= n.need ? paid : left).push(n);
	}
	return { jobs: left, paid };
}
