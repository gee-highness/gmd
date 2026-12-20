// src/lib/fly/ship/cabinGlow.ts
// Faint cabin light for the seat view, so the frame and seat can be read on the night side. It is a glow on the solid
// parts rather than a lamp: a lamp also lights the canopy glass and, at night exposure, turns the whole view white.
import type * as T from 'three';

const LEVEL = 0.03;

export function cabinGlow(root: T.Object3D): (on: boolean, exposure?: number) => void {
	type Part = { m: T.MeshStandardMaterial; r: number; g: number; b: number };
	let parts: Part[] | null = null, last = 0;
	return (on, exposure = 1) => {
		const add = on ? LEVEL / Math.max(0.25, exposure) : 0;
		if (add === last) return;
		last = add;
		if (!parts) {
			const seen = new Set<T.Material>(), list: Part[] = [];
			root.traverse((o) => {
				for (const m of [(o as T.Mesh).material].flat() as T.MeshStandardMaterial[]) {
					if (!m?.isMeshStandardMaterial || m.transparent || seen.has(m)) continue;
					seen.add(m);
					list.push({ m, r: m.emissive.r, g: m.emissive.g, b: m.emissive.b });
				}
			});
			parts = list;
		}
		for (const p of parts) p.m.emissive.setRGB(p.r + add, p.g + add, p.b + add * 1.1);
	};
}
