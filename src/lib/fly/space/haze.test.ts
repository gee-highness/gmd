import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { hazeDensity, hazeOnly, visibility } from './haze';

const seen = (density: number, d: number) => Math.exp(-((density * d) ** 2)); // what is left of a thing's contrast

describe('haze', () => {
	it('hides things past the visibility distance and leaves near ones clear', () => {
		const rho = hazeDensity('Earth', 2);
		expect(seen(rho, 2_000)).toBeGreaterThan(0.98);
		expect(seen(rho, 45_000)).toBeLessThan(0.05);
	});
	it('thickens in bad weather and thins with height', () => {
		expect(visibility('Earth', { rain: 1 })).toBeLessThan(10_000);
		expect(visibility('Earth', { fog: 1 })).toBeLessThan(1_000);
		expect(hazeDensity('Earth', 10_000)).toBeLessThan(hazeDensity('Earth', 2) / 3);
		expect(seen(hazeDensity('Earth', 400_000), 400_000)).toBeGreaterThan(0.8);
	});
	it('is absent without air', () => expect(hazeDensity('Moon', 2)).toBe(0));
	it('fades only what it is given', () => {
		const scene = new THREE.Scene(), ground = new THREE.Group(), tile = new THREE.Mesh(undefined, new THREE.MeshBasicMaterial()), star = new THREE.Mesh(undefined, new THREE.MeshBasicMaterial());
		ground.add(tile); scene.add(ground, star);
		hazeOnly(scene, [ground]);
		expect([tile.material.fog, star.material.fog]).toEqual([true, false]);
	});
});
