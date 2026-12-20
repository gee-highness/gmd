// src/lib/fly/sim/touchdown.ts
// What happens when a ship meets the ground on any world, and where the flat ground is. Limits follow real landers: the
// Apollo lunar module was built for about 3 m/s down, 1.2 m/s sideways and 12° of slope; ships here are a little tougher.

export interface Contact { /** speed into the ground, m/s */ down: number; /** speed along the ground, m/s */ side: number; /** ship's up against the ground's, degrees */ tilt: number; /** ground slope, degrees */ slope: number }
export type Grade = 'soft' | 'firm' | 'hard' | 'crash';
export interface Touchdown { grade: Grade; /** hull lost, 0…1 */ damage: number; /** upward speed it rebounds with, m/s */ bounce: number; /** what was wrong, for the pilot */ why: string }

const LIMITS = { down: [2, 4, 12], side: [1.5, 4, 12], tilt: [8, 18, 45], slope: [10, 18, 38] } as const;
const WHY = { down: 'came down too fast', side: 'slid sideways', tilt: 'touched down tilted', slope: 'ground too steep' } as const;

export function touchdown(c: Contact): Touchdown {
	let worst = 0, why = '', over = 0;
	for (const k of ['down', 'side', 'tilt', 'slope'] as const) {
		const v = Math.abs(c[k]), [soft, firm, hard] = LIMITS[k], level = v <= soft ? 0 : v <= firm ? 1 : v <= hard ? 2 : 3;
		if (level > worst || (level === worst && level > 0 && (v - firm) / (hard - firm) > over)) { worst = level; why = WHY[k]; over = (v - firm) / (hard - firm); }
	}
	/* the two speeds add up: 10 down and 10 sideways is a 14 m/s hit */
	if (worst < 3 && Math.hypot(c.down, c.side) > LIMITS.down[2]) { worst = 3; why = WHY.down; }
	const grade = (['soft', 'firm', 'hard', 'crash'] as const)[worst]!;
	return { grade, damage: grade === 'hard' ? Math.min(0.4, 0.05 + 0.25 * Math.max(0, over)) : grade === 'crash' ? 1 : 0, bounce: grade === 'hard' ? 0.2 * Math.max(0, c.down) : 0, why };
}

/** Height of the ground at a spot `east`, `north` metres from here. */
export type Ground = (east: number, north: number) => number;

/** Slope of the ground at a spot, degrees, measured over a ship's footprint. */
export function slopeAt(g: Ground, east = 0, north = 0, span = 12): number {
	const dx = (g(east + span, north) - g(east - span, north)) / (2 * span), dy = (g(east, north + span) - g(east, north - span)) / (2 * span);
	return (Math.atan(Math.hypot(dx, dy)) * 180) / Math.PI;
}

/** The nearest spot flat enough to stand on, looking outwards to `reach` metres; here if it already is. */
export function flatSpot(g: Ground, reach = 400, good = 7): { east: number; north: number; slope: number } {
	let best = { east: 0, north: 0, slope: slopeAt(g) };
	if (best.slope <= good) return best;
	for (let r = reach / 8; r <= reach; r += reach / 8) {
		for (let i = 0; i < 12; i++) {
			const a = (i / 12) * 2 * Math.PI, east = r * Math.sin(a), north = r * Math.cos(a), slope = slopeAt(g, east, north);
			if (slope < best.slope) best = { east, north, slope };
		}
		if (best.slope <= good) break;
	}
	return best;
}
