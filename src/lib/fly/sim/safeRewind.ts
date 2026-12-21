/**
 * Going back ten seconds must not hand the crash back: the moment returned to is often already a dive that cannot be pulled out of.
 * Near the ground, or diving at it, the ship is stopped where it was, with height under it. Orbits and climbs are left alone.
 */
import { groundVelocity, surfaceOf, surfacePoint, type SpaceState } from './spaceflight';

const ROOM = 200, NEAR = 1_500, WARNING_S = 60;

/** Changes `s` in place when it has to; true if it did. */
export function makeSafe(s: SpaceState): boolean {
	const sf = surfaceOf(s); if (!sf || s.landed || s.ref === 'Sun') return false;
	const diving = sf.vertical < -5 && sf.agl / -sf.vertical < WARNING_S;
	if (sf.agl >= NEAR && !diving) return false;
	if (sf.agl < ROOM) s.pos = surfacePoint(s.ref, s.jd, sf.lat, sf.lon, sf.terrain + ROOM);
	s.vel = groundVelocity(s.ref, s.jd, s.pos);
	return true;
}
