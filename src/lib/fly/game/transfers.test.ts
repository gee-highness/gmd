import { describe, expect, it } from 'vitest';
import { distanceKm, gameJd, hohmann, lightMinutes, transfer, windowQuality } from './transfers';

describe('transfers use the real solar-system engine', () => {
	it('Earth–Mars Hohmann: ~259 days, ~5.6 km/s total, target leads by ~44°', () => {
		const h = hohmann(1, 1.524); expect(h.days).toBeGreaterThan(255); expect(h.days).toBeLessThan(264); expect(h.dvTotalKmS).toBeGreaterThan(5.3); expect(h.dvTotalKmS).toBeLessThan(6); expect(h.leadDeg).toBeGreaterThan(40); expect(h.leadDeg).toBeLessThan(48);
	});
	it('real Earth–Mars distance in 2185 stays inside its physical range 0.37–2.7 AU, and the Moon is 356–407 thousand km away', () => {
		for (let d = 0; d < 1500; d += 90) { const au = distanceKm('Earth', 'Mars', gameJd(d)) / 149_597_870.7; expect(au).toBeGreaterThan(0.36); expect(au).toBeLessThan(2.7); const m = distanceKm('Earth', 'Moon', gameJd(d)); expect(m).toBeGreaterThan(350_000); expect(m).toBeLessThan(410_000); }
	});
	it('light takes ~3–22 minutes to Mars and the launch window comes round about every 26 months', () => {
		const lm = lightMinutes(distanceKm('Earth', 'Mars', gameJd(0))); expect(lm).toBeGreaterThan(3); expect(lm).toBeLessThan(23);
		let best = 0, bestDay = 0, second = 0, secondDay = -999;
		const q: number[] = []; for (let d = 0; d < 1700; d += 5) q.push(windowQuality('Earth', 'Mars', gameJd(d)));
		for (let i = 0; i < q.length; i++) if (q[i] > best) { best = q[i]; bestDay = i * 5; }
		for (let i = 0; i < q.length; i++) if (Math.abs(i * 5 - bestDay) > 400 && q[i] > second) { second = q[i]; secondDay = i * 5; }
		expect(best).toBeGreaterThan(0.9); expect(Math.abs(Math.abs(secondDay - bestDay) - 780)).toBeLessThan(60);
	});
	it('a Mars run pays more and burns more fuel than a Moon run; an off-window departure burns more than an on-window one', () => {
		const jd = gameJd(100), mars = transfer('Earth', 'Mars', jd), moon = transfer('Earth', 'Moon', jd);
		expect(mars.payout).toBeGreaterThan(moon.payout); expect(mars.fuelUnits).toBeGreaterThan(moon.fuelUnits); expect(mars.dust).toBeGreaterThanOrEqual(0); expect(mars.dust).toBeLessThanOrEqual(1);
		let on: ReturnType<typeof transfer> | null = null, off: ReturnType<typeof transfer> | null = null;
		for (let d = 0; d < 800; d += 10) { const t = transfer('Earth', 'Mars', gameJd(d)); if (!on || t.windowQuality > on.windowQuality) on = t; if (!off || t.windowQuality < off.windowQuality) off = t; }
		expect(off!.fuelUnits).toBeGreaterThan(on!.fuelUnits);
	});
});
