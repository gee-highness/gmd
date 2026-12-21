// Dust storms on Mars: most of the year the air is clear; a few weeks of each Martian year a regional storm builds, and every few years it goes global.
const SOL_DAYS = 686.98; // a Martian year in Earth days
export interface Storm { strength: number; global: boolean }
/** 0…1 strength of the dust storm on Mars at Julian date jd (0 = clear). Deterministic: the season and the year decide. */
export function stormOn(jd: number): Storm {
	const yr = jd / SOL_DAYS, year = Math.floor(yr), ph = yr - year, hash = Math.abs(Math.sin(year * 12.9898) * 43758.5453) % 1, global = hash > 0.78;
	const start = 0.55 + 0.1 * hash, len = global ? 0.16 : 0.07, u = (ph - start) / len;
	if (u < 0 || u > 1) return { strength: 0, global };
	return { strength: Math.sin(u * Math.PI) * (global ? 1 : 0.55), global };
}
/** How much of the Sun's light still reaches the ground under that storm (0.1…1). */
export const sunThrough = (strength: number): number => Math.max(0.1, 1 - 0.85 * strength);
/** Visibility range in metres under that storm. */
export const visibility = (strength: number): number => 60_000 / (1 + 40 * strength * strength);
