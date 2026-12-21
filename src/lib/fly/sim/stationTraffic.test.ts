import { describe, expect, it } from 'vitest';
import { craftAt } from './stationTraffic';

describe('station traffic', () => {
	it('is deterministic and moves continuously', () => {
		expect(craftAt(100, 1, 4)).toEqual(craftAt(100, 1, 4));
		let last = craftAt(0, 0, 4).pos; for (let t = 1; t < 600; t++) { const p = craftAt(t, 0, 4).pos; expect(Math.hypot(p[0] - last[0], p[1] - last[1], p[2] - last[2])).toBeLessThan(120); last = p; }
	});
	it('arrives, waits near the station and leaves', () => {
		const states = new Set<string>(); let nearest = 1e9, farthest = 0;
		for (let t = 0; t < 600; t += 2) { const c = craftAt(t, 2, 4); states.add(c.state); const r = Math.hypot(...c.pos); nearest = Math.min(nearest, r); farthest = Math.max(farthest, r); }
		expect([...states].sort()).toEqual(['inbound', 'outbound', 'waiting']); expect(nearest).toBeLessThan(200); expect(farthest).toBeGreaterThan(2500);
	});
	it('slows to a stop while waiting', () => { for (let t = 0; t < 600; t++) { const c = craftAt(t, 0, 3); if (c.state === 'waiting') expect(c.speed).toBe(0); } });
});
