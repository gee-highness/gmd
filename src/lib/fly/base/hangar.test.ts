import { describe, expect, it } from 'vitest';
import { LIFT_SECONDS } from './walker';
import { BRAND, HALL, PAD, callShip, newHangar, onPad, padLocked, padState, roofClearToLaunch, stepHangar, stowShip } from './hangar';

const run = (h: ReturnType<typeof newHangar>, secs: number) => { let x = h; for (let i = 0; i < secs * 10; i++) x = stepHangar(x, 0.1); return x; };

describe('the launch hall', () => {
	it('keeps the brand a stand-in, not a real company', () => {
		expect(BRAND.name).toBe('Starblink Orbital Logistics');
		expect(JSON.stringify(BRAND).toLowerCase()).not.toContain('starlink');
	});
	it('puts the pad inside the hall with room all round', () => {
		expect(PAD.x0).toBeGreaterThan(HALL.x0 + 10); expect(PAD.x1).toBeLessThan(HALL.x1 - 10); expect(PAD.z1).toBeLessThan(HALL.z1 - 5); expect(PAD.z0).toBeGreaterThanOrEqual(HALL.z0);
		expect(onPad(0, 100)).toBe(true); expect(onPad(0, 10)).toBe(false); expect(onPad(0, 230)).toBe(false);
	});
	it('starts stored with a closed roof and an unlocked pad', () => {
		const h = newHangar(); expect(h.call).toBe('stored'); expect(h.iris).toBe(0); expect(padLocked(h)).toBe(false); expect(padState(h)).toEqual({ lift: 0, hatch: 0 });
	});
	it('refuses the call while someone stands on the pad, accepts it otherwise', () => {
		const no = callShip(newHangar(), { x: 0, z: 100 }); expect(no.h.call).toBe('stored'); expect(no.say).toMatch(/Step off/);
		const yes = callShip(newHangar(), { x: 0, z: 5 }); expect(yes.h.call).toBe('rising'); expect(padLocked(yes.h)).toBe(true); expect(padLocked(run(yes.h, LIFT_SECONDS + 1))).toBe(false);
	});
	it('raises the pad monotonically, then the roof opens and the ship may launch', () => {
		let h = callShip(newHangar(), { x: 0, z: 5 }).h, prev = -1;
		for (let i = 0; i < (LIFT_SECONDS + 1) * 10; i++) { h = stepHangar(h, 0.1); const { lift } = padState(h); expect(lift).toBeGreaterThanOrEqual(prev); prev = lift; }
		expect(h.call).toBe('ready'); expect(padState(h)).toEqual({ lift: 1, hatch: 1 }); expect(roofClearToLaunch(h)).toBe(false);
		h = run(h, 10); expect(h.iris).toBe(1); expect(roofClearToLaunch(h)).toBe(true);
	});
	it('lowers the ship, closes the roof and unlocks the pad when it is stored again', () => {
		let h = run(callShip(newHangar(), { x: 0, z: 5 }).h, LIFT_SECONDS + 12);
		h = stowShip(h); expect(h.call).toBe('lowering'); h = run(h, LIFT_SECONDS + 1);
		expect(h.call).toBe('stored'); expect(h.iris).toBe(0); expect(padLocked(h)).toBe(false);
	});
	it('does not start a second call while moving', () => {
		const a = callShip(newHangar(), { x: 0, z: 5 }).h, b = callShip(a, { x: 0, z: 5 }); expect(b.h).toBe(a); expect(b.say).toMatch(/moving/);
	});
});
