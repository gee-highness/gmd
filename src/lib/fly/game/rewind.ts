// src/lib/fly/game/rewind.ts
// A short memory of the flight: one moment a second. It puts you back after a crash, and it is what the "that felt
// wrong" key saves so a fault can be replayed.
export interface Moment<T> { at: number; state: T }

export function createMemory<T>(seconds = 30, every = 1) {
	const moments: Moment<T>[] = [];
	return {
		/** Call every frame with the clock in seconds; keeps one copy per `every` seconds. */
		record(now: number, state: () => T): void {
			const last = moments[moments.length - 1];
			if (last && now - last.at < every) return;
			moments.push({ at: now, state: structuredClone(state()) });
			while (moments.length && now - moments[0]!.at > seconds) moments.shift();
		},
		/** The moment `ago` seconds back (or the oldest kept), dropping everything after it. */
		back(now: number, ago: number): T | null {
			if (!moments.length) return null;
			let i = moments.length - 1;
			/* flight time: nothing is recorded once you have crashed, so the minute spent reading the crash screen is not "ago" */
			now = Math.min(now, moments[i]!.at + every);
			while (i > 0 && now - moments[i]!.at < ago) i--;
			const m = moments[i]!;
			moments.length = i;
			return m.state;
		},
		all: (): Moment<T>[] => [...moments],
		clear: () => { moments.length = 0; },
	};
}

const KEY = 'fly.felt.v1';
export interface Felt { when: string; note: string; scene: string; moments: unknown[] }
/** Keeps the last five reports on this computer. Nothing is sent anywhere. */
export function saveFelt(report: Felt, storage: Pick<Storage, 'getItem' | 'setItem'>): number {
	let all: Felt[] = [];
	try { const v = JSON.parse(storage.getItem(KEY) ?? '[]'); if (Array.isArray(v)) all = v; } catch { /* start again */ }
	all = [...all, report].slice(-5);
	try { storage.setItem(KEY, JSON.stringify(all)); } catch { return 0; }
	return all.length;
}
