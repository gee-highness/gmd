import { describe, expect, it } from 'vitest';
import { addKey, autoCamera, camAt, clipSeconds, clipTimeAt, createRecorder, fadeAt, frameCount, frameTime, loadClips, outputSeconds, removeKey, sampleAt, saveClips, playWindow, type Clip } from './clip';
const make = (n = 31, ref = 'Earth'): Clip => { const r = createRecorder(30); for (let i = 0; i < n; i++) r.push(i / 30, () => ({ ref, pos: [i * 10, 0, 0], vel: [300, 0, 0], jd: 2461000 + i / 86400 / 30, att: [0, 0, 0, 1], th: i / n, landed: null })); return r.finish('test', 'kestrel', 1000)!; };
const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }; };
describe('clip recorder and playback', () => {
	it('keeps one sample per 1/30 s and stops when full', () => {
		const r = createRecorder(30, 1); let pushed = 0; for (let i = 0; i < 200; i++) { r.push(i / 100, () => ({ ref: 'Earth', pos: [0, 0, 0], vel: [0, 0, 0], jd: 0, att: [0, 0, 0, 1], th: 0, landed: null })); pushed++; }
		expect(r.count).toBeGreaterThan(20); expect(r.count).toBeLessThan(36); expect(r.push(5, () => { throw new Error('should not build'); })).toBe(false); expect(pushed).toBe(200);
		expect(createRecorder().finish('x', 's')).toBeNull();
	});
	it('interpolates position and spins the attitude the short way', () => {
		const c = make(); const m = sampleAt(c, 0.5 / 30)!; expect(m.pos[0]).toBeCloseTo(5, 5); expect(sampleAt(c, -1)!.t).toBe(0); expect(sampleAt(c, 99)!.pos[0]).toBe(300);
		const q = createRecorder(30); q.push(0, () => ({ ref: 'Earth', pos: [0, 0, 0], vel: [0, 0, 0], jd: 0, att: [0, 0, 0, 1], th: 0, landed: null })); q.push(1, () => ({ ref: 'Earth', pos: [0, 0, 0], vel: [0, 0, 0], jd: 0, att: [0, Math.sin(Math.PI / 2), 0, -Math.cos(Math.PI / 2)], th: 0, landed: null }));
		const h = sampleAt(q.finish('q', 's')!, 0.5)!; expect(Math.hypot(...h.att)).toBeCloseTo(1, 5);
	});
	it('does not blend across a change of body', () => { const c = make(10); c.samples[5]!.ref = 'Moon'; expect(sampleAt(c, 4.5 / 30)!.ref).toBe('Earth'); });
	it('trims, speeds up and fades', () => {
		const c = { ...make(), trim: [0.2, 0.8] as [number, number], speed: 2, fadeIn: 0.1, fadeOut: 0.1 };
		expect(clipSeconds(c)).toBeCloseTo(1, 5); expect(playWindow(c)).toEqual([0.2, 0.8]); expect(outputSeconds(c)).toBeCloseTo(0.3, 5); expect(clipTimeAt(c, 0.1)).toBeCloseTo(0.4, 5); expect(clipTimeAt(c, 9)).toBeCloseTo(0.8, 5);
		expect(fadeAt(c, 0)).toBe(0); expect(fadeAt(c, 0.15)).toBe(1); expect(fadeAt(c, 0.3)).toBeCloseTo(0, 5);
		expect(frameCount(c, 30)).toBe(9); expect(frameTime(c, 3, 30)).toBeCloseTo(0.4, 5); expect(playWindow({ ...c, trim: [0.5, 0.5] })[1] - 0.5).toBeCloseTo(0.1, 5);
	});
	it('directs the camera between keys, the short way round', () => {
		expect(camAt([], 1)).toBeNull(); let c = make(); c = addKey(c, { t: 0, yaw: 3, pitch: 0, dist: 1, fov: 50 }); c = addKey(c, { t: 1, yaw: -3, pitch: 0.4, dist: 2, fov: 70 });
		const m = camAt(c.cam, 0.5)!; expect(Math.abs(m.yaw)).toBeGreaterThan(3); expect(m.dist).toBeCloseTo(1.5, 5); expect(m.fov).toBeCloseTo(60, 5);
		expect(camAt(c.cam, -5)!.yaw).toBe(3); expect(removeKey(c, 1).cam).toHaveLength(1); expect(addKey(c, { t: 1.05, yaw: 0, pitch: 0, dist: 1, fov: 0 }).cam).toHaveLength(2);
		for (const s of ['orbit', 'pushin', 'sweep', 'low'] as const) { const k = autoCamera(c, s); expect(k.length).toBeGreaterThan(1); expect(k.every((x) => Number.isFinite(x.yaw + x.pitch + x.dist))).toBe(true); }
	});
	it('saves clips on the device and drops the oldest when it must', () => {
		const s = mem(); const a = make(), b = { ...make(), id: 'b' }; expect(saveClips(s, [a, b])).toBe(2); const back = loadClips(s); expect(back).toHaveLength(2); expect(back[1]!.id).toBe('b'); expect(back[0]!.samples).toHaveLength(31);
		const full = { getItem: () => null, setItem: () => { throw new Error('quota'); } }; expect(saveClips(full, [a, b])).toBe(0); expect(loadClips({ getItem: () => 'garbage' })).toEqual([]);
	});
});
