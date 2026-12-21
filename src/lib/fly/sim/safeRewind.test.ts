import { describe, expect, it } from 'vitest';
import { createMemory } from '../game/rewind';
import { makeSafe } from './safeRewind';
import { groundVelocity, surfaceOf, surfacePoint, type SpaceState } from './spaceflight';

const jd = 2461000;
function at(h: number, down: number): SpaceState {
	const pos = surfacePoint('Earth', jd, 47, 8, h), g = groundVelocity('Earth', jd, pos), r = Math.hypot(...pos);
	return { jd, ref: 'Earth', pos, vel: [g[0] - (pos[0] / r) * down, g[1] - (pos[1] / r) * down, g[2] - (pos[2] / r) * down], landed: null } as SpaceState;
}

describe('going back ten seconds', () => {
	it('counts flight time, not the time spent looking at the crash screen', () => {
		const m = createMemory<number>();
		for (let t = 0; t <= 30; t++) m.record(t, () => t);
		expect(m.back(95, 10)).toBe(21); // crashed at 30, pressed a minute later
	});
	it('stops a dive near the ground and leaves room to fly', () => {
		const s = at(60, 90);
		expect(makeSafe(s)).toBe(true);
		const sf = surfaceOf(s)!;
		expect(sf.agl).toBeGreaterThanOrEqual(199);
		expect(sf.speed).toBeLessThan(0.1);
	});
	it('stops a high dive that would hit within a minute', () => {
		const s = at(12_000, 600);
		expect(makeSafe(s)).toBe(true);
		expect(surfaceOf(s)!.speed).toBeLessThan(0.1);
	});
	it('leaves an orbit alone', () => {
		const s = at(400_000, 0), before = [...s.vel];
		expect(makeSafe(s)).toBe(false);
		expect(s.vel).toEqual(before);
	});
});
