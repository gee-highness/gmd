import { describe, expect, it } from 'vitest';
import { dustVisibility, guide, targetSink } from './padguide';

describe('pad guidance', () => {
	it('asks for a gentler sink near the ground', () => { expect(targetSink(1000)).toBeGreaterThan(targetSink(20)); expect(targetSink(0)).toBeCloseTo(0.8); });
	it('says to slow down, and which way to slide', () => {
		const g = guide({ agl: 50, vertical: -30, east: 120, north: -40, throttle: 0, airless: true });
		expect(g.sinkCue).toBe('slow down'); expect(g.slide).toBe('slide north-west 126 m'); expect(g.onPad).toBe(false);
		expect(guide({ agl: 50, vertical: -targetSink(50), east: 1, north: 1, throttle: 0, airless: true })).toMatchObject({ sinkCue: 'on profile', slide: 'over the pad', onPad: true });
	});
	it('blows dust over the view only when thrusting low, worse without air', () => {
		expect(dustVisibility(200, 1, true)).toBe(1); expect(dustVisibility(5, 0, true)).toBe(1);
		expect(dustVisibility(5, 0.8, true)).toBeLessThan(dustVisibility(5, 0.8, false)); expect(dustVisibility(0, 1, true)).toBeGreaterThan(0.1);
	});
});
