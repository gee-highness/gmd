// src/lib/fly/ship/satmodels.ts
// Primitive models for the satellite catalogue and debris, built at unit scale (about 1 long on z) so the scene scales them to their size. Each recognisable
// object has its own silhouette (ISS truss and arrays, Hubble tube, GPS bus, geostationary dishes, rocket bodies, shredded panels) instead of one generic box.
import type * as T from 'three';
import { pbrMaterial, scaleUV } from '../gfx/pbr';
type Three = typeof import('three');
export const modelKey = (satId: string | null, kind: string): string => satId ?? kind;
export function buildSatModel(THREE: Three, key: string): T.Group {
	const g = new THREE.Group(), mat = (c: number, m = 0.6, r = 0.4, e = 0) => { const metallic = m >= 0.7; const o = pbrMaterial(THREE, metallic ? 'brushedSteel' : 'hullPanel', { size: 512, tint: c, color: metallic ? c : 0xffffff, params: { emissive: e } }).material; if (e) o.emissiveIntensity = 0.6; void r; return o; };
	const metal = mat(0xcfd6de), gold = mat(0xd8b060, 0.8, 0.3), dark = mat(0x2a2f38), panel = mat(0x23407a, 0.8, 0.25, 0x0a1a30), white = mat(0xf2f2f2, 0.2, 0.6), rust = mat(0x6a5a50, 0.3, 0.8), burnt = mat(0x3a3430, 0.2, 0.9);
	const box = (w: number, h: number, d: number, m: T.Material, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(scaleUV(new THREE.BoxGeometry(w, h, d), 2), m); o.position.set(x, y, z); g.add(o); return o; };
	const cyl = (r: number, len: number, m: T.Material, x = 0, y = 0, z = 0, axis: 'x' | 'y' | 'z' = 'z') => { const o = new THREE.Mesh(scaleUV(new THREE.CylinderGeometry(r, r, len, 16), 2), m); if (axis === 'z') o.rotation.x = Math.PI / 2; if (axis === 'x') o.rotation.z = Math.PI / 2; o.position.set(x, y, z); g.add(o); return o; };
	const dish = (r: number, m: T.Material, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2.4), m); o.rotation.x = -Math.PI / 2; o.position.set(x, y, z); g.add(o); return o; };
	const sphere = (r: number, m: T.Material, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), m); o.position.set(x, y, z); g.add(o); return o; };
	switch (key) {
		case 'iss': case 'tiangong': { const t = key === 'iss'; box(2.4, 0.05, 0.05, metal); [-1, 1].forEach((s) => { box(0.5, 0.01, 0.22, panel, s * 0.95, 0.12, 0); box(0.5, 0.01, 0.22, panel, s * 0.95, -0.12, 0); }); cyl(0.07, 0.8, white, 0, 0, 0.1); cyl(0.05, 0.5, metal, 0.18, 0, 0.18); cyl(0.05, 0.5, metal, -0.18, 0, 0.2); if (!t) { cyl(0.06, 0.6, white, 0.5, 0, 0, 'x'); } box(0.4, 0.01, 0.12, mat(0xcc9a60, 0.4, 0.5), 0, 0.15, -0.3); g.scale.setScalar(0.42); break; }
		case 'hubble': { cyl(0.12, 0.9, mat(0xc0c4cc, 0.9, 0.3)); cyl(0.14, 0.12, dark, 0, 0, 0.5); [-1, 1].forEach((s) => box(0.5, 0.01, 0.2, panel, s * 0.4, 0, -0.05)); cyl(0.13, 0.25, gold, 0, 0, -0.55); break; }
		case 'gps': case 'navigation': { box(0.3, 0.3, 0.5, gold); [-1, 1].forEach((s) => box(0.7, 0.01, 0.35, panel, s * 0.55, 0, 0)); cyl(0.02, 0.35, metal, 0, 0.3, 0.1, 'y'); break; }
		case 'geo': case 'comms': { box(0.35, 0.35, 0.5, gold); [-1, 1].forEach((s) => { box(0.8, 0.01, 0.3, panel, s * 0.65, 0, 0); dish(0.18, white, s * 0.22, 0.3, 0.1); }); break; }
		case 'leo-mega': { box(0.25, 0.06, 0.4, mat(0xdadde2, 0.3, 0.4)); box(0.1, 0.01, 0.9, panel, 0.35, 0, -0.1); break; }
		case 'weather': case 'science': case 'lro': case 'mro': case 'maven': case 'juno': case 'europa-lab': { box(0.3, 0.3, 0.4, gold); [-1, 1].forEach((s) => box(0.5, 0.01, 0.25, panel, s * 0.45, 0, 0)); dish(0.2, white, 0, 0.25, 0.1); cyl(0.015, 0.4, metal, 0, 0, -0.35); break; }
		case 'probe': case 'voyager': case 'pioneer': case 'nh': case 'parker': { dish(0.4, white, 0, 0, 0.25); box(0.18, 0.18, 0.15, gold, 0, 0, 0.1); cyl(0.01, 0.9, metal, 0.35, 0, -0.1, 'x'); cyl(0.04, 0.2, burnt, -0.25, 0, -0.1, 'x'); break; }
		case 'relay': case 'relay-net': { dish(0.5, white, 0, 0, 0.1); box(0.15, 0.15, 0.2, gold, 0, 0, -0.1); [-1, 1].forEach((s) => box(0.5, 0.01, 0.2, panel, s * 0.45, 0, -0.1)); break; }
		case 'gateway': case 'station': case 'ring': case 'pluto-gate': case 'titan-port': { cyl(0.12, 0.8, white); cyl(0.2, 0.2, metal, 0, 0, 0.45); box(1.4, 0.02, 0.02, metal); [-1, 1].forEach((s) => box(0.45, 0.01, 0.3, panel, s * 0.55, 0, -0.2)); break; }
		case 'depot': case 'l-depots': case 'he3-scoops': { sphere(0.22, metal, -0.25); sphere(0.22, metal, 0.25); cyl(0.04, 0.6, dark); box(0.9, 0.01, 0.2, panel, 0, 0.3, 0); break; }
		case 'drydock': case 'shipyard': { for (const s of [-1, 1]) for (const t of [-1, 1]) cyl(0.025, 1, metal, s * 0.4, t * 0.4, 0); box(0.9, 0.03, 0.03, metal, 0, 0.4, 0.5); box(0.9, 0.03, 0.03, metal, 0, -0.4, 0.5); box(0.03, 0.9, 0.03, metal, 0.4, 0, 0.5); box(0.03, 0.9, 0.03, metal, -0.4, 0, 0.5); break; }
		case 'moon-driver': case 'ceres-mine': case 'mining': { box(0.5, 0.3, 0.5, rust); cyl(0.02, 1, metal, 0.3, 0.2, 0); box(0.3, 0.02, 0.2, panel, -0.4, 0.2, 0); break; }
		case 'picket': case 'defence': { box(0.25, 0.25, 0.8, mat(0x704040)); box(0.6, 0.01, 0.2, panel, 0, 0.1, -0.1); cyl(0.03, 0.4, dark, 0, 0, 0.55); break; }
		case 'jwst': case 'soho': { box(0.9, 0.01, 0.5, mat(0xe0c070, 0.9, 0.2), 0, -0.1, 0); box(0.3, 0.25, 0.3, mat(0xb8b8c0)); [-0.25, 0, 0.25].forEach((x) => dish(0.1, gold, x, 0.3, 0)); break; }
		case 'rovers': case 'lander': { box(0.3, 0.12, 0.4, white); [-1, 1].forEach((s) => [-1, 0, 1].forEach((z) => cyl(0.05, 0.04, dark, s * 0.2, -0.1, z * 0.15, 'x'))); cyl(0.01, 0.3, metal, 0, 0.2, 0.1, 'y'); break; }
		case 'rocket-body': { cyl(0.15, 1, mat(0xd8d4cc, 0.3, 0.6)); cyl(0.1, 0.15, burnt, 0, 0, -0.55); cyl(0.06, 0.1, dark, 0, 0, 0.55); box(0.32, 0.03, 0.05, mat(0xb03030, 0.3, 0.6), 0, 0, 0.1); break; }
		case 'defunct-satellite': { box(0.3, 0.3, 0.4, gold); box(0.7, 0.01, 0.3, burnt, 0.5, 0.05, 0.05).rotation.z = 0.5; box(0.35, 0.01, 0.3, panel, -0.35, 0, 0).rotation.y = 0.7; cyl(0.015, 0.5, metal, 0, 0.3, 0, 'x'); break; }
		case 'fragment': { const m = burnt; box(0.5, 0.05, 0.35, m).rotation.set(0.4, 0.8, 0.2); box(0.3, 0.04, 0.2, rust, 0.25, 0.1, 0.1).rotation.set(1, 0.3, 0.5); break; }
		case 'paint-fleck': { box(0.3, 0.02, 0.3, white); break; }
		default: { box(0.3, 0.3, 0.6, metal); [-1, 1].forEach((s) => box(0.5, 0.01, 0.25, panel, s * 0.4, 0, 0)); }
	}
	return g;
}
export function disposeSat(g: T.Object3D) { g.traverse((o) => { const m = o as T.Mesh; if (m.isMesh) { m.geometry.dispose(); (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => x.dispose()); } }); }
