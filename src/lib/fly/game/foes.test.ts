import { describe, expect, it } from 'vitest';
import { armOf } from './arsenal';
import { burst, firstHit, hurt, makeFoe, segmentHit, splashDamage, wave } from './foes';

describe('on-foot combat', () => {
	it('a bolt step hits a sphere ahead, misses one to the side or behind or too far', () => {
		expect(segmentHit([0, 0, 0], [0, 0, 100], [0, 0, 50], 1)).toBeCloseTo(49, 5);
		expect(segmentHit([0, 0, 0], [0, 0, 100], [5, 0, 50], 1)).toBe(-1);
		expect(segmentHit([0, 0, 0], [0, 0, 100], [0, 0, -50], 1)).toBe(-1);
		expect(segmentHit([0, 0, 0], [0, 0, 10], [0, 0, 50], 1)).toBe(-1);
		expect(segmentHit([0, 0, 0], [0, 0, 100], [0, 0, 0.5], 1)).toBe(0); // starts inside
	});
	it('the nearer foe takes the hit', () => {
		const a = makeFoe(1, [0, 0, 40]), b = makeFoe(2, [0, 0, 20]);
		expect(firstHit([a, b], [0, 0, 0], [0, 0, 100])?.foe.id).toBe(2);
	});
	it('damage kills, and a dead foe cannot be hit again', () => {
		const f = makeFoe(1, [0, 0, 10], 30);
		expect(hurt(f, armOf('pistol')!.damage)).toBe(false); expect(f.hp).toBe(12);
		expect(hurt(f, 18)).toBe(true); expect(hurt(f, 18)).toBe(false);
		expect(firstHit([f], [0, 0, 0], [0, 0, 50])).toBeUndefined();
	});
	it('every weapon does damage, and the rail outdoes the pistol', () => {
		for (const id of ['stunner', 'pistol', 'smg', 'rifle', 'scatter', 'rail', 'launcher', 'cutter']) expect(armOf(id)!.damage).toBeGreaterThan(0);
		expect(armOf('rail')!.damage).toBeGreaterThan(armOf('pistol')!.damage * 4);
	});
	it('a grenade burst falls off with distance and only the launcher has one', () => {
		const g = armOf('launcher')!;
		expect(splashDamage(g, 0)).toBe(g.damage); expect(splashDamage(g, g.splash / 2)).toBe(Math.round(g.damage / 2)); expect(splashDamage(g, g.splash + 1)).toBe(0);
		expect(splashDamage(armOf('pistol')!, 0)).toBe(0);
		const near = makeFoe(1, [2, 0, 0], 50), far = makeFoe(2, [20, 0, 0], 50);
		burst([near, far], g, [0, 0, 0]); expect(near.hp).toBeLessThan(50); expect(far.hp).toBe(50);
	});
	it('waves put drones round the player at a fair distance', () => {
		for (const p of wave(3, [0, 0, 0])) { const d = Math.hypot(p[0], p[2]); expect(d).toBeGreaterThan(25); expect(d).toBeLessThan(55); expect(p[1]).toBeGreaterThan(2); }
	});
});

import { DRONE_SHOT, droneAim, newVitals, nextShot, recover, wound } from './foes';
describe('drones fire back', () => {
	it('aims at the player within a few degrees, and not from too far or too close', () => {
		const d = droneAim([0, 0, 0], [0, 0, 40], 3)!; expect(d[2]).toBeGreaterThan(0.99); expect(Math.hypot(...d)).toBeCloseTo(1, 5);
		expect(droneAim([0, 0, 0], [0, 0, 500], 3)).toBeUndefined(); expect(droneAim([0, 0, 0], [0, 0, 2], 3)).toBeUndefined();
		expect(DRONE_SHOT.damage).toBeLessThan(15);
	});
	it('shots are spaced and differ between drones', () => {
		const a = nextShot(makeFoe(1, [0, 0, 0]), 1), b = nextShot(makeFoe(2, [0, 0, 0]), 1);
		expect(a).toBeGreaterThan(1.5); expect(a).toBeLessThan(4); expect(a).not.toBe(b);
	});
	it('the player is wounded, knocked out at zero, and heals after a calm spell', () => {
		const v = newVitals(); expect(wound(v, 40)).toBe(false); recover(v, 3); expect(v.hp).toBe(60); recover(v, 4); expect(v.hp).toBeGreaterThan(60);
		recover(v, 100); expect(v.hp).toBe(100); expect(wound(v, 100)).toBe(true); recover(v, 10); expect(v.hp).toBe(0);
	});
});
