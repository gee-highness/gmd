/**
 * What the air lets a person see. Far things lose contrast into the colour of the horizon, more in rain, snow and mist, less the
 * higher you are, because most of the dust and water sits in the lowest couple of kilometres. No air, no haze: the Moon stays sharp.
 */
import type * as T from 'three';

/** how far a person can make things out near the ground, m, in clear air */
const CLEAR: Record<string, number> = { Earth: 45_000, Mars: 30_000, Titan: 6_000, Venus: 1_200 };
/** thickness of the dusty, damp bottom layer and of the air as a whole, m */
const DUST_H = 1_200, AIR_H = 8_000, AIR_ALONE = 200_000;

export interface Sky { rain?: number; snow?: number; fog?: number; cover?: number }

/** Meteorological visibility at ground level, m. */
export function visibility(body: string, w: Sky = {}): number {
	const clear = CLEAR[body]; if (!clear) return Number.POSITIVE_INFINITY;
	let v = clear * (1 - 0.3 * (w.cover ?? 0));
	v = Math.min(v, clear + (8_000 - clear) * Math.min(1, w.rain ?? 0), clear + (2_500 - clear) * Math.min(1, w.snow ?? 0), clear + (600 - clear) * Math.min(1, w.fog ?? 0));
	return v;
}

/** three's FogExp2 density for a viewer `height` m above the ground: the air they are looking down and out through, on average. */
export function hazeDensity(body: string, height: number, w: Sky = {}): number {
	const v = visibility(body, w); if (!Number.isFinite(v)) return 0;
	const h = Math.max(1, height), thin = (H: number) => (H / h) * (1 - Math.exp(-h / H));
	/* 3.912 = the contrast a person can no longer see (2%); the air itself alone would let you see AIR_ALONE */
	const ground = 3.912 / v, air = body === 'Earth' ? 3.912 / AIR_ALONE : 0;
	const beta = Math.max(0, ground - air) * thin(DUST_H) + air * thin(AIR_H);
	return 1.98 * (beta / 3.912); /* exp(-(d·density)²) reaches 2% at the visibility distance */
}

/** Only the ground and what stands on it fades: not the stars, the Sun, other worlds or the ship. Cheap to run now and then. */
export function hazeOnly(scene: T.Object3D, hazed: (T.Object3D | null | undefined)[]): void {
	const keep = new Set(hazed.filter(Boolean));
	const walk = (o: T.Object3D, on: boolean) => {
		const here = on || keep.has(o), m = (o as T.Mesh).material as (T.Material & { fog?: boolean; isShaderMaterial?: boolean }) | T.Material[] | undefined;
		if (m) for (const x of (Array.isArray(m) ? m : [m]) as (T.Material & { fog?: boolean; isShaderMaterial?: boolean })[]) if (!x.isShaderMaterial && x.fog !== undefined && x.fog !== here) { x.fog = here; x.needsUpdate = true; }
		for (const c of o.children) walk(c, here);
	};
	walk(scene, false);
}
