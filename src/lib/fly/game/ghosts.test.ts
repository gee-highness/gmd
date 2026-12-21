import { describe, expect, it } from 'vitest';
import { ghostAt, landingScore, leaderboard, load, record, save, submit, type Records } from './ghosts';

describe('records and ghosts', () => {
	it('scores gentle landings higher', () => { expect(landingScore(0.5, 0.2, 2, 30)).toBeGreaterThan(landingScore(4, 3, 40, 30)); expect(landingScore(0, 0, 0, 0)).toBe(100); expect(landingScore(50, 50, 500, 9999)).toBe(0); });
	it('keeps the best, and flags new ones', () => { const r: Records = {}; expect(submit(r, 'Zurich', 80, 120).newScore).toBe(true); expect(submit(r, 'Zurich', 70, 100).newScore).toBe(false); expect(r.Zurich!.score).toBe(80); expect(submit(r, 'Zurich', 90, 90).newTime).toBe(true); expect(leaderboard(r)[0]!.score).toBe(90); });
	it('stores and loads, tolerating nothing stored', () => { const mem: Record<string, string> = {}, st = { getItem: (k: string) => mem[k] ?? null, setItem: (k: string, v: string) => { mem[k] = v; } }; const r: Records = {}; submit(r, 'Oslo', 75, 60); save(st, r); expect(load(st).Oslo!.score).toBe(75); expect(load({ getItem: () => null })).toEqual({}); expect(load(null)).toEqual({}); });
	it('a ghost interpolates its recorded path', () => { const p: { t: number; p: [number, number, number] }[] = []; record(p, 0, [0, 0, 0]); record(p, 0.2, [1, 0, 0]); record(p, 10, [10, 0, 0]); expect(p).toHaveLength(2); expect(ghostAt(p, 5)![0]).toBeCloseTo(5 * (10 / 10) * 0.99, 0); expect(ghostAt(p, 20)).toBeNull(); expect(ghostAt(p, -1)).toBeNull(); });
});
