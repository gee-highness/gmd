// src/lib/fly/earth/future/lanes.ts
// The maths of the sky-lane traffic, kept pure so it is unit-tested; traffic.ts mirrors it in GLSL. Cars live on a fixed global grid of
// lanes (spacing LANE_M) and loop around the ship inside a window of ±RANGE_M, so a constant number of cars fills the sky wherever the
// ship goes, with no per-car CPU work.

export const RANGE_M = 1440;
export const LANE_M = 160;
export const PERIOD_M = 2 * RANGE_M; // a whole number of lanes (18)
export const LANES_PER_AXIS = PERIOD_M / LANE_M;

/** Wraps `x` into [−R, R) (the same as GLSL `mod(x + R, 2R) − R`). */
export const wrapRange = (x: number, r = RANGE_M): number => ((((x + r) % (2 * r)) + 2 * r) % (2 * r)) - r;

/** Position of a car relative to the ship, metres east and north, given its lane and the ship's global lane coordinates. */
export function carOffset(axis: 0 | 1, laneOffset: number, phase: number, speed: number, t: number, shipE: number, shipN: number): { east: number; north: number; fade: number } {
	const gA = axis === 0 ? shipE : shipN, gC = axis === 0 ? shipN : shipE;
	const along = wrapRange(phase + speed * t - gA);
	const cross = wrapRange(laneOffset - gC);
	const edge = Math.max(Math.abs(along), Math.abs(cross)) / RANGE_M;
	const fade = edge >= 1 ? 0 : edge <= 0.8 ? 1 : (1 - edge) / 0.2;
	return axis === 0 ? { east: along, north: cross, fade } : { east: cross, north: along, fade };
}

/** Deterministic car table (what the instance attributes hold): axis, lane offset, phase, signed speed, height layer (m above ground), bob phase. */
export interface CarSpec { axis: 0 | 1; laneOffset: number; phase: number; speed: number; height: number; bob: number; hue: number }
export function makeCars(n: number, rnd: () => number): CarSpec[] {
	const out: CarSpec[] = [];
	const layersEW = [140, 230], layersNS = [185, 285];
	for (let i = 0; i < n; i++) {
		const axis = (rnd() < 0.5 ? 0 : 1) as 0 | 1;
		const lane = Math.floor(rnd() * LANES_PER_AXIS);
		const dir = lane % 2 === 0 ? 1 : -1; // lanes alternate direction like carriageways
		const layers = axis === 0 ? layersEW : layersNS;
		out.push({ axis, laneOffset: lane * LANE_M, phase: rnd() * PERIOD_M, speed: dir * (20 + rnd() * 30), height: layers[rnd() < 0.5 ? 0 : 1] + (rnd() - 0.5) * 8, bob: rnd(), hue: rnd() });
	}
	return out;
}
