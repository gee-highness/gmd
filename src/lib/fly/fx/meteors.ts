// Meteor showers: a few nights a year the sky has streaks in it. Pure schedule plus a small streak pool for the renderer.
export interface Shower { name: string; /** day of year the peak falls on */ peak: number; /** half-width in days */ width: number; /** streaks per minute at the peak */ rate: number }
export const SHOWERS: Shower[] = [
	{ name: 'the Quadrantids', peak: 3, width: 1.5, rate: 40 }, { name: 'the Lyrids', peak: 112, width: 2, rate: 20 }, { name: 'the Perseids', peak: 224, width: 4, rate: 60 },
	{ name: 'the Orionids', peak: 294, width: 3, rate: 25 }, { name: 'the Leonids', peak: 321, width: 2, rate: 30 }, { name: 'the Geminids', peak: 348, width: 3, rate: 70 },
];
/** The shower active on this day of the year (0-based, fractional ok) and how strong it is (0…1 of its peak rate), or null. */
export function showerOn(dayOfYear: number): { shower: Shower; strength: number } | null {
	for (const s of SHOWERS) { const d = Math.abs(dayOfYear - s.peak); if (d <= s.width) return { shower: s, strength: Math.max(0.1, 1 - d / s.width) }; }
	return null;
}
/** Streaks per second to spawn in view: zero by day, none when the sky is cloudy, thinner when the Moon is bright. */
export const spawnRate = (ratePerMin: number, strength: number, starVisibility: number, cloud: number): number => (starVisibility < 0.3 ? 0 : (ratePerMin / 60) * strength * starVisibility * (1 - cloud));
export const dayOfYear = (jd: number): number => { const t = new Date((jd - 2440587.5) * 86400000), y0 = Date.UTC(t.getUTCFullYear(), 0, 1); return (t.getTime() - y0) / 86400000; };

export interface Streak { x: number; y: number; z: number; dx: number; dy: number; dz: number; life: number; age: number }
/** Make one streak across the sky above the camera: a start on the upper hemisphere and a direction down and sideways. `r1…r4` are random numbers in [0,1). */
export function newStreak(r1: number, r2: number, r3: number, r4: number): Streak {
	const az = r1 * Math.PI * 2, el = 0.25 + r2 * 0.9, d = 1000, az2 = az + (r3 - 0.5) * 1.2;
	return { x: Math.cos(az) * Math.cos(el) * d, y: Math.sin(el) * d, z: Math.sin(az) * Math.cos(el) * d, dx: (Math.cos(az2) - Math.cos(az)) * 700, dy: -(0.15 + r4 * 0.4) * 700, dz: (Math.sin(az2) - Math.sin(az)) * 700, life: 0.5 + r4 * 0.6, age: 0 };
}
