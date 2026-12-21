import { describe, expect, it } from 'vitest';
import { beacon } from './burnFx';

describe('station beacon', () => {
	it('flashes faster as you close, and goes steady green when docked', () => {
		const flashes = (r: number) => { let n = 0, was = false; for (let t = 0; t < 10; t += 0.02) { const on = beacon(t, r, false).level > 0.5; if (on && !was) n++; was = on; } return n; };
		expect(flashes(100)).toBeGreaterThan(flashes(1000)); expect(flashes(1000)).toBeGreaterThan(flashes(20_000));
		const d = beacon(3, 10, true); expect(d.mode).toBe('docked'); expect(d.rgb[1]).toBeGreaterThan(d.rgb[0]); expect(d.level).toBeGreaterThan(0.4);
	});
	it('turns green for the last stretch of the approach', () => { expect(beacon(0, 50, false).rgb[1]).toBeGreaterThan(0.9); expect(beacon(0, 500, false).rgb[0]).toBe(1); });
});
