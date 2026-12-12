// src/lib/fly/sim/prefetch.ts
// "No loading screens": everything the flight needs is either procedural (every body but Earth: terrain, sky, sites are pure functions) or prepared AHEAD of the
// ship by this planner, which looks at where the ship is going and says what must be warm, in what order, and how long is left. Nothing ever blocks the flight:
// if a tier is late the scene falls back to the procedural stand-in (as the Earth city kit already does) and swaps seamlessly when the data lands.
import { type RefId, norm, relState, soiRadius } from '../worlds/frames';
import { siteById } from '../worlds/sites';
import { type Target, targetBodyOf } from './autopilot';
import { type SpaceState, surfaceOf } from './spaceflight';

export type Tier = 'ephemeris' | 'body-model' | 'sky' | 'terrain-lod' | 'site-detail' | 'earth-tiles';
export interface Task { tier: Tier; body: RefId; /** seconds until the ship needs it (0 = needed now) */ needBySec: number; /** lower runs first */ priority: number }
const WARM: Record<Tier, number> = { ephemeris: 600, 'body-model': 900, sky: 300, 'terrain-lod': 120, 'site-detail': 60, 'earth-tiles': 600 };

/** Seconds until the ship is within `distM` of the target body's centre, from the current closing speed (Infinity when not closing). */
export function etaTo(s: SpaceState, body: RefId, distM: number): number {
	const rel = relState(body, s.ref, s.jd), d = norm({ 0: rel.pos[0] - s.pos[0], 1: rel.pos[1] - s.pos[1], 2: rel.pos[2] - s.pos[2] } as never);
	const dx = [rel.pos[0] - s.pos[0], rel.pos[1] - s.pos[1], rel.pos[2] - s.pos[2]], dv = [rel.vel[0] - s.vel[0], rel.vel[1] - s.vel[1], rel.vel[2] - s.vel[2]];
	const closing = (dx[0] * dv[0] * -1 + dx[1] * dv[1] * -1 + dx[2] * dv[2] * -1) / (d || 1); // positive when the gap shrinks
	if (d <= distM) return 0; return (d - distM) / Math.max(closing, 1000); // idle or drifting ships are assumed to move at 1 km/s at least
}
/** Work list for the current trip, most urgent first. Tasks whose deadline is further away than their warm-up time are left out (not needed yet). */
export function prefetchPlan(s: SpaceState, target: Target): Task[] {
	const body = targetBodyOf(target), out: Task[] = [], push = (tier: Tier, b: RefId, t: number, pr: number) => { if (t <= WARM[tier] * 4 || t === 0) out.push({ tier, body: b, needBySec: t, priority: pr }); };
	push('ephemeris', body, 0, 0);
	const toSoi = body === s.ref ? 0 : etaTo(s, body, soiRadius(body as never, s.jd)), toSky = body === s.ref ? 0 : etaTo(s, body, 5e8);
	push('body-model', body, Math.max(0, toSoi - 60), 1); push('sky', body, Math.max(0, toSky), 2);
	const surf = body === s.ref ? surfaceOf(s) : null;
	const toLod = body === s.ref && surf ? Math.max(0, (surf.alt - 300_000) / Math.max(1, -surf.vertical)) : Infinity;
	push('terrain-lod', body, Number.isFinite(toLod) ? toLod : Infinity, 3);
	if (target.kind === 'site') push(body === 'Earth' ? 'earth-tiles' : 'site-detail', body, Number.isFinite(toLod) ? Math.max(0, toLod * 0.5) : Infinity, 4);
	void siteById;
	return out.sort((a, b) => a.needBySec - b.needBySec || a.priority - b.priority);
}
