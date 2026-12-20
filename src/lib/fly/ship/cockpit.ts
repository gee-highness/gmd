// src/lib/fly/ship/cockpit.ts
// What the pilot sees from the seat, built in real metres with the pilot's eye at the origin (nose +Z, up +Y, so the pilot's
// right hand is −X). The outside hull is hidden while this is shown, so nothing can block the view: seat, dashboard,
// controls and slim window frames below and beside the glass, and the ship's own nose beyond the windscreen.
import type * as T from 'three';
type Three = typeof import('three');
type V = [number, number, number];

import { addReadout } from './readouts';
export interface CockpitLook { size: number; hull: number; accent: number; /** people aboard: the seats you can see */ crew?: number }

/** What a glazed space offers (half width, height, length, from its base) and the scale that fits the whole station inside it. */
export interface Fit { w: number; h: number; len: number }
export function cockpitScale(size: number, g: Fit): number {
	const sz = Math.max(0, Math.min(SHAPE.length - 1, size)), { w, d, top } = SHAPE[sz]!, back = BACK[sz]!;
	return Math.max(0.4, Math.min(1, (0.4 * g.h) / top, (0.95 * g.w) / w, (0.95 * 0.6 * g.len) / d, (0.95 * 0.4 * g.len) / -back));
}
/** Show or hide the window frames, glass and nose that only the seat view needs: from outside the ship's own canopy does that job. */
export function showShell(cockpit: T.Object3D, on: boolean): void { cockpit.traverse((o) => { if (o.userData.shell) o.visible = on; }); }
const BACK = [-0.8, -0.8, -1.0, -2.6, -3.6];

/** half width, windscreen distance and header height by size class S0–S4: a canopy for small ships, a bridge for big ones */
const SHAPE = [
	{ w: 0.68, d: 0.95, top: 0.56, nose: 2.0 }, { w: 0.72, d: 0.95, top: 0.56, nose: 2.6 }, { w: 1.05, d: 1.1, top: 0.66, nose: 4.5 },
	{ w: 1.9, d: 1.7, top: 1.1, nose: 8 }, { w: 3.1, d: 2.6, top: 1.8, nose: 13 },
];

export function buildCockpit(THREE: Three, look: CockpitLook): T.Group {
	const size = Math.max(0, Math.min(SHAPE.length - 1, look.size)), { w, d, top, nose } = SHAPE[size];
	const root = new THREE.Group(); root.name = 'cockpit';
	const mats = new Map<number, T.MeshStandardMaterial>();
	const mat = (color: number, metal = 0.35) => { let m = mats.get(color); if (!m) { m = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.22, metalness: metal, roughness: 0.65, side: THREE.DoubleSide }); mats.set(color, m); } return m; };
	const glass = new THREE.MeshBasicMaterial({ color: 0x9fd4ff, transparent: true, opacity: 0.05, depthWrite: false, side: THREE.DoubleSide });
	const lit = new Map<number, T.MeshBasicMaterial>();
	const light = (color: number) => { let m = lit.get(color); if (!m) { m = new THREE.MeshBasicMaterial({ color, toneMapped: false }); lit.set(color, m); } return m; };
	let inShell = false;
	const add = (g: T.BufferGeometry, m: T.Material, name = '') => { const o = new THREE.Mesh(g, m); o.name = name; if (inShell) o.userData.shell = true; root.add(o); return o; };
	const box = (s: V, at: V, m: T.Material, rotX = 0, name = '') => { const o = add(new THREE.BoxGeometry(...s), m, name); o.position.set(...at); o.rotation.x = rotX; return o; };
	const strut = (a: V, b: V, r: number, m: T.Material) => {
		const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), o = add(new THREE.CylinderGeometry(r, r, A.distanceTo(B), 8), m, 'frame');
		o.position.copy(A).add(B).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.sub(A).normalize());
	};
	const pane = (p: [V, V, V, V]) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([...p[0], ...p[1], ...p[2], ...p[0], ...p[2], ...p[3]], 3)); g.computeVertexNormals(); add(g, glass, 'glass'); };

	const DARK = 0x1b2028, PANEL = 0x2b323d, TRIM = 0x8d96a4;
	const sill = -d * 0.36, hz = d * 0.72, tw = w * 0.78, back = BACK[size]!, floor = -1.18;

	// floor, rear bulkhead and the walls below the windows
	box([w * 2, 0.04, d - back], [0, floor, (d + back) / 2], mat(DARK));
	box([w * 2, sill - floor + 1.2, 0.05], [0, floor + (sill - floor + 1.2) / 2, back], mat(PANEL));
	for (const sx of [-1, 1]) {
		box([0.05, sill - floor, d - back], [sx * w, (sill + floor) / 2, (d + back) / 2], mat(PANEL));
		box([0.24, 0.08, d - back - 0.3], [sx * (w - 0.14), sill - 0.14, (d + back) / 2 - 0.1], mat(DARK)); // side console
		for (let i = 0; i < 5; i++) box([0.05, 0.012, 0.05], [sx * (w - 0.14), sill - 0.095, -0.15 + i * 0.13], light(i % 3 === 0 ? look.accent : 0x49d6ff));
	}
	box([w * 2, sill - floor, 0.05], [0, (sill + floor) / 2, d], mat(PANEL)); // front wall under the windscreen

	// window frames and glass: windscreen, two sides and a roof light
	inShell = true;
	for (const sx of [-1, 1]) {
		strut([sx * w, sill, d], [sx * tw, top, hz], 0.022, mat(DARK)); // front pillar
		strut([sx * w, sill, d], [sx * w, sill, back], 0.028, mat(TRIM));
		strut([sx * w, sill, -0.2], [sx * tw, top, -0.2], 0.03, mat(DARK)); // pillar beside the seat
		strut([sx * tw, top, hz], [sx * tw, top, back], 0.025, mat(DARK));
		strut([sx * w, sill, back], [sx * tw, top, back], 0.03, mat(DARK));
		pane([[sx * w, sill, d], [sx * w, sill, back], [sx * tw, top, back], [sx * tw, top, hz]]);
	}
	strut([-w, sill, d], [w, sill, d], 0.03, mat(TRIM));
	strut([-tw, top, hz], [tw, top, hz], 0.028, mat(DARK));
	strut([-tw, top, back], [tw, top, back], 0.03, mat(DARK));
	pane([[-w, sill, d], [w, sill, d], [tw, top, hz], [-tw, top, hz]]);
	pane([[-tw, top, hz], [tw, top, hz], [tw, top, back], [-tw, top, back]]);
	if (size >= 3) for (const x of [-w * 0.66, w * 0.66]) strut([x, sill, d], [x * 0.78, top, hz], 0.02, mat(DARK)); // bridge mullions, well off centre
	box([0.3, 0.03, 0.04], [0, top - 0.03, hz - 0.02], light(0xffd9a0));

	// seats: the pilot's, and crew seats where the ship carries them
	inShell = false;
	const seat = (x: number, z: number) => {
		box([0.5, 0.09, 0.48], [x, -0.74, z - 0.05], mat(0x3a2f28, 0.1));
		box([0.46, 0.72, 0.09], [x, -0.36, z - 0.34], mat(0x3a2f28, 0.1), -0.12);
		box([0.24, 0.18, 0.08], [x, 0.04, z - 0.38], mat(0x3a2f28, 0.1));
		box([0.1, 0.36, 0.1], [x, -0.96, z - 0.05], mat(TRIM, 0.8));
		for (const sx of [-1, 1]) box([0.06, 0.05, 0.36], [x + sx * 0.3, -0.52, z - 0.04], mat(DARK));
	};
	seat(0, 0);
	const dash = (x: number, y: number, z: number, wide: number) => {
		box([wide, 0.07, 0.26], [x, y, z], mat(DARK), 0.5, 'dash');
		box([wide * 0.94, 0.3, 0.06], [x, y - 0.2, z + 0.1], mat(PANEL), 0, 'dash');
		const n = wide > 0.9 ? 3 : 2;
		for (let i = 0; i < n; i++) {
			const sw = (wide * 0.82) / n, sxp = x - (wide * 0.41) + sw * (i + 0.5);
			box([sw * 0.9, 0.006, 0.17], [sxp, y + 0.04, z], light(0x0a3a4c), 0.5, 'screen');
			/* a live screen, tipped back to face the pilot */
			addReadout(THREE, root, n === 2 ? (i ? 'flight' : 'ship') : (['nav', 'flight', 'ship'] as const)[i]!, [sxp, y + 0.085, z - 0.03], [-1, 0, 0], [0, 0.68, -0.73], sw * 0.9, 0.13);
		}
	};
	dash(0, -0.45, 0.72, Math.min(1.3, w * 1.7));
	/* the others, in the order they would be filled: beside the pilot on bigger ships, then in rows behind */
	const side = size === 2 ? w - 0.34 : 0.75 + 0.75, behind = [0.6, 1.5, 2.4].filter((x) => x < w - 0.3);
	const extra: [number, number, boolean][] = size <= 1 ? [[0, -0.75, false]] : size === 2 ? [[side, -0.05, true], [-side, -0.05, true], [0.45, -0.9, false], [-0.45, -0.9, false]] : [
		...Array.from({ length: Math.min(2, size - 2) }, (_, i) => [[0.75 + (i + 1) * 0.75, 0.25, true], [-(0.75 + (i + 1) * 0.75), 0.25, true]] as [number, number, boolean][]).flat(),
		...[-0.95, -1.75, -2.55].filter((z) => z > back + 0.4).flatMap((z) => behind.flatMap((x) => [[x, z, false], [-x, z, false]] as [number, number, boolean][]))];
	const crew = Math.max(1, Math.min(look.crew ?? 1 + extra.length, 1 + extra.length));
	for (const [x, z, withDash] of extra.slice(0, crew - 1)) { seat(x, z); if (withDash) dash(x, size === 2 ? -0.5 : -0.52, size === 2 ? 0.7 : 1.0, size === 2 ? 0.45 : 0.62); }

	// flight stick on the right hand, throttle on the left, pedals
	strut([-0.27, -0.78, 0.3], [-0.27, -0.52, 0.34], 0.018, mat(TRIM, 0.8));
	box([0.055, 0.12, 0.05], [-0.27, -0.47, 0.345], mat(DARK), 0.2);
	box([0.03, 0.02, 0.02], [-0.27, -0.41, 0.335], light(look.accent));
	box([0.12, 0.06, 0.3], [0.34, -0.66, 0.24], mat(DARK));
	box([0.05, 0.13, 0.06], [0.34, -0.57, 0.3], mat(TRIM, 0.8), 0.35);
	for (const sx of [-1, 1]) box([0.16, 0.03, 0.22], [sx * 0.15, -1.05, 0.62], mat(TRIM, 0.8), -0.7);

	// the ship's nose ahead, in its own paint, below the line of sight
	inShell = true;
	const z0 = d + 0.06, z1 = d + nose, y0 = -z0 * 0.5, y1 = -Math.max(0.62, z1 * 0.2), a = w * 0.9, b = Math.max(0.12, w * 0.18);
	const wedge = new THREE.BufferGeometry(), P: V[] = [[-a, y0, z0], [a, y0, z0], [b, y1, z1], [-b, y1, z1], [-a, y0 - 0.6, z0], [a, y0 - 0.6, z0], [b, y1 - 0.12, z1], [-b, y1 - 0.12, z1]];
	wedge.setAttribute('position', new THREE.Float32BufferAttribute([0, 1, 2, 0, 2, 3, 1, 5, 6, 1, 6, 2, 4, 0, 3, 4, 3, 7, 3, 2, 6, 3, 6, 7].flatMap((i) => P[i]), 3)); wedge.computeVertexNormals();
	add(wedge, mat(look.hull, 0.45), 'nose');
	strut([0, y0 + 0.012, z0], [0, y1 + 0.012, z1], 0.014, mat(look.accent, 0.3));
	for (const sx of [-1, 1]) box([0.05, 0.03, 0.05], [sx * b, y1 + 0.03, z1 - 0.05], light(sx > 0 ? 0xff5a4a : 0x4aff7a));
	return root;
}
