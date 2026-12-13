import { describe, expect, it } from 'vitest';
import * as P from './photo';
const key = (t: number, x: number, event?: string): P.Key => ({ t, pos: [x, 0, 0], vel: [x, 0, 0], q: [0, 0, 0, 1], throttle: x / 10, event });
describe('photo mode', () => {
	it('clamps camera limits', () => { const c = P.adjust(P.newPhoto(), { fov: 500, pitch: 9, exposure: 0, dof: 3, filter: 'bogus' }); expect(c.fov).toBe(120); expect(c.pitch).toBeLessThan(Math.PI / 2); expect(c.exposure).toBe(0.25); expect(c.dof).toBe(1); expect(c.filter).toBe('none'); });
	it('wraps yaw', () => { expect(P.adjust(P.newPhoto(), { yaw: Math.PI * 3 }).yaw).toBeCloseTo(-Math.PI) ; });
	it('HUD is off by default and every filter has CSS (none is empty)', () => { expect(P.newPhoto().hud).toBe(false); for (const f of P.FILTERS) expect(P.cssFilter(P.adjust(P.newPhoto(), { filter: f })).length > 0).toBe(f !== 'none'); });
	it('file names are safe', () => { expect(P.photoName('Zürich Dock!', 7, 3)).toBe('2185-z-rich-dock-d7-003.png'); });
});
describe('replay', () => {
	it('keeps only the last window', () => { const r = P.newReplay(10, 1); for (let t = 0; t <= 30; t++) P.record(r, key(t, t)); expect(P.duration(r)).toBeLessThanOrEqual(10); expect(r.keys[r.keys.length - 1].t).toBe(30); });
	it('throttles recording except for events', () => { const r = P.newReplay(60, 1); expect(P.record(r, key(0, 0))).toBe(true); expect(P.record(r, key(0.2, 1))).toBe(false); expect(P.record(r, key(0.3, 1, 'crash'))).toBe(true); expect(P.events(r)).toEqual([{ t: 0.3, event: 'crash' }]); });
	it('interpolates positions and clamps ends', () => { const r = P.newReplay(); P.record(r, key(0, 0)); P.record(r, key(1, 10)); expect(P.sample(r, 0.5)!.pos[0]).toBeCloseTo(5); expect(P.sample(r, -5)!.pos[0]).toBe(0); expect(P.sample(r, 9)!.pos[0]).toBe(10); expect(P.sample(r, 0.25)!.throttle).toBeCloseTo(0.25); });
	it('empty replay samples null', () => { expect(P.sample(P.newReplay(), 1)).toBeNull(); });
	it('slerp output stays unit length', () => { const r = P.newReplay(); P.record(r, { ...key(0, 0), q: [0, 0, 0, 1] }); P.record(r, { ...key(1, 1), q: [0, Math.sin(1), 0, Math.cos(1)] }); const q = P.sample(r, 0.5)!.q; expect(Math.hypot(...q)).toBeCloseTo(1); });
});
describe('replay editor', () => {
	const r = P.newReplay(); for (let t = 0; t <= 10; t++) P.record(r, key(t, t));
	it('starts as one chase cut of full length', () => { const c = P.newCuts(r); expect(c).toHaveLength(1); expect(P.filmSeconds(c)).toBeCloseTo(10); });
	it('split keeps total length and speed changes alter film time', () => { let c = P.split(P.newCuts(r), 4); expect(c).toHaveLength(2); expect(P.filmSeconds(c)).toBeCloseTo(10); c = P.setSpeed(c, 0, 2); expect(P.filmSeconds(c)).toBeCloseTo(2 + 6); });
	it('split at the edges does nothing; remove keeps one cut', () => { const c = P.newCuts(r); expect(P.split(c, 0.01)).toHaveLength(1); expect(P.remove(c, 0)).toHaveLength(1); });
	it('film time maps back to replay time', () => { let c = P.split(P.newCuts(r), 4); c = P.setSpeed(c, 0, 2); expect(P.atFilm(c, 1)).toEqual({ i: 0, t: 2 }); expect(P.atFilm(c, 3)!.i).toBe(1); expect(P.atFilm(c, 99)).toBeNull(); });
	it('camera can be set per cut', () => { expect(P.setCam(P.split(P.newCuts(r), 5), 1, 'orbit')[1].cam).toBe('orbit'); });
});
