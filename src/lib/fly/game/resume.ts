// Where you are, saved as you play, so the life carries on from the same spot: seat, street, deck, moon or orbit.
import { Matrix4, Quaternion, Vector3 } from 'three';
import type { StorageLike } from '../settings';

type V3 = [number, number, number];
export interface WalkerSpot { x: number; z: number; yaw: number; pitch: number }
export interface Home { lat: number; lon: number; heading: number; /** level of the apron round the pad, m */ h?: number }
export interface EarthSpot {
	scene: 'earth';
	/** 'vault' = below the home pad, 'surface' = out of the seat on the ground, 'fly' = in the seat */
	stage: 'vault' | 'surface' | 'fly';
	/** ship, ECEF metres and metres/second; attitude quaternion x,y,z,w */
	pos: V3; vel: V3; q: [number, number, number, number];
	flightMode: boolean; gear: boolean; landed: boolean; propellant: number;
	walker: WalkerSpot; home: Home | null; /** clock offset from real time, ms */ timeOffsetMs: number; /** when this was saved, ms: an orbit goes on while you are away */ savedAt?: number;
}
export interface SpaceSpot {
	scene: 'space';
	stage: 'fly' | 'walk' | 'eva';
	ref: string; pos: V3; vel: V3; jd: number; landed: { lat: number; lon: number } | null;
	att: [number, number, number, number]; fuelKg: number; /** when this was saved, ms: an orbit goes on while you are away */ savedAt?: number;
	/** on foot: metres east/north of the ship; spacewalking: metres in ship axes, with velocity */
	walker: { x: number; y: number; z: number; yaw: number; pitch: number; vx: number; vy: number; vz: number };
}
export type Spot = EarthSpot | SpaceSpot;

export const SPOT_KEY = 'fly.life.v1';
const store = (): StorageLike | null => { try { return typeof window !== 'undefined' ? window.localStorage : null; } catch { return null; } };
const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
const nums = (v: unknown, n: number) => Array.isArray(v) && v.length === n && v.every(num);
const fields = (o: unknown, keys: string[]) => !!o && typeof o === 'object' && keys.every((k) => num((o as Record<string, unknown>)[k]));

/** A spot read back from storage is only used if every number in it is usable: a bad one would fling the ship into nowhere. */
export function parseSpot(raw: string | null | undefined): Spot | null {
	if (!raw) return null;
	try {
		const s = JSON.parse(raw) as Spot;
		if (s.scene === 'earth') {
			if (!['vault', 'surface', 'fly'].includes(s.stage) || !nums(s.pos, 3) || !nums(s.vel, 3) || !nums(s.q, 4) || !num(s.propellant) || !num(s.timeOffsetMs)) return null;
			if (!fields(s.walker, ['x', 'z', 'yaw', 'pitch']) || (s.home !== null && !fields(s.home, ['lat', 'lon', 'heading']))) return null;
			if (Math.hypot(...s.pos) < 6_000_000) return null; // inside the planet
			return s;
		}
		if (s.scene === 'space') {
			if (!['fly', 'walk', 'eva'].includes(s.stage) || typeof s.ref !== 'string' || !nums(s.pos, 3) || !nums(s.vel, 3) || !nums(s.att, 4) || !num(s.jd) || !num(s.fuelKg)) return null;
			if (!fields(s.walker, ['x', 'y', 'z', 'yaw', 'pitch', 'vx', 'vy', 'vz']) || (s.landed !== null && !fields(s.landed, ['lat', 'lon']))) return null;
			return s;
		}
		return null;
	} catch { return null; }
}
export function loadSpot(storage: StorageLike | null = store()): Spot | null { try { return parseSpot(storage?.getItem(SPOT_KEY)); } catch { return null; } }
export function saveSpot(s: Spot, storage: StorageLike | null = store()): void { if (!parseSpot(JSON.stringify(s))) return; try { storage?.setItem(SPOT_KEY, JSON.stringify(s)); } catch { /* storage full or blocked */ } }
export function clearSpot(storage: StorageLike | null = store()): void { try { storage?.setItem(SPOT_KEY, ''); } catch { /* blocked */ } }

/** A ship saved flying near the Earth belongs to the Earth scene, which carries on into space; `fixed` is its place in Earth-fixed axes. */
export function nearEarth(s: SpaceSpot, fixed: { pos: V3; vel: V3 }, now = Date.now()): EarthSpot | null {
	const r = Math.hypot(...fixed.pos);
	if (s.ref !== 'Earth' || s.stage !== 'fly' || s.landed || r < 6_450_000 || r > 8_400_000) return null;
	const f = new Vector3(...fixed.vel).normalize(), up = new Vector3(...fixed.pos).normalize(), right = new Vector3().crossVectors(f, up).normalize();
	const q = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(f, new Vector3().crossVectors(right, f), right));
	return { scene: 'earth', stage: 'fly', pos: fixed.pos, vel: fixed.vel, q: [q.x, q.y, q.z, q.w], flightMode: true, gear: false, landed: false, propellant: s.fuelKg, walker: { x: 0, z: 0, yaw: 0, pitch: 0 }, home: null, timeOffsetMs: (s.jd - 2440587.5) * 86400000 - now, savedAt: s.savedAt ?? now };
}

/** The spot the next scene should open in. Read once, by the scene of the matching kind. */
let pending: Spot | null = null;
export const requestResume = (s: Spot | null) => { pending = s; };
export function takeResume<K extends Spot['scene']>(scene: K): Extract<Spot, { scene: K }> | null { if (pending?.scene !== scene) return null; const s = pending as Extract<Spot, { scene: K }>; pending = null; return s; }

/** True when the page is the game itself (no `?mode=`): then there are no menu exits or teleports, only the world. */
let immersive = false;
export const setImmersive = (v: boolean) => { immersive = v; };
export const isImmersive = () => immersive;
