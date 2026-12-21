// Personal records and ghost runs, kept on this device: the best landing score and fastest time per place, and a recorded path to race against.
export interface Record1 { score: number; seconds: number; at: number }
export type Records = Record<string, Record1>;
export interface GhostPoint { t: number; p: [number, number, number] }
export const KEY = 'fly.records.v1', GHOST_KEY = 'fly.ghost.v1';

/** Landing score 0…100: gentle, on target and quick scores high. */
export const landingScore = (downSpeed: number, driftSpeed: number, offTargetM: number, seconds: number): number =>
	Math.max(0, Math.round(100 - Math.min(40, downSpeed * 8) - Math.min(25, driftSpeed * 6) - Math.min(25, offTargetM * 0.5) - Math.min(10, seconds / 60)));

/** Add a result; returns whether it beat the old record (and for which measure). */
export function submit(r: Records, place: string, score: number, seconds: number, at = Date.now()): { newScore: boolean; newTime: boolean } {
	const o = r[place]; const newScore = !o || score > o.score, newTime = !o || (score >= 60 && seconds < o.seconds);
	r[place] = { score: o ? Math.max(o.score, score) : score, seconds: o ? (newTime ? seconds : o.seconds) : seconds, at: newScore || newTime ? at : o!.at }; return { newScore, newTime };
}
export const leaderboard = (r: Records): { place: string; score: number; seconds: number }[] => Object.entries(r).map(([place, v]) => ({ place, score: v.score, seconds: v.seconds })).sort((a, b) => b.score - a.score || a.seconds - b.seconds);

/** Where the ghost is at time t: linear between the recorded points; null before the start or after the end. */
export function ghostAt(path: GhostPoint[], t: number): [number, number, number] | null {
	if (path.length < 2 || t < path[0]!.t || t > path[path.length - 1]!.t) return null;
	let lo = 0, hi = path.length - 1; while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (path[mid]!.t <= t) lo = mid; else hi = mid; }
	const a = path[lo]!, b = path[hi]!, u = (t - a.t) / Math.max(1e-9, b.t - a.t); return [a.p[0] + (b.p[0] - a.p[0]) * u, a.p[1] + (b.p[1] - a.p[1]) * u, a.p[2] + (b.p[2] - a.p[2]) * u];
}
/** Keep a recording small: at most one point per `every` seconds. */
export function record(path: GhostPoint[], t: number, p: [number, number, number], every = 1): void { if (!path.length || t - path[path.length - 1]!.t >= every) path.push({ t, p: [p[0], p[1], p[2]] }); }
export function load(storage: Pick<Storage, 'getItem'> | null): Records { try { return storage ? (JSON.parse(storage.getItem(KEY) ?? '{}') as Records) : {}; } catch { return {}; } }
export function save(storage: Pick<Storage, 'setItem'> | null, r: Records): void { try { storage?.setItem(KEY, JSON.stringify(r)); } catch { /* storage full or unavailable */ } }
