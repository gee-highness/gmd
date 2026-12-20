import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { ROSTER } from '../ships/roster';
import { buildShip, disposeShip, shipLength } from './primitives';
import { buildCockpit } from './cockpit';
import type { Mechanics } from './kit/mech';

/** Every ship, from the seat and from outside: you can see out, and something visibly holds it up. */
describe('every ship', () => {
	it('can be seen out of from the seat', () => {
		const blocked: string[] = [], ray = new THREE.Raycaster();
		for (let size = 0; size < 5; size++) {
			const seat = buildCockpit(THREE, { size, hull: 0x888888, accent: 0x49d6ff }); seat.updateMatrixWorld(true);
			for (const yaw of [-25, -12, 0, 12, 25]) for (const pitch of [-6, 0, 8, 15]) {
				const y = (yaw * Math.PI) / 180, p = (pitch * Math.PI) / 180;
				ray.set(new THREE.Vector3(), new THREE.Vector3(Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p)));
				const solid = ray.intersectObject(seat, true).find((h) => h.object.name !== 'glass');
				if (solid) blocked.push(`S${size} yaw ${yaw} pitch ${pitch}: ${solid.object.name || (solid.object as THREE.Mesh).geometry.type} at ${solid.distance.toFixed(2)} m`);
			}
		}
		expect(blocked).toEqual([]);
	});
	it('has four lift thrusters under it that burn downwards on lift-off', () => {
		const bad: string[] = [];
		for (const s of ROSTER) {
			if (s.id === 'kestrel') continue; // its own model, with tilting pods
			const g = buildShip(THREE, s.id), mech = g.userData.mech as Mechanics;
			mech.set({ lift: 1, gear: 1 }); for (let i = 0; i < 120; i++) mech.update(1 / 30, {});
			g.updateMatrixWorld(true);
			const plumes: THREE.Object3D[] = [];
			g.traverse((o) => { if (/^lift\.plume\.\d$/.test(o.name)) plumes.push(o); });
			const ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0);
			let through = '';
			for (const p of plumes) {
				const at = p.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, -0.25 * Math.max(0.07, shipLength(s) * 0.022), 0)); ray.set(at, down);
				const hit = ray.intersectObject(g, true).find((h) => h.object.name !== 'plume' && h.object.name !== 'glow');
				if (hit) through += ` ${p.name} burns into ${hit.object.name} on ${(hit.object as THREE.SkinnedMesh).skeleton?.bones[(hit.object as THREE.SkinnedMesh).geometry.getAttribute("skinIndex")?.getX(hit.face!.a) ?? 0]?.name} ${hit.distance.toFixed(1)} m below;`;
			}
			const lit = plumes.filter((p) => p.scale.y > 0.5);
			if (plumes.length !== 4 || lit.length !== 4 || through) bad.push(`${s.id}: ${plumes.length} jets, ${lit.length} burning;${through}`);
			disposeShip(g);
		}
		expect(bad).toEqual([]);
	}, 240_000);
});
