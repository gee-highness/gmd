// Fixed-step clock: the simulation always advances in 1/120 s steps, whatever the frame rate, with a cap so a long stall never spirals.
export const STEP = 1 / 120;
export interface Clock { acc: number; simTime: number; tick: number }
export const newClock = (): Clock => ({ acc: 0, simTime: 0, tick: 0 });
/** Feed real frame time; `step` runs once per fixed step. Returns the leftover fraction of a step (for render interpolation). */
export function advance(c: Clock, frameDt: number, step: (dt: number, tick: number) => void, maxSteps = 12): number {
	c.acc += Number.isFinite(frameDt) && frameDt > 0 ? frameDt : 0;
	let n = 0;
	while (c.acc >= STEP - 1e-9 && n < maxSteps) { step(STEP, c.tick); c.tick++; c.simTime += STEP; c.acc -= STEP; n++; }
	if (n === maxSteps) c.acc = 0; // drop time rather than fall further behind
	return Math.max(0, c.acc / STEP);
}
