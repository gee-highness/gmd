// src/lib/fly/base/hangar.ts - the Launch Hall (docs/fly/36-launch-hall-plan.md): a building on the ground, not a base underground.
// The public wing (base/layout.ts rooms) sits at the north of the great hall; the hall is built round the lift pad, the roof
// above the pad is two sliding leaves, and the ships wait in sealed storage below. A requested ship rises on the pad.
// Pure data and rules; the scene is built in components/fly/hallShell.ts and driven from components/fly/onFoot.ts.
import { LIFT_SECONDS } from './walker';

/** The operator's parody brand (no real company is used anywhere in the game). All visible text comes from here. */
export const BRAND = {
	name: 'Starblink Orbital Logistics', short: 'STARBLINK', slogan: 'Blink and you are in orbit.',
	building: 'Starblink Launch Cathedral', ads: ['Your ship, your sky, our fine print.', 'Starblink: we only lose some of them.', 'Free orbit with every orbit.', 'Fly now, read the contract on the way up.'],
	staffDoor: 'AUTHORISED PERSONNEL ONLY', staffJoke: 'That door is for staff. The storage bays are not on your tour.',
} as const;

export interface Rect { x0: number; x1: number; z0: number; z1: number }
/** Vault coordinates in metres: +x east, +z south, y up. The public wing is at z < 20; the hall starts where the gantry ends. */
export const HALL: Rect & { height: number; wall: number } = { x0: -125, x1: 125, z0: 19.4, z1: 232, height: 60, wall: 1.2 };
/** The lift pad (a 200 m square deck, flush with the hall floor): nobody stands on it while it moves. */
export const PAD: Rect = { x0: -100, x1: 100, z0: 20, z1: 220 };
export const onPad = (x: number, z: number, margin = 0): boolean => x > PAD.x0 - margin && x < PAD.x1 + margin && z > PAD.z0 - margin && z < PAD.z1 + margin;
/** How far from the pad's edge the safety rail stands while a ship is called. */
export const RAIL_MARGIN = 3;

export type Call = 'stored' | 'rising' | 'ready' | 'lowering';
export interface Hangar { call: Call; t: number; /** the roof leaves, 0 closed to 1 open */ iris: number }
export const IRIS_SECONDS = 9;
export const newHangar = (): Hangar => ({ call: 'stored', t: 0, iris: 0 });

/** Ask for the ship. Refused (with the reason) while somebody is on the pad. */
export function callShip(h: Hangar, who: { x: number; z: number }): { h: Hangar; say: string } {
	if (h.call === 'rising' || h.call === 'lowering') return { h, say: 'The pad is moving. One moment.' };
	if (h.call === 'ready') return { h, say: 'Your ship is up. Climb aboard.' };
	if (onPad(who.x, who.z, 1)) return { h, say: 'Step off the pad first, then call your ship.' };
	return { h: { ...h, call: 'rising', t: 0 }, say: 'Bay 3 is bringing your ship up. Stand clear of the pad.' };
}
/** Send the ship back down (it landed and was lowered, or the pilot asked). */
export function stowShip(h: Hangar): Hangar { return h.call === 'stored' || h.call === 'lowering' ? h : { ...h, call: 'lowering', t: 0 }; }

/** One step. The pad rides LIFT_SECONDS; the roof opens as the ship arrives and closes while it goes down. */
export function stepHangar(h: Hangar, dt: number): Hangar {
	let { call, t, iris } = h;
	if (call === 'rising') { t += dt; if (t >= LIFT_SECONDS) { call = 'ready'; t = LIFT_SECONDS; } iris = t > LIFT_SECONDS * 0.7 ? Math.min(1, iris + dt / IRIS_SECONDS) : iris; }
	else if (call === 'ready') iris = Math.min(1, iris + dt / IRIS_SECONDS);
	else if (call === 'lowering') { t += dt; iris = Math.max(0, iris - dt / IRIS_SECONDS); if (t >= LIFT_SECONDS) { call = 'stored'; t = 0; iris = 0; } }
	else iris = Math.max(0, iris - dt / IRIS_SECONDS);
	return { call, t, iris };
}
/** The pad's own lift state (0 deep in storage, 1 at floor level), and how far the shutters over the shaft are open. */
export function padState(h: Hangar): { lift: number; hatch: number } {
	if (h.call === 'stored') return { lift: 0, hatch: 0 };
	if (h.call === 'ready') return { lift: 1, hatch: 1 };
	const u = Math.min(1, h.t / LIFT_SECONDS), v = h.call === 'rising' ? u : 1 - u, s = v * v * (3 - 2 * v);
	return { lift: s, hatch: Math.min(1, Math.max(0, h.call === 'rising' ? h.t / 3 : (LIFT_SECONDS - h.t) / 3)) };
}
/** The pad area is fenced off (a rail) while it moves; once the ship is up you may walk to it. */
export const padLocked = (h: Hangar): boolean => h.call === 'rising' || h.call === 'lowering';
/** Only the ship you are about to board may be near the pad; the roof must be this open before you can lift off. */
export const roofClearToLaunch = (h: Hangar): boolean => h.call === 'ready' && h.iris >= 0.85;
