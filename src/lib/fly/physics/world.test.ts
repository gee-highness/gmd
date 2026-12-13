import { describe, expect, it } from 'vitest';
import { PhysicsWorld } from './world';
describe('rapier world', () => {
	it('a ship rams a wall and bounces with restitution', async () => {
		const w = await PhysicsWorld.create(); w.addStatic('wall', [{ shape: { kind: 'box', h: [10, 10, 1] }, pos: [0, 0, 20] }], 0.5); w.addDynamic('ship', { pos: [0, 0, 0], vel: [0, 0, 10], mass: 5000, shape: { kind: 'box', h: [2, 2, 4] }, restitution: 0.5 });
		const dv = w.step(4, 'ship'); const s = w.get('ship'); expect(s.vel[2]).toBeLessThan(0); expect(s.vel[2]).toBeGreaterThan(-8); expect(dv).toBeGreaterThan(5); expect(s.pos[2]).toBeLessThan(18); w.dispose();
	});
	it('does not tunnel through a thin wall at 200 m/s (CCD)', async () => {
		const w = await PhysicsWorld.create(); w.addStatic('wall', [{ shape: { kind: 'box', h: [50, 50, 0.1] }, pos: [0, 0, 30] }]); w.addDynamic('ship', { pos: [0, 0, 0], vel: [0, 0, 200], mass: 1000, shape: { kind: 'ball', r: 1 } });
		w.step(1, 'ship'); expect(w.get('ship').pos[2]).toBeLessThan(30); w.dispose();
	});
	it('two free bodies conserve momentum', async () => {
		const w = await PhysicsWorld.create(); w.addDynamic('a', { pos: [0, 0, 0], vel: [0, 0, 10], mass: 1000, shape: { kind: 'ball', r: 1 }, restitution: 1 }); w.addDynamic('b', { pos: [0, 0, 8], vel: [0, 0, 0], mass: 3000, shape: { kind: 'ball', r: 1 }, restitution: 1 });
		const p0 = 1000 * 10; w.step(2); const a = w.get('a'), b = w.get('b'); expect(1000 * a.vel[2] + 3000 * b.vel[2]).toBeCloseTo(p0, -1); w.dispose();
	});
	it('an off-centre hit sets the ship spinning', async () => {
		const w = await PhysicsWorld.create(); w.addStatic('post', [{ shape: { kind: 'ball', r: 1 }, pos: [2.5, 0, 12] }]); w.addDynamic('ship', { pos: [0, 0, 0], vel: [0, 0, 10], mass: 4000, shape: { kind: 'box', h: [2, 2, 4] } });
		w.step(3); expect(Math.hypot(...w.get('ship').w)).toBeGreaterThan(0.01); w.dispose();
	});
	it('cylinder collider along Z blocks a ship', async () => {
		const w = await PhysicsWorld.create(); w.addStatic('hub', [{ shape: { kind: 'cylinderZ', r: 5, halfLen: 20 }, pos: [0, 0, 0] }]); w.addDynamic('ship', { pos: [0, 0, -40], vel: [0, 0, 20], mass: 1000, shape: { kind: 'ball', r: 2 } });
		w.step(4); expect(w.get('ship').pos[2]).toBeLessThan(-20); w.dispose();
	});
});
