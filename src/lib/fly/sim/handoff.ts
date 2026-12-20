// src/lib/fly/sim/handoff.ts
// One-shot hand-over of the ship between the detailed Earth flight scene and the deep-space scene (the page keeps both mounted one after the other, so the
// pilot sees the same ship continue; the state travels here instead of through a loading screen).
import type { V3 } from '../worlds/frames';
import { FLEET } from '../game/fleet';
import { KESTREL } from '../ships/specs';
import { G0, type SpaceShip } from './spaceflight';

/** The 2185 fusion-torch hauler used for deep space: 1.7 g loaded, so it can lift off any world; very high exhaust speed (Isp 4 Ms). */
export const TORCH_SHIP: SpaceShip = { dryKg: 80_000, fuelKg: 90_000, thrustN: 2.4e6, ispS: 4e6, cdA: 40 };
/** Every ship, whatever its class, carries a deep-space cruise drive: the game's torch is fictional (docs/fly/11-ship-roster.md), so the ship's own mass and thrust set how brisk it is
 *  and its exhaust speed is raised just enough that the tanks always cover a Pluto round trip (Δv ≥ 50,000 km/s: a 2 g brachistochrone to Pluto needs about 22,000). Thrust is capped at 2 g so a ship can still lift off from Earth. */
export const DEEP_DV = 5e7;
export function deepSpaceShip(id: string): SpaceShip {
	const e = FLEET.find((f) => f.id === id) ?? FLEET[0];
	let dry: number, fuel: number, thrust: number;
	if (id === 'kestrel') { dry = KESTREL.mass.dry; fuel = KESTREL.mass.propellant; thrust = KESTREL.thrust.main + KESTREL.thrust.hover; }
	else { dry = 4000 + e.cargoT * 450 + e.crew * 900 + e.fuelCapacity * 5; fuel = Math.max(0.35 * dry, e.fuelCapacity * 8); thrust = 2 * 9.80665 * (dry + fuel); }
	thrust = Math.min(thrust, 20 * (dry + fuel));
	const ln = Math.log((dry + fuel) / dry);
	return { dryKg: dry, fuelKg: fuel, thrustN: thrust, ispS: DEEP_DV / (G0 * ln), cdA: Math.max(20, Math.sqrt(dry) * 0.6) };
}
export type Handoff =
	| { kind: 'space'; /** ECEF m */ pos: V3; /** ECEF m/s relative to the rotating Earth */ vel: V3; /** Julian date UT */ jd: number; /** quantum destination picked before leaving the ground */ jump?: string; /** the pilot was looking out of the seat: the space scene starts in the same view */ seat?: boolean; /** camera field of view in degrees, so the lens does not change at the hand-over */ fov?: number; /** nose and roof as unit vectors in the Earth-fixed frame: the attitude does not change at the hand-over */ nose?: V3; up?: V3 }
	| { kind: 'earth'; pos: V3; vel: V3; jd: number; /** same view and lens as the scene you came from */ seat?: boolean; fov?: number; nose?: V3; up?: V3 }
	/** start standing on the Earth's ground at a place (the one-scene Earth flight: the space scene is the only scene) */
	| { kind: 'ground'; lat: number; lon: number; jd: number }
	| { kind: 'start'; /** spawn in a circular orbit of this body */ body: string; altKm: number; jd: number; dest?: string; /** launch from the station you own (ships start beside it) */ own?: boolean };
let pending: Handoff | null = null;
export const setHandoff = (h: Handoff | null) => { pending = h; };
/** Take (and clear) the pending hand-over if it is of the given kind. */
export function takeHandoff<K extends Handoff['kind']>(kind: K): Extract<Handoff, { kind: K }> | null { if (pending?.kind !== kind) return null; const h = pending as Extract<Handoff, { kind: K }>; pending = null; return h; }
