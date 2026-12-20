// src/lib/fly/ship/cockpit.test.ts
// Every ship, from the seat: a clear view ahead through real glass, a dashboard below it, lift jets underneath.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ROSTER } from '../ships/roster';
import { CameraRig } from '../camera';
import { ViewControl } from '../viewControl';
import { loadShipModel } from './models';
import { buildShip, disposeShip } from './primitives';

const RAD = Math.PI / 180;

describe('seat view', () => {
	it.each(ROSTER.filter((s) => s.id !== 'kestrel').map((s) => s.id))('%s: clear glass ahead, dashboard below, eye above the ground', async (id) => {
		const m = await loadShipModel(THREE, id);
		m.setFirstPerson(true); m.root.updateMatrixWorld(true);
		const solid: THREE.Object3D[] = [], glass: THREE.Object3D[] = [];
		const walk = (o: THREE.Object3D) => { if (!o.visible) return; const mesh = o as THREE.Mesh; if (mesh.isMesh) (((mesh.material as THREE.Material).transparent ? glass : solid)).push(mesh); o.children.forEach(walk); };
		walk(m.root);
		const eye = new THREE.Vector3(...m.eye), ray = new THREE.Raycaster();
		const hit = (yaw: number, pitch: number, set: THREE.Object3D[]) => { ray.set(eye, new THREE.Vector3(Math.sin(yaw * RAD) * Math.cos(pitch * RAD), Math.sin(pitch * RAD), Math.cos(yaw * RAD) * Math.cos(pitch * RAD))); return ray.intersectObjects(set, false)[0]; };
		const blocked: string[] = [];
		for (let yaw = -30; yaw <= 30; yaw += 6) for (let pitch = -9; pitch <= 27; pitch += 6) { const h = hit(yaw, pitch, solid); if (h) blocked.push(`${yaw},${pitch}:${h.object.name}`); }
		expect(blocked).toEqual([]);
		expect(hit(0, 8, glass)).toBeDefined(); // it is glass you look through, not a hole
		const down = hit(0, -30, solid);
		expect(down?.distance).toBeLessThan(2); // the dashboard
		expect(m.foot + m.eye[1]).toBeGreaterThan(0.8);
		m.setFirstPerson(false);
		m.dispose();
	}, 30_000);

	it.each(ROSTER.filter((s) => s.id !== 'kestrel').map((s) => s.id))('%s: four lift jets under the hull that fire downwards', (id) => {
		const g = buildShip(THREE, id), flames: THREE.Object3D[] = [];
		g.traverse((o) => { if ((o as THREE.Bone).isBone && o.name.startsWith('lift.plume.')) flames.push(o); });
		expect(flames.length).toBe(4);
		const mech = g.userData.mech as { set(c: { lift: number }): void };
		mech.set({ lift: 1 }); g.updateMatrixWorld(true);
		for (const f of flames) expect(f.scale.y).toBeGreaterThan(0.8);
		disposeShip(g);
	});
});

describe('camera in the hand', () => {
	it('zooms and turns in the seat and outside, and goes back', () => {
		const v = new ViewControl();
		v.drag(100, 40, false); v.scale(3, false);
		expect(v.moved).toBe(true); expect(v.zoom).toBeCloseTo(3);
		v.scale(0.5, true); v.drag(50, 0, true);
		expect(v.lens).toBeCloseTo(0.5); expect(v.lookYaw).toBeGreaterThan(0);
		v.reset(true); v.reset(false);
		expect([v.yaw, v.pitch, v.zoom, v.lookYaw, v.lens]).toEqual([0, 0, 1, 0, 1]);
	});
	it('swings up, or closes in, rather than sit behind a wall', () => {
		const rig = new CameraRig('third'), at = new THREE.Vector3(), q = new THREE.Quaternion(), still = new THREE.Vector3();
		rig.blocked = (p) => p.x < -6 && p.y < 9; // a wall behind the ship, low enough to see over
		rig.update(1 / 60, at, q, still, 0, 1);
		expect(rig.blocked(rig.pose.pos)).toBe(false);
		rig.blocked = (p) => p.length() > 5; // boxed in all round
		rig.update(1 / 60, at, q, still, 0, 1);
		expect(rig.pose.pos.length()).toBeLessThanOrEqual(5.01);
	});
	it('moves the outside camera further out when zoomed, and keeps it off the ground', () => {
		const rig = new CameraRig('third'), at = new THREE.Vector3(), q = new THREE.Quaternion(), still = new THREE.Vector3();
		rig.floor = -1;
		rig.update(1 / 60, at, q, still, 0, 1); const near = rig.pose.pos.length();
		rig.view.scale(4, false); rig.update(1 / 60, at, q, still, 0, 1);
		expect(rig.pose.pos.length()).toBeGreaterThan(near * 3);
		rig.view.drag(0, -2000, false); rig.update(1 / 60, at, q, still, 0, 1);
		expect(rig.pose.pos.y).toBeGreaterThanOrEqual(-1.001);
	});
});
