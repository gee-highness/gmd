// Walking, in the Vault and out on the ground, and the ride up on the lift. Pure: the scene feeds input and places the camera.
import { moveWithCollision } from './layout';

export interface Walker { x: number; z: number; yaw: number; pitch: number; bob: number }
export interface WalkInput { fwd: number; side: number; turn: number; look: number; run: boolean; jump?: boolean }
export const newWalker = (x = 0, z = 0, yaw = 0): Walker => ({ x, z, yaw, pitch: 0, bob: 0 });
/** Where the ship stands on the lift platform, in Vault coordinates, and how close you must be to climb in. */
export const SHIP_SPOT = { x: 0, z: 40 } as const, PLATFORM = { x: 95, z0: 20, z1: 215 } as const, GANTRY_HALF = 5.6, WALK = 2.6, RUN = 7;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** Where you wake, facing the gantry: just to the side of the launch console, so walking straight ahead reaches the ship. */
export const WAKE = { x: 1.6, z: -1, yaw: Math.PI } as const;

/** Turn, look and move for `dt` seconds. `move` resolves the new position (walls, platform edge or open ground). Returns the walker and whether a step landed. */
export function stepWalker(w: Walker, i: WalkInput, dt: number, move: (x: number, z: number, dx: number, dz: number) => [number, number]): { w: Walker; step: boolean } {
	const yaw = w.yaw + i.turn * 1.9 * dt, pitch = clamp(w.pitch + i.look * 1.4 * dt, -1.2, 1.2);
	let { fwd, side } = i; const len = Math.hypot(fwd, side); if (len > 1) { fwd /= len; side /= len; }
	if (len <= 0.05) return { w: { ...w, yaw, pitch }, step: false };
	const sp = (i.run ? RUN : WALK) * dt, fx = Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = Math.sin(yaw);
	const [x, z] = move(w.x, w.z, (fx * fwd + rx * side) * sp, (fz * fwd + rz * side) * sp);
	const bob = w.bob + dt * (i.run ? 11 : 8) * Math.min(1, len);
	return { w: { x, z, yaw, pitch, bob }, step: Math.floor(bob / Math.PI) !== Math.floor(w.bob / Math.PI) };
}
/** Vault walls inside, open deck outside: the gantry opening is the only way between them. */
export function vaultMove(x: number, z: number, dx: number, dz: number): [number, number] {
	const nx = x + dx, nz = z + dz;
	if (z >= 19 || nz >= 19) {
		if (nz >= 19.4) return z < 19.4 && Math.abs(x) > GANTRY_HALF ? moveWithCollision(x, z, dx, 0) : [clamp(nx, -PLATFORM.x, PLATFORM.x), Math.min(PLATFORM.z1, nz)];
		if (Math.abs(nx) > GANTRY_HALF) return [clamp(nx, -PLATFORM.x, PLATFORM.x), Math.max(nz, 19.4)];
		return [nx, nz];
	}
	return moveWithCollision(x, z, dx, dz);
}
export const openMove = (x: number, z: number, dx: number, dz: number): [number, number] => [x + dx, z + dz];
export const canBoard = (w: { x: number; z: number }, ship: { x: number; z: number }, shipLength: number) => Math.hypot(w.x - ship.x, w.z - ship.z) <= Math.max(4, shipLength * 0.6) + 2.5;

/** The lift: hatch leaves part first, then the deck climbs, easing in and out. */
export const LIFT_SECONDS = 20, HATCH_SECONDS = 5;
export function liftAt(t: number): { lift: number; hatch: number; done: boolean } {
	const u = clamp((t - HATCH_SECONDS * 0.6) / (LIFT_SECONDS - HATCH_SECONDS * 0.6), 0, 1);
	return { lift: u * u * (3 - 2 * u), hatch: clamp(t / HATCH_SECONDS, 0, 1), done: t >= LIFT_SECONDS };
}
/** Set by a screen that wants the Earth scene to open on foot in the Vault. Read once. */
let vaultStart = false;
export const requestVaultStart = () => { vaultStart = true; };
export const takeVaultStart = () => { const v = vaultStart; vaultStart = false; return v; };

/** Keep a walker out of the ship: a post of radius `r` around `at`. Returns a `move` that slides round it. */
export function around(move: (x: number, z: number, dx: number, dz: number) => [number, number], at: { x: number; z: number }, r: number) {
	return (x: number, z: number, dx: number, dz: number): [number, number] => {
		const [nx, nz] = move(x, z, dx, dz), ox = nx - at.x, oz = nz - at.z, d = Math.hypot(ox, oz);
		if (d >= r) return [nx, nz];
		const k = d > 1e-6 ? r / d : 0;
		return k ? [at.x + ox * k, at.z + oz * k] : [at.x, at.z + r];
	};
}

/** How far a wall pushes a body back: the unit normal (east, north) and the overlap depth, or null when clear. */
export type WallHit = { depth: number; e: number; n: number; roof: boolean } | null;
export const BODY_RADIUS = 0.4;
/** Walking with solid walls: `hitAt` looks for a wall at a candidate spot (x east, z south). Long steps are cut up so nothing is tunnelled through. */
export function solidMove(hitAt: (x: number, z: number) => WallHit) {
	return (x: number, z: number, dx: number, dz: number): [number, number] => {
		const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / (BODY_RADIUS * 0.8)));
		let px = x, pz = z;
		for (let i = 0; i < steps; i++) {
			let nx = px + dx / steps, nz = pz + dz / steps;
			for (let k = 0; k < 3; k++) { const h = hitAt(nx, nz); if (!h || h.roof) break; nx += h.e * (h.depth + 0.01); nz -= h.n * (h.depth + 0.01); }
			const left = hitAt(nx, nz);
			if (left && !left.roof && left.depth > 0.05) break; // wedged in a corner: stay put
			px = nx; pz = nz;
		}
		return [px, pz];
	};
}

/** Feet height, vertical speed, and whether you are standing. */
export interface Fall { h: number; vy: number; grounded: boolean }
export const JUMP_SPEED = 3;
/** Gravity `g` m/s2 pulls you onto `ground`; a jump leaves it. Walking down a slope or kerb keeps you on your feet. */
export function stepFall(f: Fall, ground: number, g: number, dt: number, jump = false): Fall & { landedAt: number } {
	let { h, vy, grounded } = f;
	if (grounded && jump) { vy = JUMP_SPEED; grounded = false; }
	else if (grounded) { if (h - ground < 0.8) return { h: ground, vy: 0, grounded: true, landedAt: 0 }; grounded = false; }
	vy -= g * dt; h += vy * dt;
	if (h <= ground && vy <= 0) return { h: ground, vy: 0, grounded: true, landedAt: -vy };
	return { h: Math.max(h, ground), vy, grounded: false, landedAt: 0 };
}

/** Floating outside in free fall: position and velocity in the ship's axes (x right, y up, z forward), gas jets, and a tether. */
export interface Floater { x: number; y: number; z: number; yaw: number; pitch: number; vx: number; vy: number; vz: number }
export const TETHER_M = 100, JET_MS2 = 0.8, FLOAT_MAX = 4;
export function stepFloat(p: Floater, i: WalkInput & { lift: number; brake: boolean }, dt: number, hull: number): Floater {
	const yaw = p.yaw + i.turn * 1.5 * dt, pitch = clamp(p.pitch + i.look * 1.2 * dt, -1.5, 1.5);
	const cp = Math.cos(pitch), f = [Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp], r = [Math.cos(yaw), 0, Math.sin(yaw)];
	let vx = p.vx + (f[0] * i.fwd + r[0] * i.side) * JET_MS2 * dt, vy = p.vy + (f[1] * i.fwd + i.lift) * JET_MS2 * dt, vz = p.vz + (f[2] * i.fwd + r[2] * i.side) * JET_MS2 * dt;
	const sp = Math.hypot(vx, vy, vz);
	if (i.brake && sp > 0) { const k = Math.max(0, sp - JET_MS2 * 1.5 * dt) / sp; vx *= k; vy *= k; vz *= k; }
	else if (sp > FLOAT_MAX) { const k = FLOAT_MAX / sp; vx *= k; vy *= k; vz *= k; }
	let x = p.x + vx * dt, y = p.y + vy * dt, z = p.z + vz * dt;
	const d = Math.hypot(x, y, z);
	if (d > TETHER_M || d < hull) {
		const want = d > TETHER_M ? TETHER_M : hull, k = d > 1e-6 ? want / d : 0, ux = d > 1e-6 ? x / d : 0, uy = d > 1e-6 ? y / d : 1, uz = d > 1e-6 ? z / d : 0;
		x = k ? x * k : 0; y = k ? y * k : want; z = k ? z * k : 0;
		const along = vx * ux + vy * uy + vz * uz; // lose only the part that was stretching the tether or driving into the hull
		if (d > TETHER_M ? along > 0 : along < 0) { vx -= along * ux; vy -= along * uy; vz -= along * uz; }
	}
	return { x, y, z, yaw, pitch, vx, vy, vz };
}
