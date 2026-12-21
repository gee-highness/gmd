// The quantum drive (GAMEPLAY, fiction): pick a place, the ship lines up, spools, then streaks there in seconds, whatever the distance.
// Destinations are every world (orbit), its station, every landing site and the Earth's launch cities. During a jump the ship is carried along a
// path that stays clear of the worlds at both ends; no flight physics, no fuel.
import { HUBS } from '../earth/hubs';
import { geodeticToEcef, rad } from '../earth/geo';
import { END_HEIGHT, approachPath, approachTo } from './approach';
import { STATIONS } from '../ship/stations';
import { BODIES, type BodyId, bodyById } from '../worlds/bodies';
import { type RefId, type V3, add, cross, dot, dominantAt, helioPos, muOf, norm, radiusOf, scale, sub, unit } from '../worlds/frames';
import { SITES } from '../worlds/sites';
import { heightAt } from '../worlds/terrain';
import { type SpaceState, fromEarthFixed, groundVelocity, surfacePoint } from './spaceflight';

export interface Destination { id: string; name: string; body: BodyId; kind: 'orbit' | 'station' | 'surface'; lat?: number; lon?: number }

const firstStationOf = (body: string) => STATIONS.find((s) => s.body === body);
export const DESTINATIONS: Destination[] = BODIES.flatMap((b): Destination[] => [
	{ id: `orbit:${b.id}`, name: `${b.name}: orbit`, body: b.id, kind: 'orbit' },
	...(firstStationOf(b.id) ? [{ id: `station:${b.id}`, name: firstStationOf(b.id)!.name, body: b.id, kind: 'station' as const }] : []),
	...(b.id === 'Earth' ? HUBS.map((h) => ({ id: h.id, name: h.name, body: b.id, kind: 'surface' as const, lat: h.lat, lon: h.lon })) : []),
	...SITES.filter((x) => x.body === b.id).map((x) => ({ id: x.id, name: x.name, body: b.id, kind: 'surface' as const, lat: x.lat, lon: x.lon })),
]);
/** A landing spot picked by hand on the map. */
export const spotId = (body: BodyId, lat: number, lon: number) => `spot:${body}:${lat.toFixed(2)}:${lon.toFixed(2)}`;
function spotById(id: string): Destination | null {
	const [kind, body, la, lo] = id.split(':'), lat = Number(la), lon = Number(lo), b = BODIES.find((x) => x.id === body);
	if (kind !== 'spot' || !b || !b.landable || !(Math.abs(lat) <= 90) || !(Math.abs(lon) <= 180)) return null;
	return { id, name: `${b.name} ${Math.abs(lat).toFixed(1)}°${lat < 0 ? 'S' : 'N'} ${Math.abs(lon).toFixed(1)}°${lon < 0 ? 'W' : 'E'}`, body: b.id, kind: 'surface', lat, lon };
}
export const destinationById = (id: string) => DESTINATIONS.find((d) => d.id === id) ?? spotById(id);

/** Seconds to line up, then to spool the drive. */
export const ALIGN_S = 1.5, SPOOL_S = 2.5;
/** Height above the ground a surface jump drops out at, m. */
export const DROP_ALT = 4000, EARTH_DROP_ALT = 6000;

/** A point of the flown approach to a surface site: position relative to the body, with the ground's up and the way in there.
 *  Built on the ground itself, so it turns with the world. */
export function approachFrame(d: Destination, jd: number, p: number): { pos: V3; up: V3; ahead: V3 } {
	const earth = d.body === 'Earth';
	const at = (h: number): V3 => (earth ? fromEarthFixed(geodeticToEcef(rad(d.lat!), rad(d.lon!), h), [0, 0, 0], jd, { dryKg: 1, fuelKg: 1, thrustN: 1, ispS: 1, cdA: 1 }).pos : surfacePoint(d.body, jd, d.lat!, d.lon!, heightAt(d.body, d.lat!, d.lon!) + h));
	const site = at(0), up = unit(site);
	/* come in heading east (or along x over a pole) */
	const east0 = cross([0, 0, 1], up), ahead = unit(norm(east0) > 1e-3 ? east0 : cross([0, 1, 0], up));
	const path = approachPath(approachTo(radiusOf(d.body)), p);
	return { pos: add(add(site, scale(up, path.height)), scale(ahead, path.along)), up, ahead };
}

/** Where a jump ends, relative to the destination body's centre, and the velocity the ship has there. */
export function arrival(d: Destination, jd: number): { pos: V3; vel: V3 } {
	if (d.kind === 'surface') { const f = approachFrame(d, jd, 0); return { pos: f.pos, vel: add(groundVelocity(d.body, jd, f.pos), scale(f.ahead, 3000)) }; }
	const R = radiusOf(d.body), r = R + (d.kind === 'station' ? Math.max(500_000, 0.08 * R) : Math.max(300_000, 0.15 * R));
	const sun = unit(scale(helioPos(d.body, jd), -1)), side = unit(cross([0, 0, 1], sun)); // arrive over the day side
	const out = unit([sun[0] * 0.8 + side[0] * 0.6, sun[1] * 0.8 + side[1] * 0.6, 0.15]), along = unit(cross([0, 0, 1], out));
	return { pos: scale(out, r), vel: scale(along, Math.sqrt(muOf(d.body) / r)) };
}

export interface Jump {
	dest: Destination; t: number; duration: number; phase: 'align' | 'spool' | 'jump' | 'approach';
	/** Body the jump started by, and where the ship was relative to it. */ fromRef: RefId; from: V3;
	/** Set by the flight each frame: the nose is on the heading and has stopped turning (undefined counts as yes). The drive waits for it. */ aligned?: boolean;
}
/** The longest the drive waits for the ship to finish turning, s. */
export const ALIGN_MAX_S = 9;

/** Why the drive will not engage, or null when it will. */
export function jumpRefusal(s: SpaceState, d: Destination): string | null {
	const a = arrival(d, s.jd), rel = sub(add(helioPos(d.body, s.jd), a.pos), add(helioPos(s.ref, s.jd), s.pos));
	return norm(rel) < (d.kind === 'surface' ? 8_000 : 50_000) ? `You are already at ${d.name}` : null;
}
export function startJump(s: SpaceState, d: Destination): Jump {
	const a = arrival(d, s.jd), dist = norm(sub(add(helioPos(d.body, s.jd), a.pos), add(helioPos(s.ref, s.jd), s.pos)));
	return { dest: d, t: 0, phase: 'align', duration: Math.min(14, Math.max(5, 3 + 1.2 * Math.log10(Math.max(1, dist / 1000)))), fromRef: s.ref, from: [...s.pos] };
}

const slerp = (a: V3, b: V3, t: number): V3 => {
	const c = Math.max(-1, Math.min(1, dot(a, b))), th = Math.acos(c);
	if (th < 1e-6) return a;
	const axis = c < -0.9999 ? unit(cross(a, Math.abs(a[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0])) : unit(cross(a, b)), side = cross(axis, a);
	return add(scale(a, Math.cos(th * t)), scale(side, Math.sin(th * t)));
};
/** Position at path parameter u (0 start … 1 arrival), relative to the Sun. */
export function jumpPoint(j: Jump, jd: number, u: number): V3 {
	const end = arrival(j.dest, jd).pos;
	if (j.fromRef === j.dest.body) { // same world: go round it, well above the ground
		const c = helioPos(j.dest.body, jd), R = radiusOf(j.dest.body), r0 = norm(j.from), r1 = norm(end), a = unit(j.from), b = unit(end);
		const bulge = Math.max(20_000, 0.12 * R * Math.acos(Math.max(-1, Math.min(1, dot(a, b))))) * Math.sin(Math.PI * u);
		/* climb first and turn over later (and the other way round coming down): leaving, the first move is straight up, not across the ground */
		const turn = u * u * (3 - 2 * u), lift = r1 > r0 ? 1 - (1 - u) * (1 - u) : u * u;
		return add(c, scale(slerp(a, b, turn), r0 + (r1 - r0) * lift + bulge));
	}
	const p0 = add(helioPos(j.fromRef, jd), j.from), p3 = add(helioPos(j.dest.body, jd), end), dist = norm(sub(p3, p0));
	const out = j.fromRef === 'Sun' ? unit(sub(p3, p0)) : unit(j.from);
	/* arrive moving along the way you will carry on, not diving at the planet */
	const a = arrival(j.dest, jd), way = j.dest.kind === 'surface' ? approachFrame(j.dest, jd, 0).ahead : unit(a.vel);
	const p1 = add(p0, scale(out, 0.3 * dist)), p2 = add(p3, add(scale(way, -Math.min(0.2 * dist, 6 * radiusOf(j.dest.body))), scale(unit(end), Math.min(0.1 * dist, 1.5 * radiusOf(j.dest.body)))));
	const v = 1 - u;
	return [0, 1, 2].map((i) => v * v * v * p0[i]! + 3 * v * v * u * p1[i]! + 3 * v * u * u * p2[i]! + u * u * u * p3[i]!) as V3;
}
/** How far along the path the ship is at fraction p of the jump: slow to leave and to arrive, enormous in between. */
export function jumpEase(p: number, distanceM: number): number {
	if (p <= 0) return 0; if (p >= 1) return 1;
	const k = Math.min(14, Math.max(4, 1.6 * Math.log10(Math.max(10, distanceM / 1000))));
	return (Math.tanh(k * (p - 0.5)) / Math.tanh(k / 2) + 1) / 2;
}

/** Carry the ship on along its own velocity for dt seconds (not when it is low over the ground: the drive has not lifted it clear yet). */
function coast(s: SpaceState, dt: number): void {
	if (s.landed) return;
	if (s.ref !== 'Sun' && norm(s.pos) - radiusOf(s.ref) < 3000) { /* low over the ground: only the climb carries on (it must not stop dead over the city and spin), never a sideways drift into it */
		const up = unit(s.pos), vr = dot(s.vel, up); if (vr > 0) s.pos = add(s.pos, scale(up, vr * dt)); return;
	}
	s.pos = add(s.pos, scale(s.vel, dt));
}

/** Advance the jump. While it streaks it moves the ship; returns true on the step it arrives, with the ship set down at the far end. */
export function stepJump(j: Jump, s: SpaceState, dt: number): boolean {
	j.t += dt; s.jd += dt / 86400; s.landed = j.phase === 'jump' ? null : s.landed;
	if (j.phase === 'align' || j.phase === 'spool') coast(s, dt); // the ship keeps the speed it had while it turns and the drive charges: nothing stops it
	if (j.phase === 'align') { if ((j.t >= ALIGN_S && j.aligned !== false) || j.t >= ALIGN_MAX_S) { j.phase = 'spool'; j.t = 0; } return false; }
	if (j.phase === 'spool') { if (j.t >= SPOOL_S) { j.phase = 'jump'; j.t = 0; j.fromRef = s.ref; j.from = [...s.pos]; } return false; }
	if (j.phase === 'approach') {
		const d = j.dest, T = approachTo(radiusOf(d.body)).seconds, p = Math.min(1, j.t / T), f = approachFrame(d, s.jd, p), was = s.pos;
		const ground = groundVelocity(d.body, s.jd, f.pos);
		s.vel = dt > 0 ? scale(sub(f.pos, was), 1 / dt) : ground; s.pos = f.pos; s.ref = d.body;
		if (p < 1) return false;
		/* handed over moving gently forward and down */
		s.vel = add(add(ground, scale(f.ahead, 50)), scale(f.up, -4));
		return true;
	}
	if (j.t >= j.duration) {
		const a = arrival(j.dest, s.jd);
		s.ref = j.dest.body; s.pos = a.pos; s.vel = a.vel; s.landed = null;
		if (j.dest.kind !== 'surface') return true;
		j.phase = 'approach'; j.t = 0; return false;
	}
	const dist = norm(sub(jumpPoint(j, s.jd, 1), jumpPoint(j, s.jd, 0)));
	const h = jumpPoint(j, s.jd, jumpEase(j.t / j.duration, dist));
	const ref = dominantAt(h, s.jd), pos = sub(h, helioPos(ref, s.jd));
	s.vel = scale(sub(pos, s.pos), ref === s.ref && dt > 0 ? 1 / dt : 0); s.ref = ref; s.pos = pos;
	return false;
}
/** Way the nose should point to leave for the destination (inertial, unit). */
export const jumpHeading = (j: Jump, s: SpaceState): V3 => unit(sub(jumpPoint(j, s.jd, 0.04), jumpPoint(j, s.jd, 0)));
export const bodyName = (b: BodyId) => bodyById(b).name;
