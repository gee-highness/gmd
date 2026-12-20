// src/lib/fly/sim/approach.ts
// Coming down to a site after a jump, flown in full instead of cut: drop out high and off to one side, swing the tail round
// and burn to brake, pitch over level as the site comes up, put the legs down, and hand over a short way above it. Worked in
// the ground's own directions (up, and `ahead` = the way in), so it is the same on any world, spinning or not.

export type V3 = [number, number, number];
export interface Approach { /** height of the drop-out above the ground, m */ high: number; /** distance back from the site, m */ back: number; seconds: number }
export const END_HEIGHT = 1500;

export const approachTo = (radiusM: number): Approach => {
	const high = Math.min(160_000, Math.max(30_000, radiusM * 0.04));
	return { high, back: high * 1.6, seconds: 28 };
};

const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * t * (t * (t * 6 - 15) + 10); };

/** Where the ship is at fraction `p` of the approach, as metres ahead of the drop-out side (negative = still short) and height. */
export function approachPath(a: Approach, p: number): { along: number; height: number } {
	const u = 1 - (1 - Math.min(1, Math.max(0, p))) ** 2.4, v = 1 - u; // fast when it drops out, at rest at the end
	const along = v * v * v * -a.back + 3 * v * v * u * -a.back * 0.45 + 3 * v * u * u * -a.back * 0.04;
	const height = v * v * v * a.high + 3 * v * v * u * a.high * 0.72 + 3 * v * u * u * a.high * 0.22 + u * u * u * END_HEIGHT;
	return { along, height };
}

export interface ApproachPose { /** main engine 0…1 */ burn: number; /** legs 0…1 */ gear: number; /** what the ship is doing, for the pilot */ says: string }
export function approachPose(p: number): ApproachPose {
	return {
		burn: smooth(0.28, 0.34, p) * (1 - smooth(0.66, 0.72, p)),
		gear: smooth(0.86, 0.96, p),
		says: p < 0.14 ? 'Out of the jump: coming in high' : p < 0.3 ? 'Turning tail first to brake' : p < 0.7 ? 'Braking burn' : p < 0.86 ? 'Pitching level over the site' : 'Legs down, settling in',
	};
}

/** The nose direction, given the ground's up and the way in (both unit). The ship turns over in the up/ahead plane: nose up and
 *  round to brake tail first, later back the same way to fly in level. */
export function approachNose(p: number, up: V3, ahead: V3): V3 {
	const flip = smooth(0.14, 0.3, p), back = smooth(0.7, 0.86, p);
	const a = Math.PI * (flip - back) - 0.14 * (1 - smooth(0, 0.14, p)) + 0.12 * flip * (1 - back), c = Math.cos(a), sn = Math.sin(a);
	return [ahead[0] * c + up[0] * sn, ahead[1] * c + up[1] * sn, ahead[2] * c + up[2] * sn];
}
