import { describe, expect, it } from 'vitest';
import { COUNTERS, HALL, HALL_START, counterAt, hallStep, type Spot } from './hall';

const walk = (from: Spot, to: Spot) => { let p = from; for (let i = 0; i < 600 && Math.hypot(to.x - p.x, to.z - p.z) > 0.3; i++) p = hallStep(p, Math.atan2(to.x - p.x, to.z - p.z), 1, 0, 0.05); return p; };

describe('station concourse', () => {
	it('lets you walk up to every counter and use it', () => {
		for (const c of COUNTERS) expect(counterAt(walk(HALL_START, { x: c.x, z: c.z }))?.id, c.id).toBe(c.id);
	});
	it('never lets you through a wall or a counter', () => {
		for (let yaw = 0; yaw < 6.3; yaw += 0.35) {
			let p = HALL_START;
			for (let i = 0; i < 400; i++) {
				p = hallStep(p, yaw, 1, 0.4, 0.05);
				expect(Math.abs(p.x)).toBeLessThan(HALL.half); expect(p.z).toBeGreaterThan(HALL.back); expect(p.z).toBeLessThan(HALL.front);
				for (const c of COUNTERS.slice(0, 4)) expect(Math.abs(p.x - c.x) < c.w / 2 && Math.abs(p.z - c.z) < c.d / 2).toBe(false);
			}
		}
	});
});
