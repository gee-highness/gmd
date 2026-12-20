import { describe, expect, it } from 'vitest';
import { SPAWN } from './layout';
import { LIFT_SECONDS, SHIP_SPOT, WAKE, canBoard, liftAt, newWalker, openMove, requestVaultStart, stepWalker, takeVaultStart, vaultMove, type WalkInput } from './walker';

const go = (w: ReturnType<typeof newWalker>, i: Partial<WalkInput>, s: number, move = vaultMove) => { for (let t = 0; t < s; t += 0.05) w = stepWalker(w, { fwd: 0, side: 0, turn: 0, look: 0, run: false, ...i }, 0.05, move).w; return w; };
describe('walking and the lift', () => {
	it('walks from the Vault spawn out through the gantry to the ship and can board it', () => {
		let w = newWalker(0, SPAWN.z, Math.PI); // facing +z, toward the gantry
		expect(canBoard(w, SHIP_SPOT, 12)).toBe(false);
		for (let t = 0; t < 30 && !canBoard(w, SHIP_SPOT, 12); t += 0.05) w = go(w, { fwd: 1, run: true }, 0.05);
		expect(canBoard(w, SHIP_SPOT, 12)).toBe(true); expect(w.z).toBeGreaterThan(19);
	});
	it('reaches the ship by walking straight ahead from where you wake', () => {
		let w = newWalker(WAKE.x, WAKE.z, WAKE.yaw);
		for (let t = 0; t < 30 && !canBoard(w, SHIP_SPOT, 12); t += 0.05) w = go(w, { fwd: 1 }, 0.05);
		expect(canBoard(w, SHIP_SPOT, 12)).toBe(true);
	});
	it('cannot walk through the Vault wall onto the platform, or off the platform edge', () => {
		const inside = go(newWalker(12, 0, Math.PI), { fwd: 1, run: true }, 20); expect(inside.z).toBeLessThan(19.4);
		const edge = go(newWalker(0, 100, Math.PI / 2), { fwd: 1, run: true }, 60); expect(edge.x).toBeLessThanOrEqual(95);
		const back = go(newWalker(30, 30, 0), { fwd: 1 }, 10); expect(back.z).toBeGreaterThanOrEqual(19.4);
	});
	it('walks freely in the open and reports footsteps', () => {
		const r = stepWalker(newWalker(), { fwd: 1, side: 0, turn: 0, look: 0, run: false }, 1, openMove); expect(r.w.z).toBeCloseTo(-2.6); expect(r.step).toBe(true);
		expect(go(newWalker(), { look: 1 }, 10, openMove).pitch).toBeCloseTo(1.2);
	});
	it('opens the hatch before the deck climbs, and arrives', () => {
		expect(liftAt(1)).toMatchObject({ lift: 0, done: false }); expect(liftAt(1).hatch).toBeGreaterThan(0);
		expect(liftAt(12).lift).toBeGreaterThan(0.2); expect(liftAt(LIFT_SECONDS)).toEqual({ lift: 1, hatch: 1, done: true });
	});
	it('hands the vault start over once', () => { requestVaultStart(); expect(takeVaultStart()).toBe(true); expect(takeVaultStart()).toBe(false); });
});
