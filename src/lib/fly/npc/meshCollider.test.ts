import { describe, expect, it } from 'vitest';
import { meshCollider } from './meshCollider';

/** A ball of vertices with outward normals. */
const ball = (n: number, r: number) => { const pos: number[] = [], nrm: number[] = []; for (let i = 0; i < n; i++) { const t = Math.acos(1 - 2 * ((i + 0.5) / n)), p = Math.PI * (1 + Math.sqrt(5)) * i, x = Math.sin(t) * Math.cos(p), y = Math.cos(t), z = Math.sin(t) * Math.sin(p); pos.push(x * r, y * r, z * r); nrm.push(x, y, z); } return { pos, nrm }; };

describe('mesh collider', () => {
	const { pos, nrm } = ball(6000, 0.1), col = meshCollider(pos, nrm, 0.004);
	it('pushes a point that is inside out to the margin above the surface', () => {
		const p = [0, 0.095, 0]; expect(col.push(p, 0)).toBe(true); expect(Math.hypot(...p)).toBeGreaterThan(0.1); expect(Math.hypot(...p)).toBeLessThan(0.11);
	});
	it('leaves points alone that are clear of the surface, near or far', () => {
		for (const q of [[0, 0.2, 0], [0.5, 0.5, 0.5], [0, -3, 0], [0.1, 0.06, 0.1]]) { const p = [...q]; expect(col.push(p, 0)).toBe(false); expect(p).toEqual(q); }
	});
	it('works at an offset into an array', () => {
		const p = [9, 9, 9, 0, 0.098, 0]; expect(col.push(p, 3)).toBe(true); expect(p.slice(0, 3)).toEqual([9, 9, 9]);
	});
	it('is quick for points far from the mesh (the common case for hair tips)', () => {
		const p = [0.8, 0.8, 0.8], t0 = performance.now(); for (let i = 0; i < 200000; i++) col.push(p, 0); expect(performance.now() - t0).toBeLessThan(300);
	});
});
