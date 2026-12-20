import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { AURORA_LAT, buildEarthFx } from './earthfx';
describe('earth from orbit', () => {
	it('has clouds, city lights and aurora just above the surface, lit by the sun direction', () => {
		const fx = buildEarthFx(THREE);
		expect(fx.group.children.map((c) => c.name)).toEqual(['clouds', 'citylights', 'aurora']);
		for (const c of fx.group.children) { expect(c.scale.x).toBeGreaterThan(1); expect(c.scale.x).toBeLessThan(1.05); }
		fx.update(12, new THREE.Vector3(0, 3, 0));
		const u = ((fx.group.children[0] as THREE.Mesh).material as THREE.ShaderMaterial).uniforms;
		expect(u.time.value).toBe(12); expect(u.sunDir.value.toArray()).toEqual([0, 1, 0]); expect(AURORA_LAT).toBeGreaterThan(60);
		const frag = ((fx.group.children[0] as THREE.Mesh).material as THREE.ShaderMaterial).fragmentShader;
		expect(frag).toContain('flash'); expect((frag.match(/void main/g) ?? []).length).toBe(1);
		fx.dispose();
	});
});
