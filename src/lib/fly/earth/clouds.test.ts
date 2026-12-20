import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CLOUD_ALT, cloudDisc, createClouds } from './clouds';
import { geodeticToEcef } from './geo';

describe('cloud layer', () => {
	it('is a disc centred on the camera with valid triangles', () => {
		const d = cloudDisc(8, 12, 1000);
		expect(Math.max(...d.idx)).toBeLessThan(d.pos.length / 3);
		let far = 0;
		for (let i = 0; i < d.pos.length; i += 3) far = Math.max(far, Math.hypot(d.pos[i]!, d.pos[i + 2]!));
		expect(far).toBeCloseTo(1000, 0);
	});
	it('sits at cloud height and is gone from orbit', () => {
		const c = createClouds(true), local = new THREE.Vector3(1, 2, 3), basis = new THREE.Matrix4();
		c.update(local, geodeticToEcef(0.1, 0.2, 200), basis, 0.5, 10);
		const u = (c.mesh.material as THREE.ShaderMaterial).uniforms;
		expect(c.mesh.visible).toBe(true);
		expect(c.mesh.position.equals(local)).toBe(true);
		expect(u['uHeight']!.value).toBeCloseTo(CLOUD_ALT - 200, 0);
		c.update(local, geodeticToEcef(0.1, 0.2, 200000), basis, 0.5, 11);
		expect(c.mesh.visible).toBe(false);
		c.dispose();
	});
});
