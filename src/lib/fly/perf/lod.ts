// src/lib/fly/perf/lod.ts - five levels of detail chosen by how big something looks (docs/fly/33, docs/fly/34).
// Level 0 is the finest (close), level 4 the cheapest (a dot on the horizon). The choice has hysteresis so an object on a
// boundary does not flicker between two meshes, and one function serves planets, stations, ships, debris and any other object.
export const LOD_LEVELS = 5;
/** Angular radius (radians) above which each level applies: level 0 above 0.25 rad, level 1 above 0.05, ... level 4 below 0.0015. */
export const LOD_EDGES = [0.25, 0.05, 0.01, 0.0015] as const;
/** Sphere grid (longitude x latitude segments) for each level. */
export const SPHERE_LODS: ReadonlyArray<readonly [number, number]> = [[384, 192], [96, 48], [48, 24], [24, 12], [12, 6]];
/** Fraction of full detail (particles, extras, update rate) for each level. */
export const LOD_DETAIL = [1, 0.6, 0.35, 0.15, 0.05] as const;

/** The level for an object of this radius at this distance (both metres). `prev` adds hysteresis (±15 %). */
export function lodFor(radius: number, distance: number, prev = -1, bias = 1): number {
	const ang = Math.atan2(Math.max(0, radius), Math.max(1e-6, distance)) * bias;
	let lv = LOD_LEVELS - 1;
	for (let i = 0; i < LOD_EDGES.length; i++) {
		let edge = LOD_EDGES[i]!;
		if (prev >= 0) edge *= prev <= i ? 0.85 : 1.15; // already at this level or finer: keep it a little longer
		if (ang >= edge) { lv = i; break; }
	}
	return lv;
}
/** The quality bias for the performance governor: stage 0 = 1, each stage drops detail one notch sooner. */
export const lodBias = (stage: number) => Math.pow(0.6, Math.max(0, stage));

/** Lazily made, shared geometry per level for any generator. */
export function lodCache<T>(make: (level: number) => T): (level: number) => T {
	const list: (T | undefined)[] = [];
	return (level) => (list[level] ??= make(level));
}
