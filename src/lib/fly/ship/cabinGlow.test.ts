import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { cabinGlow } from './cabinGlow';

describe('cabin glow', () => {
	const build = () => {
		const solid = new THREE.MeshStandardMaterial({ color: 0x222222 }), glass = new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.1 });
		const root = new THREE.Group();
		root.add(new THREE.Mesh(new THREE.BoxGeometry(), solid), new THREE.Mesh(new THREE.BoxGeometry(), glass));
		return { solid, glass, set: cabinGlow(root) };
	};
	it('lifts the solid cabin parts and leaves the glass clear', () => {
		const { solid, glass, set } = build();
		set(true, 1);
		expect(solid.emissive.r).toBeGreaterThan(0.01);
		expect(glass.emissive.r).toBe(0);
	});
	it('stays equally faint when the night exposure is high', () => {
		const { solid, set } = build();
		set(true, 1); const day = solid.emissive.r;
		set(true, 14);
		expect(solid.emissive.r * 14).toBeCloseTo(day, 4);
	});
	it('puts the ship back as it was outside the seat', () => {
		const { solid, set } = build();
		set(true, 3); set(false, 3);
		expect(solid.emissive.r).toBe(0);
	});
});
