import { describe, expect, it } from 'vitest';
import { clearEarthMap, classify, earthMapReady, earthSample, setEarthMap } from './earthMap';
import { heightAt } from './terrain';

// a tiny 36 × 18 "Earth": blue sea everywhere except a tan-and-green continent from lon -60…0, lat 0…45 with a dark rugged ridge at lon -30
function tiny(): Uint8Array {
	const w = 36, h = 18, px = new Uint8Array(w * h * 4);
	for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
		const lon = -180 + (x + 0.5) * 10, lat = 90 - (y + 0.5) * 10, k = (y * w + x) * 4; let c = [10, 40, 110];
		if (lon > -60 && lon < 0 && lat > 0 && lat < 45) c = lon > -35 && lon < -25 ? [(x + y) % 2 ? 60 : 130, 60, 45] : [180, 150, 100];
		px.set([c[0]!, c[1]!, c[2]!, 255], k);
	}
	return px;
}
describe('earthMap', () => {
	it('classifies sea, land and snow from colour', () => {
		expect(classify(10, 40, 110).land).toBe(0);
		expect(classify(180, 150, 100).land).toBe(1);
		expect(classify(235, 240, 245).snow).toBe(1);
	});
	it('is flat until a map is set, then land stands above a flat sea', () => {
		clearEarthMap(); expect(earthMapReady()).toBe(false); expect(heightAt('Earth', 20, -45)).toBe(0);
		setEarthMap(tiny(), 36, 18); expect(earthMapReady()).toBe(true);
		expect(earthSample(20, -45)!.land).toBeGreaterThan(0.9); expect(earthSample(-30, 100)!.land).toBeLessThan(0.1);
		let land = 0; for (let i = 0; i < 40; i++) land += heightAt('Earth', 10 + i * 0.7, -50 + i * 0.9);
		expect(land / 40).toBeGreaterThan(50);
		expect(heightAt('Earth', -30, 100)).toBe(0); expect(heightAt('Earth', 20, 120)).toBe(0);
		expect(heightAt('Earth', 20, -45, 0)).toBe(heightAt('Earth', 20, -45, 0)); // deterministic
		clearEarthMap();
	});
	it('samples stay in range and the sea has no relief', () => {
		setEarthMap(tiny(), 36, 18);
		for (let la = -80; la <= 80; la += 7) for (let lo = -175; lo <= 175; lo += 11) { const m = earthSample(la, lo)!; expect(m.rough).toBeGreaterThanOrEqual(0); expect(m.rough).toBeLessThanOrEqual(1); expect(m.base).toBeGreaterThanOrEqual(0); expect(m.base).toBeLessThan(2500); }
		clearEarthMap();
	});
});
