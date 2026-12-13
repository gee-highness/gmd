import { describe, expect, it } from 'vitest';
import { scoop, scoopArea } from './scoop';
describe('scoop', () => {
	it('only gas giants, and only in the thin band', () => { expect(scoop('Earth', 1e5, 8000, 'kestrel', 1).kgPerS).toBe(0); expect(scoop('Jupiter', 5e6, 8000, 'kestrel', 1).inBand).toBe(false); });
	it('finds a band over Jupiter: more fuel lower down, but hotter', () => {
		const a = [0, 5e4, 1e5, 2e5, 3e5, 5e5].map((h) => ({ h, s: scoop('Jupiter', -h + 4e5, 7000, 'gleaner', 2) })); const band = a.filter((x) => x.s.inBand);
		expect(band.length).toBeGreaterThan(0); const lo = band[band.length - 1].s, hi = band[0].s; expect(lo.kgPerS).toBeGreaterThanOrEqual(hi.kgPerS); expect(lo.heatPerS).toBeGreaterThanOrEqual(hi.heatPerS);
	});
	it('a gleaner out-scoops a kestrel; coolers cut heat', () => { expect(scoopArea('gleaner')).toBeGreaterThan(scoopArea('kestrel') * 5); const h1 = scoop('Saturn', 1e5, 8000, 'gleaner', 0).heatPerS, h2 = scoop('Saturn', 1e5, 8000, 'gleaner', 4).heatPerS; expect(h2).toBeLessThanOrEqual(h1); });
});
