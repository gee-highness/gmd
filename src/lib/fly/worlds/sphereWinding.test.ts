import { describe, expect, it } from 'vitest';
import { latLonSphere } from './render';

describe('the planet sphere', () => {
	it('faces outwards, so you see the side in front of you and not the inside of the far one', () => {
		const { pos, idx } = latLonSphere(32, 16), at = (i: number) => [pos[i * 3]!, pos[i * 3 + 1]!, pos[i * 3 + 2]!];
		let inward = 0;
		for (let t = 0; t < idx.length; t += 3) {
			const [a, b, c] = [at(idx[t]!), at(idx[t + 1]!), at(idx[t + 2]!)], u = [0, 1, 2].map((k) => b![k]! - a![k]!), v = [0, 1, 2].map((k) => c![k]! - a![k]!);
			const n = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!];
			if (n[0]! * (a![0]! + b![0]! + c![0]!) + n[1]! * (a![1]! + b![1]! + c![1]!) + n[2]! * (a![2]! + b![2]! + c![2]!) < -1e-9) inward++;
		}
		expect(inward).toBe(0);
	});
});
