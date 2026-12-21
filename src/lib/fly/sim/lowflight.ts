// src/lib/fly/sim/lowflight.ts - the low-and-slow part of flight that the Earth scene used to own, now one rule for every world:
// when the landing gear is down, and when the hover assist is in charge (docs/fly/34-one-scene.md §3.2). Pure, so it is unit-tested.
export interface LowState { agl: number; /** speed over the ground, m/s */ speed: number; /** climb rate, m/s (+ up) */ climb: number; landed: boolean }

/** The gear rule of the Earth scene: down below 15 m above the ground, up (and hidden) above 30 m; the dead band between stops it flapping. */
export function gearDown(was: boolean, s: LowState): boolean {
	if (s.landed) return true;
	/* coming in: legs go down at 120 m once the ship is no longer climbing and not hurtling past (they take seconds to swing out); going up: they are tucked away above 40 m once it is really climbing */
	if (s.agl < 15) return true;
	if (was) return s.agl <= 40 || s.climb < 1.5 && s.agl <= 160;
	return s.agl < 120 && s.climb < 1 && s.speed < 250;
}

/** Whether the hover assist may act: asked for, on a world with a surface, low and not fast. (It acts on agl, not on the world, so the Moon, Mars and the Earth are the same.) */
export function hoverActive(on: boolean, landable: boolean, thrusting: boolean, autopilot: boolean, s: LowState): boolean {
	if (!on || !landable || thrusting || autopilot) return false;
	return s.agl < 2000 && s.speed < 250;
}

/** Extra drag area the gear adds, as a fraction of the ship's own (only matters in air). */
export const GEAR_DRAG = 0.06;
