import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildSatModel, disposeSat } from './satmodels';
import { SATELLITES } from '../worlds/satellites';
describe('satellite models', () => {
	it('every catalogue object, and every debris kind, builds a non-empty model of sane size', () => {
		for (const k of [...SATELLITES.map((s) => s.id), 'rocket-body', 'defunct-satellite', 'fragment', 'paint-fleck', 'unknown']) { const g = buildSatModel(THREE, k); expect(g.children.length).toBeGreaterThan(0); const b = new THREE.Box3().setFromObject(g), size = b.getSize(new THREE.Vector3()); expect(Math.max(size.x, size.y, size.z)).toBeGreaterThan(0.2); expect(Math.max(size.x, size.y, size.z)).toBeLessThan(3); disposeSat(g); }
	}, 90000); // every model also bakes its shading
	it('distinct silhouettes for the headline objects', () => { const sig = (k: string) => { const s = new THREE.Box3().setFromObject(buildSatModel(THREE, k)).getSize(new THREE.Vector3()); return [s.x, s.y, s.z].map((v) => v.toFixed(2)).join(','); }; expect(new Set(['iss', 'hubble', 'gps', 'rocket-body', 'jwst'].map(sig)).size).toBe(5); });
});
