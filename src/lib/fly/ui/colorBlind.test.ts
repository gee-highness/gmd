import { describe, expect, it } from 'vitest';
import { MATRIX } from './colorBlind';

describe('colour-vision matrices', () => {
	it('each has 20 numbers, rows keep white white, and none is the identity', () => {
		for (const [k, m] of Object.entries(MATRIX)) {
			const n = m.trim().split(/\s+/).map(Number); expect(n).toHaveLength(20);
			for (let r = 0; r < 3; r++) expect(n[r * 5]! + n[r * 5 + 1]! + n[r * 5 + 2]!).toBeCloseTo(1, 2);
			if (k === 'none') expect(n.slice(0, 4)).toEqual([1, 0, 0, 0]);
		}
	});
});
