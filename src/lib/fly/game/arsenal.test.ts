import { describe, expect, it } from 'vitest';
import { ARMS, armOf, loaded, pull, reload, scatter, tick } from './arsenal';

describe('hand weapons', () => {
	it('has a range of weapons with distinct jobs', () => {
		expect(ARMS.length).toBeGreaterThanOrEqual(8);
		expect(new Set(ARMS.map((a) => a.id)).size).toBe(ARMS.length);
		expect(armOf('scatter')!.pellets).toBeGreaterThan(5);
		expect(armOf('rail')!.range).toBeGreaterThan(armOf('pistol')!.range * 3);
	});
	it('fires, waits for its rate, and empties its magazine then reloads', () => {
		const a = armOf('pistol')!; let t = loaded(a);
		let r = pull(t, a); expect(r.fired).toBe(true); t = r.t;
		expect(pull(t, a).fired).toBe(false); // still cooling
		t = tick(t, a, a.every + 0.01); expect(pull(t, a).fired).toBe(true);
		let shots = 0; t = loaded(a);
		for (let i = 0; i < 100; i++) { r = pull(t, a); if (r.fired) shots++; t = tick(r.t, a, a.every + 0.01); }
		expect(shots).toBeGreaterThan(a.mag); // it reloaded and kept going
	});
	it('reloads by hand, and not when full or already reloading', () => {
		const a = armOf('rifle')!; let t = loaded(a);
		expect(reload(t, a)).toBe(t); t = pull(t, a).t; t = reload(tick(t, a, 1), a); expect(t.reloading).toBeGreaterThan(0);
		t = tick(t, a, a.reload + 0.1); expect(t.mag).toBe(a.mag);
	});
	it('scatters pellets inside the cone, and one bolt goes dead ahead for the pistol', () => {
		const s = armOf('scatter')!, dirs = scatter([0, 0, 1], s, 7);
		expect(dirs).toHaveLength(s.pellets);
		for (const d of dirs) { expect(Math.hypot(...d)).toBeCloseTo(1, 5); expect(Math.acos(d[2])).toBeLessThanOrEqual(s.spread + 1e-6); }
		expect(new Set(dirs.map((d) => d.join())).size).toBeGreaterThan(1);
		expect(scatter([0, 0, 1], { ...armOf('rail')!, spread: 0 }, 1)[0]).toEqual([0, 0, 1]);
	});
});
