// src/lib/fly/sim/avoid.ts - keeping out of things when Wren (or the autopilot) is flying: rising ground and buildings ahead, and
// worlds or ships lying across the course. Pure.
type V3 = [number, number, number];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
const unit = (a: V3): V3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** seconds ahead that are looked at */
export const LOOK = [0.5, 1.5, 3, 5, 8, 12];

/**
 * The climb rate (m/s) needed to pass over what is ahead, or null when the way is clear.
 * `alt` and `ground(t)` are heights above the same datum; `ground(t)` is under the place reached after t seconds at the present
 * speed over the ground. Only things standing up above the ground here count, so an ordinary descent is left alone.
 */
export function climbNeeded(alt: number, climb: number, speed: number, ground: (t: number) => number): number | null {
	if (speed < 3) return null;
	const here = ground(0), margin = 25 + Math.min(150, speed * 0.4);
	let need: number | null = null;
	for (const t of LOOK) {
		const g = ground(t);
		if (g < here + 15 || alt + climb * t >= g + margin) continue;
		const v = (g + margin - alt) / Math.max(0.5, t * 0.7); /* be there early, not at the last moment */
		need = need === null ? v : Math.max(need, v);
	}
	return need;
}

/**
 * A heading that clears a ball (a world, a ship) at `centre` relative to us, if `dir` runs into it before reaching `reach` metres.
 * Returns `dir` itself when it does not.
 */
export function steerRound(dir: V3, centre: V3, radius: number, reach = Infinity): V3 {
	const d = unit(dir), along = dot(centre, d), dist = len(centre);
	if (along <= 0 || dist <= radius || along - radius > reach) return dir;
	const off: V3 = [centre[0] - d[0] * along, centre[1] - d[1] * along, centre[2] - d[2] * along], miss = len(off);
	if (miss >= radius) return dir;
	/* aim at the edge of the ball, on the side we are already passing */
	const out: V3 = miss > 1e-6 ? unit([-off[0], -off[1], -off[2]]) : unit([d[1], -d[0], 0]);
	const c = unit(centre), edge = Math.asin(Math.min(0.999, radius / dist));
	const side = unit([out[0] - c[0] * dot(out, c), out[1] - c[1] * dot(out, c), out[2] - c[2] * dot(out, c)]);
	return [c[0] * Math.cos(edge) + side[0] * Math.sin(edge), c[1] * Math.cos(edge) + side[1] * Math.sin(edge), c[2] * Math.cos(edge) + side[2] * Math.sin(edge)];
}
