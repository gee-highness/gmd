import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildShip, shipLength, disposeShip } from './primitives';
import { ROSTER } from '../ships/roster';
describe('primitive ships', () => {
	it('builds every roster ship with meshes and sensible size', () => {
		for (const s of ROSTER) {
			const g = buildShip(THREE, s.id); let n = 0; g.traverse((o) => { if ((o as THREE.Mesh).isMesh) n++; });
			expect(n, s.id).toBeGreaterThan(2);
			const b = new THREE.Box3().setFromObject(g).getSize(new THREE.Vector3()); const L = shipLength(s);
			expect(b.z, s.id).toBeGreaterThan(L * 0.5); expect(b.z, s.id).toBeLessThan(L * 2.2); expect(b.x, s.id).toBeLessThan(L * 2);
			disposeShip(g);
		}
	}, 60_000);
	it('bigger classes are longer', () => { expect(shipLength(ROSTER.find((s) => s.id === 'bulwark')!)).toBeGreaterThan(shipLength(ROSTER.find((s) => s.id === 'shrike')!) * 10); });
});
