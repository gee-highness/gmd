import { describe, expect, it } from 'vitest';
import { createFrameGraph, createOrigin, fromAxisAngle, IDENTITY, mulQ, rotate } from './frames';

const close = (a: number[], b: number[]) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 9));
describe('frames', () => {
	it('rotates and composes quaternions', () => {
		const q = fromAxisAngle([0, 0, 1], Math.PI / 2);
		close(rotate(q, [1, 0, 0]), [0, 1, 0]); close(rotate(mulQ(q, q), [1, 0, 0]), [-1, 0, 0]);
	});
	it('converts between nested frames both ways and refuses cycles', () => {
		const g = createFrameGraph();
		g.set('ship', { parent: null, pos: [100, 0, 0], rot: fromAxisAngle([0, 0, 1], Math.PI / 2) });
		g.set('seat', { parent: 'ship', pos: [2, 0, 0], rot: IDENTITY });
		close(g.convert([0, 0, 0], 'seat', 'root'), [100, 2, 0]); close(g.convert([100, 2, 0], 'root', 'seat'), [0, 0, 0]);
		expect(() => g.set('ship', { parent: 'seat', pos: [0, 0, 0], rot: IDENTITY })).toThrow('cycle');
	});
	it('moves the origin only past the limit, so large coordinates stay small', () => {
		const o = createOrigin(1000);
		expect(o.follow([500, 0, 0])).toBeNull();
		close(o.follow([1.5e11, 0, 0])!, [1.5e11, 0, 0]); close(o.local([1.5e11 + 1.25, 0, 0]), [1.25, 0, 0]);
	});
});
