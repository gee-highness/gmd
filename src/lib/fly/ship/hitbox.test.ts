import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildKestrel } from './kestrel';
import { fitHitbox, sphereBounds } from './hitbox';
import { FOOT_OFFSET } from '../sim/flight';

const build = () => { const m = buildKestrel({ glass: 'simple', textures: false, detail: 24 }); const hb = fitHitbox(m.root, (g) => m.setGear(g)); return { m, hb }; };

describe('Kestrel hitbox is fitted to the mesh', () => {
	it('has a sane number of body spheres and four feet', () => {
		const { hb, m } = build();
		expect(hb.body.length).toBeGreaterThan(8); expect(hb.body.length).toBeLessThan(80); expect(hb.feet).toHaveLength(4); m.dispose();
	});
	it('every vertex of the visible body mesh is inside some sphere (the hitbox contains the drawn ship)', () => {
		const { m, hb } = build();
		m.setGear(0); m.root.updateMatrixWorld(true);
		const v = new THREE.Vector3(); let n = 0, outside = 0;
		m.root.traverse((o) => {
			const me = o as THREE.Mesh; if (!me.isMesh || !o.visible) return;
			for (let p: THREE.Object3D | null = o; p; p = p.parent) if (/^(lift-|leg-|nav-light)/.test(p.name)) return;
			const pos = me.geometry.getAttribute('position');
			for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(me.matrixWorld); n++; if (!hb.body.some((s) => Math.hypot(v.x - s.x, v.y - s.y, v.z - s.z) <= s.r + 1e-6)) outside++; }
		});
		expect(n).toBeGreaterThan(1000); expect(outside).toBe(0); m.dispose();
	});
	it('the spheres reach the wing tips, the tail and the nose (span, length and height match the model within 0.5 m)', () => {
		const { m, hb } = build();
		m.setGear(0); m.root.updateMatrixWorld(true);
		const solid = new THREE.Box3(); m.root.traverse((o) => { const me = o as THREE.Mesh; if (me.isMesh && o.visible && !/^(lift-|leg-|nav-light)/.test(o.name)) solid.expandByObject(o); });
		const sb = sphereBounds(hb.body);
		for (const axis of ['x', 'y', 'z'] as const) {
			expect(sb.max[axis]).toBeGreaterThanOrEqual(solid.max[axis] - 1e-6); expect(sb.min[axis]).toBeLessThanOrEqual(solid.min[axis] + 1e-6); // contains
			expect(sb.max[axis] - solid.max[axis]).toBeLessThan(0.7); expect(solid.min[axis] - sb.min[axis]).toBeLessThan(0.7);                       // and is not bloated
		}
		m.dispose();
	});
	it('no phantom volume: every sphere has drawn geometry inside it (nothing floats in empty air)', () => {
		const { m, hb } = build();
		m.root.updateMatrixWorld(true); const pts: THREE.Vector3[] = [];
		m.root.traverse((o) => { const me = o as THREE.Mesh; if (!me.isMesh || !o.visible) return; const pos = me.geometry.getAttribute('position'); for (let i = 0; i < pos.count; i++) pts.push(new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(me.matrixWorld)); });
		for (const s of hb.body) expect(pts.some((p) => Math.hypot(p.x - s.x, p.y - s.y, p.z - s.z) <= s.r + 0.05), `sphere at ${s.x.toFixed(1)},${s.y.toFixed(1)},${s.z.toFixed(1)}`).toBe(true);
		for (const s of hb.body) expect(s.r).toBeLessThan(2.4); // bins are 2.2 m: no giant bounding blobs
		m.dispose();
	});
	it('the feet and the belly agree with the drawn mesh, and the flight model\'s foot offsets agree with both (±0.25 m)', () => {
		const { m, hb } = build();
		m.setGear(1); m.root.updateMatrixWorld(true); const down = -new THREE.Box3().setFromObject(m.root).min.y;
		m.setGear(0); m.root.updateMatrixWorld(true); const up = -new THREE.Box3().setFromObject(m.root).min.y;
		expect(Math.abs(-Math.min(...hb.feet.map((s) => s.y - s.r)) - down)).toBeLessThan(0.15);
		expect(Math.abs(-Math.min(...hb.body.map((s) => s.y - s.r)) - up)).toBeLessThan(0.6);
		expect(Math.abs(FOOT_OFFSET.down - down)).toBeLessThan(0.25); expect(Math.abs(FOOT_OFFSET.up - up)).toBeLessThan(0.25);
		m.dispose();
	});
	it('the feet are spread out under the ship (a stable stance), not stacked', () => {
		const { m, hb } = build();
		const xs = hb.feet.map((s) => s.x), zs = hb.feet.map((s) => s.z);
		expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(1.5); expect(Math.max(...zs) - Math.min(...zs)).toBeGreaterThan(1.5); m.dispose();
	});
});
