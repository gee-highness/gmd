// src/lib/fly/sim/handoff.ts
// One-shot hand-over of the ship between the detailed Earth flight scene and the deep-space scene (the page keeps both mounted one after the other, so the
// pilot sees the same ship continue; the state travels here instead of through a loading screen).
import type { V3 } from '../worlds/frames';
import type { SpaceShip } from './spaceflight';

/** The 2185 fusion-torch hauler used for deep space: 1.7 g loaded, so it can lift off any world; very high exhaust speed (Isp 4 Ms). */
export const TORCH_SHIP: SpaceShip = { dryKg: 80_000, fuelKg: 90_000, thrustN: 2.4e6, ispS: 4e6, cdA: 40 };
export type Handoff =
	| { kind: 'space'; /** ECEF m */ pos: V3; /** ECEF m/s relative to the rotating Earth */ vel: V3; /** Julian date UT */ jd: number }
	| { kind: 'earth'; pos: V3; vel: V3; jd: number }
	| { kind: 'start'; /** spawn in a circular orbit of this body */ body: string; altKm: number; jd: number; dest?: string };
let pending: Handoff | null = null;
export const setHandoff = (h: Handoff | null) => { pending = h; };
/** Take (and clear) the pending hand-over if it is of the given kind. */
export function takeHandoff<K extends Handoff['kind']>(kind: K): Extract<Handoff, { kind: K }> | null { if (pending?.kind !== kind) return null; const h = pending as Extract<Handoff, { kind: K }>; pending = null; return h; }
