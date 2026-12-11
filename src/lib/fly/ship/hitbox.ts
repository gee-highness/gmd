// src/lib/fly/ship/hitbox.ts
// Hitboxes are FITTED to a ship's real mesh, never placed by hand: every vertex and every ~1 m along every triangle edge of the visible
// geometry is binned into a 1.5 m grid, and each occupied bin becomes the bounding sphere of its own points. So the union of the spheres
// always contains the whole drawn ship (tested), and a part that is added, removed or resized changes its hitbox with it.
// The landing gear is fitted separately: one small foot sphere per leg (its lowest point with the gear down), used only while the gear is down.
// Any Object3D works, so the same fitter serves the Kestrel, the pad hauler and future glTF ships.

import * as THREE from 'three';

export interface HitSphere { x: number; y: number; z: number; r: number; foot?: boolean }
export interface Hitbox { body: HitSphere[]; feet: HitSphere[] }

export interface FitOptions {
	/** Bin size in metres. */
	cell?: number;
	/** Names (prefix) of objects that are light/effects or landing gear and must not contribute to the body. */
	skip?: RegExp;
	/** Names (prefix) of the landing legs. */
	leg?: RegExp;
}

const DEFAULT_SKIP = /^(lift-|plume|glow|flame|exhaust|beam|halo|nav-light)/;
const DEFAULT_LEG = /^leg-/;

function* worldPoints(root: THREE.Object3D, include: (o: THREE.Object3D) => boolean): Generator<THREE.Vector3> {
	root.updateMatrixWorld(true);
	const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
	const stack: THREE.Object3D[] = [root];
	while (stack.length) {
		const o = stack.pop()!;
		if (!o.visible || !include(o)) continue;
		for (const ch of o.children) stack.push(ch);
		const m = o as THREE.Mesh;
		if (!m.isMesh || !m.geometry) continue;
		const pos = m.geometry.getAttribute('position'); if (!pos) continue;
		const idx = m.geometry.index;
		const tri = (i0: number, i1: number, i2: number) => {
			a.fromBufferAttribute(pos, i0).applyMatrix4(m.matrixWorld); b.fromBufferAttribute(pos, i1).applyMatrix4(m.matrixWorld); c.fromBufferAttribute(pos, i2).applyMatrix4(m.matrixWorld);
			for (const [p, q] of [[a, b], [b, c], [c, a]] as const) {
				const n = Math.min(12, Math.max(1, Math.ceil(p.distanceTo(q))));
				for (let k = 0; k < n; k++) yield_.push(new THREE.Vector3().lerpVectors(p, q, k / n));
			}
			yield_.push(new THREE.Vector3().add(a).add(b).add(c).multiplyScalar(1 / 3));
		};
		const yield_: THREE.Vector3[] = [];
		const n = idx ? idx.count : pos.count;
		for (let i = 0; i + 2 < n; i += 3) tri(idx ? idx.getX(i) : i, idx ? idx.getX(i + 1) : i + 1, idx ? idx.getX(i + 2) : i + 2);
		for (const p of yield_) yield p;
	}
}

const hasAncestor = (o: THREE.Object3D, re: RegExp) => { for (let p: THREE.Object3D | null = o; p; p = p.parent) if (p.name && re.test(p.name)) return true; return false; };

/** Fits the hitbox of `root`. `setGear(1)` must put the legs down and `setGear(0)` fold them away (the Kestrel's own setter). */
export function fitHitbox(root: THREE.Object3D, setGear: (g: number) => void, opts: FitOptions = {}): Hitbox {
	const cell = opts.cell ?? 1.5, skip = opts.skip ?? DEFAULT_SKIP, leg = opts.leg ?? DEFAULT_LEG;
	// Body: gear folded, no legs, no effects.
	setGear(0);
	const bins = new Map<string, THREE.Vector3[]>();
	for (const p of worldPoints(root, (o) => !hasAncestor(o, skip) && !hasAncestor(o, leg))) {
		const k = `${Math.floor(p.x / cell)}/${Math.floor(p.y / cell)}/${Math.floor(p.z / cell)}`;
		const l = bins.get(k); if (l) l.push(p); else bins.set(k, [p]);
	}
	const body: HitSphere[] = [];
	for (const pts of bins.values()) {
		const c = new THREE.Vector3(); for (const p of pts) c.add(p); c.divideScalar(pts.length);
		let r = 0; for (const p of pts) r = Math.max(r, p.distanceTo(c));
		body.push({ x: c.x, y: c.y, z: c.z, r: Math.max(0.3, r + 0.02) });
	}
	// Feet: gear down, the lowest point of each leg.
	setGear(1);
	const feet: HitSphere[] = [];
	root.updateMatrixWorld(true);
	// A leg is several meshes ("leg-0", "leg-0-lower"…): group them by their leading "leg-N" and take each group's lowest point.
	const groups = new Map<string, THREE.Object3D[]>();
	root.traverse((o) => { const k = /^leg-\d+/.exec(o.name ?? '')?.[0]; if (k && leg.test(o.name)) { const l = groups.get(k); if (l) l.push(o); else groups.set(k, [o]); } });
	for (const parts of groups.values()) {
		let low: THREE.Vector3 | null = null;
		for (const part of parts) for (const p of worldPoints(part, () => true)) if (!low || p.y < low.y) low = p;
		if (low) feet.push({ x: low.x, y: low.y + 0.3, z: low.z, r: 0.3, foot: true });
	}
	setGear(0);
	return { body, feet };
}

/** Axis-aligned extent of a set of spheres, for tests and debug drawing. */
export function sphereBounds(spheres: HitSphere[]): THREE.Box3 {
	const b = new THREE.Box3();
	for (const s of spheres) { b.expandByPoint(new THREE.Vector3(s.x - s.r, s.y - s.r, s.z - s.r)); b.expandByPoint(new THREE.Vector3(s.x + s.r, s.y + s.r, s.z + s.r)); }
	return b;
}
