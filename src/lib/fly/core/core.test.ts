import { describe, expect, it, vi } from 'vitest';
import { STEP, advance, newClock } from './clock';
import { createBus } from './events';
import { createWorld } from './ecs';

describe('fixed step clock', () => {
	it('runs 120 steps for one second of frames and drops time after a stall', () => {
		const c = newClock(); let n = 0;
		for (let i = 0; i < 60; i++) advance(c, 1 / 60, () => n++);
		expect(n).toBe(120); expect(c.simTime).toBeCloseTo(1, 9);
		advance(c, 30, () => n++); expect(n).toBe(132); expect(c.acc).toBe(0);
		expect(advance(c, STEP / 2, () => n++)).toBeCloseTo(0.5, 6);
	});
});
describe('event bus', () => {
	it('delivers, unsubscribes and survives a throwing handler', () => {
		const err = vi.fn(), seen: number[] = [], bus = createBus<{ n: number }>(err);
		bus.on('n', () => { throw new Error('x'); }); const off = bus.on('n', (v) => seen.push(v));
		bus.emit('n', 1); off(); bus.emit('n', 2);
		expect(seen).toEqual([1]); expect(err).toHaveBeenCalledTimes(2);
	});
});
describe('entities', () => {
	it('queries by components and forgets despawned entities', () => {
		const w = createWorld(), pos = w.define<number>('pos'), vel = w.define<number>('vel');
		const a = w.spawn(), b = w.spawn(); w.add(a, pos, 1); w.add(b, pos, 2); w.add(b, vel, 3);
		expect(w.query(pos, vel)).toEqual([b]); w.despawn(b); expect(w.query(pos)).toEqual([a]); expect(() => w.add(b, pos, 1)).toThrow();
	});
});
