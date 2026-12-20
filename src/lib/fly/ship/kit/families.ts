// src/lib/fly/ship/kit/families.ts
// The ship families. All designs are original; they share one engineering logic: thrust through the centre line, crew
// forward, mass near the middle, radiators that fold, attitude jets at both ends, legs under whatever lands.
import { hull, plateHull, wing, PROFILES, rand, type Station } from './hull';
import type { V3 } from './rig';
import { boxAt, canopy, dish, legs, livery, mast, navLights, rcs, shade, trim, tubeAt, windows, DARK, GREY, GOLD, type Ctx } from './parts';

export type Family = 'needle' | 'nacelle' | 'stealth' | 'hauler' | 'yacht' | 'gunboat' | 'capital' | 'twinhull' | 'liner' | 'pod';
type Z = number;

const st = (L: number, W: number, H: number, rows: [z: number, w: number, h: number, y?: number][]): Station[] => rows.map(([z, w, h, y = 0]) => [z * L, w * W, h * H, y * H]);
const flipX = (p: V3, sx: number): V3 => [p[0] * sx, p[1], p[2]];
const wingAt = (c: Ctx, sx: number, pts: [V3, V3, V3, V3], thick: number, paint: ReturnType<typeof livery>, ns = 7, nt = 6) =>
	wing(c.THREE, c.batch, pts.map((p) => flipX(p, sx)) as [V3, V3, V3, V3], thick, { ns, nt, paint: (s, t) => paint(1 - t, s < 0.72 ? 0.2 + s * 0.1 : 0.55, sx), seed: c.seed + sx });

/** White-and-gold lance: long needle nose, side sponsons with lit rails, twin canted fins. */
function needle(c: Ctx) {
	const { L, rig, kit, THREE } = c, W = L * 0.115, H = W * 0.62;
	const body = hull(THREE, st(L, W, H, [[-0.4, 0.8, 0.7], [-0.24, 1.05, 1], [-0.04, 0.86, 1.02], [0.14, 0.62, 0.8], [0.32, 0.34, 0.46, -0.05], [0.5, 0.02, 0.04, -0.2]]), PROFILES.sleek);
	const paint = livery({ base: c.base, accent: c.accent, stripes: [[0.3, 0.44]], spine: 0.06, bays: [{ s: [0.1, 0.24], t: [0.5, 0.66] }], lights: [{ s: [0.5, 0.78], t: [0.52, 0.55], color: 0xffb45a }] }, c.seed);
	plateHull(THREE, c.batch, body, { ns: c.ns, nt: c.nt, thick: L * 0.0035, paint, seed: c.seed });
	canopy(c, [0, H * 0.78, L * 0.06], W * 0.42, H * 0.55, L * 0.3, 6);
	trim(c, body, 0.47, -L * 0.38, L * 0.46, L * 0.0016, GOLD);
	trim(c, body, 0.6, -L * 0.3, L * 0.3, L * 0.0009, 0xffb45a, 'lamp');
	for (const sx of [-1, 1]) {
		const x = sx * W * 1.55, pod = hull(THREE, st(L, W * 0.3, H * 0.34, [[-0.42, 0.8, 0.9, -0.1], [-0.3, 1, 1.1, -0.1], [-0.1, 0.85, 0.9, -0.2], [0.06, 0.3, 0.3, -0.25], [0.12, 0.02, 0.03, -0.25]]), PROFILES.sleek, x);
		plateHull(THREE, c.batch, pod, { ns: Math.round(c.ns * 0.6), nt: 4, thick: L * 0.0025, paint: livery({ base: c.base, accent: c.accent, stripes: [[0.34, 0.5]], lights: [{ s: [0.35, 0.8], t: [0.5, 0.56], color: 0xffb45a }] }, c.seed + sx), seed: c.seed + sx });
		wingAt(c, sx, [[W * 0.8, -H * 0.1, L * 0.02], [W * 1.45, -H * 0.2, -L * 0.14], [W * 1.45, -H * 0.2, -L * 0.3], [W * 0.82, -H * 0.1, -L * 0.34]], H * 0.22, paint);
		// canted fins with a hinged rudder
		wingAt(c, sx, [[W * 0.5, H * 0.6, -L * 0.2], [W * 1.15, H * 2.1, -L * 0.42], [W * 1.12, H * 2.05, -L * 0.47], [W * 0.55, H * 0.55, -L * 0.34]], H * 0.14, paint, 6, 4);
		kit.flap([sx * W * 0.55, H * 0.55, -L * 0.34], wingFlap(c, [sx * W * 0.55, H * 0.55, -L * 0.345], [sx * W * 1.12, H * 2.05, -L * 0.475], L * 0.05, L * 0.003), c.accent, [sx * 0.57, 1.5, -0.13 * L / H], (s) => s.yaw);
		kit.flap([sx * W * 0.82, -H * 0.1, -L * 0.34], wingFlap(c, [sx * W * 0.82, -H * 0.1, -L * 0.343], [sx * W * 1.45, -H * 0.2, -L * 0.303], L * 0.045, L * 0.004), c.accent, [1, -sx * 0.1, sx * 0.06], (s) => -s.pitch - sx * s.roll);
		kit.engine([x, -H * 0.04, -L * 0.43], W * 0.2, 0xffa04a);
		boxAt(c, 'metal', DARK, W * 0.06, W * 0.06, L * 0.14, [x, -H * 0.3, L * 0.02]);
		tubeAt(c, 'glow', 0xffa04a, [[x, -H * 0.34, -L * 0.02], [x, -H * 0.36, L * 0.14]], W * 0.02);
	}
	kit.engine([0, 0, -L * 0.42], W * 0.42, 0xffa04a);
	rcs(c, body, L * 0.3, 0.45); rcs(c, body, -L * 0.3, 0.3);
	navLights(c, W * 1.85, -H * 0.1, -L * 0.2);
	kit.airbrake([0, H * 1.05, -L * 0.2], W * 0.5, L * 0.09, c.base);
	kit.bayDoors([0, -H * 0.66, -L * 0.04], W * 0.62, L * 0.18, DARK);
	rig.add('metal', new THREE.CylinderGeometry(L * 0.0025, L * 0.0008, L * 0.09, 8).rotateX(Math.PI / 2).translate(0, -H * 0.2, L * 0.53), rig.root, GREY);
	legs(c, [[W * 0.7, -L * 0.24], [W * 0.34, L * 0.16]], () => -H * 0.55);
	return { halfW: W * 1.85, deck: H * 1.05, belly: H * 0.62, W };
}

/** A thin hinged surface trailing aft of the line a-b. */
function wingFlap(c: Ctx, a: V3, b: V3, chord: number, t: number) {
	const { THREE } = c, A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), back = new THREE.Vector3(0, 0, -chord), n = B.clone().sub(A).cross(back).normalize().multiplyScalar(t);
	const p = [A, B, B.clone().add(back), A.clone().add(back)], q = [...p.map((v) => v.clone().add(n)), ...p.map((v) => v.clone().sub(n))];
	const idx = [0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6, 0, 4, 5, 0, 5, 1, 1, 5, 6, 1, 6, 2, 2, 6, 7, 2, 7, 3, 3, 7, 4, 3, 4, 0];
	const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(idx.flatMap((i) => q[i].toArray()), 3)); g.computeVertexNormals(); return g;
}

/** White-and-black explorer: arrow hull, glazed nose, two engine nacelles out on struts, exposed machinery flanks. */
function nacelle(c: Ctx) {
	const { L, kit, THREE } = c, W = L * 0.14, H = W * 0.56;
	const body = hull(THREE, st(L, W, H, [[-0.34, 0.9, 0.9], [-0.18, 1.12, 1], [0.0, 0.92, 0.96], [0.18, 0.6, 0.78, -0.06], [0.34, 0.34, 0.5, -0.2], [0.5, 0.05, 0.1, -0.42]]), PROFILES.sleek);
	const paint = livery({ base: c.base, accent: c.accent, stripes: [[0.56, 0.6]], nose: 0.95, bays: [{ s: [0.12, 0.46], t: [0.4, 0.62] }] }, c.seed);
	plateHull(THREE, c.batch, body, { ns: c.ns, nt: c.nt, thick: L * 0.004, paint, seed: c.seed });
	canopy(c, [0, H * 0.66, L * 0.16], W * 0.46, H * 0.62, L * 0.22, 4);
	trim(c, body, 0.3, -L * 0.3, L * 0.34, L * 0.0028, DARK);
	trim(c, body, 0.52, -L * 0.32, L * 0.44, L * 0.0012, 0x6fd4ff, 'lamp');
	tubeAt(c, 'glow', 0xff8a3a, [body.point(-L * 0.2, 0.5, 1, L * 0.01), body.point(0, 0.5, 1, L * 0.012)], W * 0.035);
	tubeAt(c, 'glow', 0xff8a3a, [body.point(-L * 0.2, 0.5, -1, L * 0.01), body.point(0, 0.5, -1, L * 0.012)], W * 0.035);
	for (const sx of [-1, 1]) {
		const x = sx * W * 1.75, r = W * 0.27, pod = hull(THREE, st(L, r, r, [[-0.44, 0.84, 0.84], [-0.36, 1, 1], [-0.14, 1, 1], [-0.02, 0.86, 0.86], [0.04, 0.4, 0.4]]), PROFILES.round, x);
		plateHull(THREE, c.batch, pod, { ns: Math.round(c.ns * 0.55), nt: 5, thick: L * 0.0028, paint: livery({ base: c.base, accent: c.accent, stripes: [[0.8, 1]], bays: [{ s: [0.82, 0.95], t: [0.3, 0.7] }] }, c.seed + sx), seed: c.seed + sx * 3 });
		c.rig.add('chrome', new THREE.TorusGeometry(r * 0.56, r * 0.14, 10, 28).translate(x, 0, L * 0.045), c.rig.root, 0x8d96a4);
		c.rig.add('glow', new THREE.CircleGeometry(r * 0.46, 24).translate(x, 0, L * 0.042), c.rig.root, 0x6fd4ff);
		kit.engine([x, 0, -L * 0.455], r * 0.82);
		// swept pylon
		wingAt(c, sx, [[W * 0.85, H * 0.1, -L * 0.1], [W * 1.55, H * 0.02, -L * 0.18], [W * 1.55, H * 0.02, -L * 0.29], [W * 0.85, H * 0.1, -L * 0.3]], H * 0.3, paint, 4, 5);
		tubeAt(c, 'chrome', [[sx * W * 0.8, -H * 0.2, -L * 0.14], [sx * W * 1.2, -H * 0.3, -L * 0.2], [sx * W * 1.55, -H * 0.1, -L * 0.22]] as never, [[sx * W * 0.8, -H * 0.2, -L * 0.14], [sx * W * 1.2, -H * 0.3, -L * 0.2], [sx * W * 1.55, -H * 0.1, -L * 0.22]], W * 0.03);
		kit.radiator([sx * W * 0.95, H * 0.55, -L * 0.24], sx, 3, W * 0.3, L * 0.1);
		boxAt(c, 'lamp', 0x9fd8ff, W * 0.05, W * 0.05, L * 0.03, [x + sx * r * 0.99, 0, -L * 0.06]);
	}
	kit.engine([0, -H * 0.05, -L * 0.37], W * 0.34);
	rcs(c, body, L * 0.28, 0.42); rcs(c, body, -L * 0.28, 0.25);
	navLights(c, W * 2.05, 0, -L * 0.2);
	kit.airbrake([0, H * 1.02, -L * 0.14], W * 0.55, L * 0.08, c.base);
	kit.bayDoors([0, -H * 0.58, -L * 0.06], W * 0.8, L * 0.22, c.base);
	legs(c, [[W * 0.72, -L * 0.22], [W * 0.34, L * 0.18]], () => -H * 0.55);
	return { halfW: W * 2.05, deck: H, belly: H * 0.6, W };
}

/** Faceted black delta with two ducted lift fans whose rotors spin up with the throttle. */
function stealth(c: Ctx) {
	const { L, kit, THREE, rig } = c, W = L * 0.17, H = W * 0.34;
	const body = hull(THREE, st(L, W, H, [[-0.34, 0.85, 0.8], [-0.14, 1, 1], [0.08, 0.66, 0.9], [0.28, 0.36, 0.6, -0.12], [0.5, 0.01, 0.04, -0.4]]), PROFILES.facet, 0, false);
	const paint = livery({ base: c.base, accent: shade(c.base, 1.35), dark: 0x0e1116, stripes: [[0.24, 0.3]], lights: [{ s: [0.82, 0.93], t: [0.02, 0.12], color: 0xd9b25a }] }, c.seed);
	plateHull(THREE, c.batch, body, { ns: c.ns, nt: c.nt, thick: L * 0.004, paint, seed: c.seed, flat: true });
	const R = L * 0.115, cx = W * 1.5, cz = -L * 0.17;
	for (const sx of [-1, 1]) {
		wingAt(c, sx, [[W * 0.62, 0, L * 0.14], [cx + R * 0.2, 0, cz + R * 1.05], [cx + R * 0.2, 0, cz + R * 0.95], [W * 0.62, 0, cz + R * 0.95]], H * 0.55, paint);
		wingAt(c, sx, [[W * 0.62, 0, cz - R * 0.95], [cx + R * 0.2, 0, cz - R * 0.95], [cx + R * 0.5, 0, cz - R * 1.5], [W * 0.62, 0, -L * 0.42]], H * 0.55, paint, 5, 4);
		wingAt(c, sx, [[cx + R * 0.95, 0, cz + R * 0.7], [cx + R * 1.75, 0, cz - R * 0.5], [cx + R * 1.6, 0, cz - R * 1.3], [cx + R * 0.95, 0, cz - R * 0.75]], H * 0.4, paint, 5, 4);
		for (const [dy, col] of [[H * 0.3, 0x353c47], [-H * 0.3, 0x14171c]] as const) rig.add('paint', new THREE.TorusGeometry(R * 1.06, R * 0.11, 4, 8).rotateX(Math.PI / 2).translate(sx * cx, dy, cz), rig.root, col);
		rig.add('metal', new THREE.CylinderGeometry(R, R, H * 0.62, 32, 1, true).translate(sx * cx, 0, cz), rig.root, 0x2b313b);
		rig.add('metal', new THREE.CylinderGeometry(R * 0.96, R * 0.96, H * 0.6, 32, 1, true).scale(-1, 1, 1).translate(sx * cx, 0, cz), rig.root, 0x20252d);
		for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; boxAt(c, i % 4 === 0 ? 'lamp' : 'metal', i % 4 === 0 ? 0xffb45a : 0x4b5462, R * 0.07, H * 0.45, R * 0.07, [sx * cx + Math.cos(a) * R * 0.9, 0, cz + Math.sin(a) * R * 0.9], undefined, [0, -a, 0]); }
		for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.6; boxAt(c, 'metal', DARK, R * 1.8, H * 0.08, R * 0.08, [sx * cx, -H * 0.24, cz], undefined, [0, a, 0]); }
		const fan = kit.spinner([sx * cx, 0, cz], [0, 1, 0], sx * 38, (s) => s.throttle);
		rig.add('chrome', new THREE.CylinderGeometry(R * 0.2, R * 0.24, H * 0.5, 20).translate(sx * cx, 0, cz), fan, 0x6b7482);
		for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2, g = new THREE.BoxGeometry(R * 0.72, H * 0.03, R * 0.2); g.rotateX(0.5); g.translate(R * 0.54, 0, 0); g.rotateY(a); g.translate(sx * cx, 0, cz); rig.add('metal', g, fan, 0x59616d); }
		// sawtooth tail blades
		for (let k = 0; k < 3; k++) wingAt(c, sx, [[W * (0.45 + k * 0.33), H * 0.5, -L * (0.28 + k * 0.02)], [W * (0.62 + k * 0.38), H * (1.7 - k * 0.3), -L * (0.46 + k * 0.012)], [W * (0.6 + k * 0.38), H * (1.6 - k * 0.3), -L * (0.49 + k * 0.012)], [W * (0.46 + k * 0.33), H * 0.3, -L * (0.37 + k * 0.02)]], H * 0.1, paint, 4, 3);
		kit.engine([sx * W * 0.42, 0, -L * 0.36], W * 0.2, 0xffb45a);
		kit.flap([sx * W * 0.62, 0, -L * 0.42], wingFlap(c, [sx * W * 0.62, 0, -L * 0.422], [sx * (cx + R * 0.5), 0, cz - R * 1.52], L * 0.04, H * 0.06), 0x14171c, [sx * (cx + R * 0.5 - W * 0.62), 0, cz - R * 1.52 + L * 0.42], (s) => -sx * s.pitch - s.roll);
		for (let i = 0; i < 7; i++) boxAt(c, 'metal', 0x14171c, W * 0.5, H * 0.05, L * 0.008, [sx * W * 0.4, H * 0.98, -L * (0.16 + i * 0.022)]);
	}
	canopy(c, [0, H * 0.55, L * 0.2], W * 0.22, H * 0.55, L * 0.26, 4, 0x6a5418);
	rcs(c, body, L * 0.24, 0.5);
	navLights(c, cx + R * 1.75, 0, cz - R * 0.5);
	kit.bayDoors([0, -H * 0.5, -L * 0.04], W * 0.9, L * 0.2, c.base);
	legs(c, [[W * 0.72, -L * 0.22], [W * 0.3, L * 0.2]], () => -H * 0.5);
	return { halfW: cx + R * 1.75, deck: H, belly: H * 0.5, W };
}

/** A shipping container with corrugated walls, corner castings and locking bars. */
function container(c: Ctx, at: V3, w: number, h: number, d: number, color: number) {
	const [x, y, z] = at;
	boxAt(c, 'paint', color, w * 0.94, h * 0.94, d * 0.96, at);
	for (let i = 0; i < 9; i++) for (const sx of [-1, 1]) boxAt(c, 'paint', shade(color, 0.82), w * 0.035, h * 0.78, d * 0.05, [x + sx * w * 0.48, y, z - d * 0.4 + i * d * 0.1]);
	for (const sx of [-1, 1]) for (const sy of [-1, 1]) { boxAt(c, 'metal', DARK, w * 0.07, h * 0.07, d, [x + sx * w * 0.47, y + sy * h * 0.47, z]); boxAt(c, 'metal', DARK, w, h * 0.06, d * 0.035, [x, y + sy * h * 0.47, z + sx * d * 0.48]); }
	for (const sx of [-0.25, 0.25]) for (const e of [-1, 1]) boxAt(c, 'chrome', 0x8d96a4, w * 0.02, h * 0.86, d * 0.012, [x + sx * w, y, z + e * d * 0.49]);
	boxAt(c, 'lamp', 0xffb45a, w * 0.12, h * 0.03, d * 0.008, [x, y + h * 0.34, z + d * 0.487]);
}

/** Working freighter: armoured cab, open spine, containers slung on it, four lift pods that swivel. */
function hauler(c: Ctx) {
	const { L, kit, THREE, rig, size } = c, W = L * 0.15, H = W * 0.7;
	const cab = hull(THREE, st(L, W, H, [[0.22, 0.66, 0.8, 0.1], [0.26, 0.86, 1, 0.1], [0.38, 0.84, 0.96, 0.08], [0.45, 0.6, 0.68, -0.02], [0.49, 0.36, 0.4, -0.1]]), PROFILES.slab, 0, false);
	const paint = livery({ base: c.base, accent: c.accent, dark: 0x3a414c, stripes: [[0.56, 0.66]], bays: [{ s: [0.05, 0.25], t: [0.3, 0.5] }] }, c.seed);
	plateHull(THREE, c.batch, cab, { ns: Math.round(c.ns * 0.55), nt: c.nt, thick: L * 0.005, paint, seed: c.seed, flat: true });
	canopy(c, [0, H * 1.0, L * 0.39], W * 0.42, H * 0.34, L * 0.12, 4);
	for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) boxAt(c, 'lamp', 0xfff2d0, W * 0.08, W * 0.06, L * 0.006, [sx * (W * 0.18 + i * W * 0.1), -H * 0.1, L * 0.492]);
	// open spine
	const r = W * 0.2, z0 = -L * 0.34, z1 = L * 0.23, bays = 9;
	const strut = (a: V3, b: V3, t: number) => { const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), g = new THREE.CylinderGeometry(t, t, d.length(), 8); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())); g.translate(A.x + d.x / 2, A.y + d.y / 2, A.z + d.z / 2); rig.add('metal', g, rig.root, 0x59616d); };
	const corners: [number, number][] = [[-r, -r], [r, -r], [r, r], [-r, r]];
	for (const [x, y] of corners) strut([x, y, z0], [x, y, z1], r * 0.11);
	for (let i = 0; i <= bays; i++) { const z = z0 + ((z1 - z0) * i) / bays; for (let k = 0; k < 4; k++) { const [a, b] = corners[k], [d, e] = corners[(k + 1) % 4]; strut([a, b, z], [d, e, z], r * 0.08); if (i < bays) strut([a, b, z], [d, e, z + (z1 - z0) / bays], r * 0.06); } }
	for (const sx of [-1, 1]) tubeAt(c, 'chrome', [[sx * r * 0.5, 0, z0], [sx * r * 0.4, r * 0.4, 0], [sx * r * 0.5, 0, z1]] as never, [[sx * r * 0.5, 0, z0], [sx * r * 0.4, r * 0.4, 0], [sx * r * 0.5, 0, z1]], r * 0.14);
	// containers
	const rows = size < 2 ? 1 : size < 3 ? 2 : 3, len = (L * 0.46) / rows, cw = W * 0.78, ch = H * (size < 2 ? 1 : 0.82), cols = [c.accent, c.base, shade(c.base, 0.75), 0x8a8466];
	if (c.mods.has('tanks') && !c.mods.has('cargo')) for (const sx of [-1, 1]) for (let k = 0; k < rows + 1; k++) {
		const tr = Math.min(cw * 0.5, (L * 0.46) / (rows + 1) / 2), z = L * 0.2 - tr * (2.1 * k + 1.1), x = sx * (r + tr * 1.05);
		rig.add('paint', new THREE.SphereGeometry(tr, 28, 18).translate(x, 0, z), rig.root, k % 2 ? c.base : shade(c.base, 1.18));
		for (const rot of [0, Math.PI / 2]) rig.add('chrome', new THREE.TorusGeometry(tr * 1.02, tr * 0.045, 8, 36).rotateY(rot).translate(x, 0, z), rig.root, 0x8d96a4);
		rig.add('metal', new THREE.TorusGeometry(tr * 1.02, tr * 0.07, 8, 36).rotateX(Math.PI / 2).translate(x, 0, z), rig.root, 0x2b313b);
	}
	else for (let k = 0; k < rows; k++) for (const sx of [-1, 1]) for (const sy of size >= 3 ? [-1, 1] : [1]) {
		const z = L * 0.19 - len * (k + 0.5), y = size >= 3 ? sy * ch * 0.56 : -ch * 0.05;
		container(c, [sx * (r + cw * 0.55), y, z], cw, ch, len * 0.94, cols[(k * 2 + (sx > 0 ? 1 : 0) + (sy > 0 ? 0 : 1)) % 4]);
		boxAt(c, 'metal', GREY, cw * 0.24, ch * 0.14, len * 0.1, [sx * (r + cw * 0.05), y, z]);
	}
	// engine block
	const aft = hull(THREE, st(L, W, H, [[-0.45, 0.8, 0.7], [-0.41, 1, 0.92], [-0.35, 0.9, 0.86], [-0.33, 0.5, 0.5]]), PROFILES.slab, 0, false);
	plateHull(THREE, c.batch, aft, { ns: 5, nt: c.nt, thick: L * 0.005, paint, seed: c.seed + 4, flat: true });
	const n = size >= 3 ? 4 : 2, er = Math.min(W * 0.3, H * 0.42);
	for (let i = 0; i < n; i++) kit.engine([n === 2 ? (i ? 1 : -1) * W * 0.4 : (i % 2 ? 1 : -1) * W * 0.46, n === 2 ? 0 : (i < 2 ? 1 : -1) * H * 0.34, -L * 0.465], er * (n === 4 ? 0.8 : 1), 0xffa04a);
	const px = r + cw * 1.15 + W * 0.3, pr = W * 0.27;
	for (const z of [L * 0.215, -L * 0.3]) for (const sx of [-1, 1]) {
		tubeAt(c, 'metal', [[sx * r, r, z], [sx * px * 0.6, H * 0.9, z], [sx * (px - pr * 1.6), H * 0.3, z]] as never, [[sx * r, r, z], [sx * px * 0.6, H * 0.95, z], [sx * (px - pr * 1.55), H * 0.15, z]], pr * 0.22);
		kit.vtolPod([sx * px, H * 0.15, z], pr, sx, c.base, c.accent);
		rig.ram(`pylon${sx}${z}`, rig.root, [sx * r, -r, z], rig.root, [sx * (px - pr * 1.6), H * 0.15, z], pr * 0.1);
	}
	rcs(c, cab, L * 0.34, 0.5);
	mast(c, [0, H * 1.1, L * 0.28], L * 0.1);
	navLights(c, px + pr, H * 0.15, L * 0.215);
	for (const sx of [-1, 1]) kit.radiator([sx * W * 1.0, H * 0.75, -L * 0.39], sx, 3, W * 0.42, L * 0.08);
	kit.bayDoors([0, -H * 0.66, L * 0.32], W * 0.9, L * 0.12, c.base);
	legs(c, [[W * 0.7, -L * 0.39], [W * 0.55, L * 0.27]], (z) => (z < 0 ? -H * 0.85 : -H * 0.75), Math.max(0.05, L * 0.008));
	return { halfW: px, deck: H * 1.1, belly: H * 0.85, W };
}

/** Needle-hulled trimaran yacht: glazed decks, two outrigger floats on swept arms, sun deck and pool aft. */
function yacht(c: Ctx) {
	const { L, kit, THREE, rig } = c, W = L * 0.085, H = W * 0.62;
	const main = hull(THREE, st(L, W, H, [[-0.36, 0.72, 0.7], [-0.2, 1, 1], [0.04, 0.96, 1], [0.22, 0.62, 0.72, 0.05], [0.38, 0.28, 0.38, 0.12], [0.52, 0.01, 0.03, 0.3]]), PROFILES.sleek);
	const paint = livery({ base: c.base, accent: c.accent, dark: 0x14233d, stripes: [[0.46, 0.53]] }, c.seed);
	plateHull(THREE, c.batch, main, { ns: c.ns + 6, nt: c.nt, thick: L * 0.0025, paint, seed: c.seed });
	for (const t of [0.44, 0.55]) trim(c, main, t, -L * 0.36, L * 0.48, L * 0.0014, GOLD);
	windows(c, main, 0.36, -L * 0.18, L * 0.22, 16, L * 0.006, L * 0.003);
	canopy(c, [0, H * 0.92, L * 0.02], W * 0.6, H * 0.6, L * 0.34, 9, 0x0a1a30);
	const roof = hull(THREE, st(L, W, H, [[-0.18, 0.4, 0.07, 1.55], [-0.06, 0.66, 0.09, 1.66], [0.06, 0.5, 0.07, 1.6], [0.14, 0.05, 0.02, 1.45]]), PROFILES.round);
	plateHull(THREE, c.batch, roof, { ns: 12, nt: 4, thick: L * 0.0018, paint: livery({ base: c.base, accent: c.accent }, c.seed + 2), seed: c.seed + 2 });
	mast(c, [0, H * 1.7, -L * 0.08], L * 0.06);
	// sun deck
	boxAt(c, 'paint', 0x9a6a3c, W * 1.3, H * 0.06, L * 0.13, [0, H * 0.86, -L * 0.27]);
	for (let i = 0; i < 12; i++) boxAt(c, 'metal', 0x4a3220, W * 0.008, H * 0.02, L * 0.13, [-W * 0.6 + i * W * 0.11, H * 0.895, -L * 0.27]);
	boxAt(c, 'glow', 0x5fe8ff, W * 0.5, H * 0.04, L * 0.055, [0, H * 0.9, -L * 0.265]);
	for (const sx of [-1, 1]) {
		tubeAt(c, 'chrome', 0xc7cfda, [[sx * W * 0.66, H * 1.16, -L * 0.34], [sx * W * 0.66, H * 1.16, -L * 0.2]], W * 0.014);
		for (let i = 0; i <= 6; i++) tubeAt(c, 'chrome', 0xc7cfda, [[sx * W * 0.66, H * 0.86, -L * (0.34 - i * 0.0233)], [sx * W * 0.66, H * 1.16, -L * (0.34 - i * 0.0233)]], W * 0.008, undefined, 2);
		const x = sx * W * 3, float = hull(THREE, st(L, W * 0.34, H * 0.5, [[-0.46, 0.8, 0.7, -1], [-0.3, 1, 1, -1], [-0.04, 0.82, 0.84, -1], [0.16, 0.02, 0.04, -0.7]]), PROFILES.sleek, x);
		plateHull(THREE, c.batch, float, { ns: c.ns, nt: 5, thick: L * 0.0022, paint: livery({ base: c.base, accent: c.accent, dark: 0x14233d, stripes: [[0.08, 0.2]], lights: [{ s: [0.25, 0.75], t: [0.5, 0.54], color: 0x6fd4ff }] }, c.seed + sx), seed: c.seed + sx });
		wingAt(c, sx, [[W * 0.7, -H * 0.1, L * 0.04], [W * 2.85, -H * 0.45, -L * 0.14], [W * 2.85, -H * 0.45, -L * 0.22], [W * 0.75, -H * 0.1, -L * 0.14]], H * 0.3, paint, 8, 4);
		kit.engine([x, -H * 0.5, -L * 0.475], W * 0.25, 0x7fd8ff);
		wingAt(c, sx, [[W * 3, -H * 0.1, -L * 0.24], [W * 3.55, H * 2.1, -L * 0.47], [W * 3.52, H * 2.05, -L * 0.5], [W * 3, -H * 0.1, -L * 0.4]], H * 0.16, paint, 7, 4);
		kit.flap([x, -H * 0.1, -L * 0.4], wingFlap(c, [x, -H * 0.1, -L * 0.405], [sx * W * 3.52, H * 2.05, -L * 0.505], L * 0.028, L * 0.002), c.accent, [sx * 0.52 * W, 2.15 * H, -0.1 * L], (s) => s.yaw);
		kit.radiator([sx * W * 3.34, -H * 0.5, -L * 0.2], sx, 3, W * 0.42, L * 0.11);
	}
	kit.engine([0, -H * 0.1, -L * 0.385], W * 0.36, 0x7fd8ff);
	rcs(c, main, L * 0.3, 0.6); rcs(c, main, -L * 0.3, 0.6);
	navLights(c, W * 3.4, -H * 0.5, -L * 0.05);
	kit.bayDoors([0, -H * 0.6, -L * 0.04], W * 0.9, L * 0.14, c.base);
	rig.add('lamp', new THREE.SphereGeometry(W * 0.05, 12, 8).translate(0, H * 0.31, L * 0.52), rig.root, 0xbfefff);
	legs(c, [[W * 0.62, -L * 0.24], [W * 0.36, L * 0.18]], () => -H * 0.55);
	return { halfW: W * 3.6, deck: H * 1.7, belly: H * 0.6, W };
}

/** Black fast-attack wedge: bubble canopy, four engines clustered on the flanks, finned tail masts. */
function gunboat(c: Ctx) {
	const { L, kit, THREE, rig } = c, W = L * 0.12, H = W * 0.55;
	const body = hull(THREE, st(L, W, H, [[-0.44, 0.9, 0.85], [-0.2, 1.08, 1], [0.04, 0.96, 0.95], [0.26, 0.7, 0.66, -0.1], [0.5, 0.04, 0.12, -0.3]]), PROFILES.facet, 0, false);
	const paint = livery({ base: c.base, accent: c.accent, dark: 0x171a20, stripes: [[0.47, 0.5]], bays: [{ s: [0.06, 0.34], t: [0.26, 0.42] }], lights: [{ s: [0.56, 0.6], t: [0.5, 0.56], color: 0xff5a2a }] }, c.seed);
	plateHull(THREE, c.batch, body, { ns: c.ns + 4, nt: c.nt, thick: L * 0.005, paint, seed: c.seed, flat: true });
	canopy(c, [0, H * 0.86, L * 0.04], W * 0.4, H * 0.6, L * 0.2, 4);
	trim(c, body, 0.5, -L * 0.4, L * 0.46, L * 0.001, 0xff5a2a, 'lamp');
	for (const sx of [-1, 1]) {
		const er = W * 0.17;
		for (const [x, y, z] of [[1.28, 0.3, -0.34], [1.3, -0.35, -0.3], [1.05, 0.55, -0.4]] as const) {
			const px = sx * W * x, pz = L * z;
			rig.add('paint', new THREE.CylinderGeometry(er * 1.12, er * 1.12, L * 0.2, 8).rotateX(Math.PI / 2).translate(px, H * y, pz + L * 0.06), rig.root, shade(c.base, 1.15));
			for (const k of [0.02, 0.09, 0.15]) rig.add('chrome', new THREE.TorusGeometry(er * 1.18, er * 0.1, 8, 24).translate(px, H * y, pz + L * k), rig.root, 0x6b7482);
			rig.add('metal', new THREE.ConeGeometry(er, er * 1.6, 20).rotateX(Math.PI / 2).translate(px, H * y, pz + L * 0.16 + er * 0.8), rig.root, 0x2b313b);
			boxAt(c, 'metal', DARK, W * (x - 0.8), H * 0.12, L * 0.06, [sx * W * (0.8 + (x - 0.8) / 2), H * y, pz + L * 0.05]);
			kit.engine([px, H * y, pz - L * 0.055], er, 0xff6a2a);
		}
		// finned tail masts
		wingAt(c, sx, [[W * 0.62, H * 0.6, -L * 0.34], [W * 0.82, H * 3, -L * 0.42], [W * 0.82, H * 3, -L * 0.46], [W * 0.62, H * 0.6, -L * 0.44]], H * 0.18, paint, 6, 3);
		for (let k = 0; k < 6; k++) boxAt(c, 'paint', k % 2 ? 0x171a20 : c.base, W * 0.34, H * 0.08, L * (0.075 - k * 0.006), [sx * W * (0.66 + k * 0.027), H * (1.1 + k * 0.34), -L * (0.4 + k * 0.008)]);
		boxAt(c, 'lamp', 0xff3b30, W * 0.05, W * 0.05, W * 0.05, [sx * W * 0.82, H * 3.05, -L * 0.43]);
		kit.radiator([sx * W * 0.95, -H * 0.05, -L * 0.1], sx, 3, W * 0.28, L * 0.11);
		kit.flap([sx * W * 0.5, 0, -L * 0.44], wingFlap(c, [sx * W * 0.25, -H * 0.1, -L * 0.445], [sx * W * 0.85, -H * 0.1, -L * 0.445], L * 0.045, H * 0.06), 0x2b313b, [1, 0, 0], (s) => -s.pitch - sx * s.roll);
		boxAt(c, 'metal', DARK, W * 0.14, H * 0.2, L * 0.16, [sx * W * 0.62, -H * 0.38, L * 0.2]);
		for (const d of [-0.04, 0.04]) rig.add('chrome', new THREE.CylinderGeometry(W * 0.022, W * 0.022, L * 0.14, 10).rotateX(Math.PI / 2).translate(sx * W * (0.62 + d), -H * 0.38, L * 0.34), rig.root, 0x8d96a4);
	}
	kit.engine([0, 0, -L * 0.47], W * 0.34, 0xff6a2a);
	kit.turret([0, H * 0.98, -L * 0.18], W * 0.26, 1, c.base);
	kit.turret([0, -H * 0.5, L * 0.1], W * 0.22, -1, c.base);
	rcs(c, body, L * 0.3, 0.45); rcs(c, body, -L * 0.36, 0.45);
	kit.airbrake([0, H * 0.95, -L * 0.3], W * 0.6, L * 0.07, c.base);
	navLights(c, W * 1.5, 0, -L * 0.2);
	kit.bayDoors([0, -H * 0.5, -L * 0.08], W * 0.9, L * 0.16, c.base);
	legs(c, [[W * 0.68, -L * 0.22], [W * 0.36, L * 0.22]], () => -H * 0.46);
	return { halfW: W * 1.5, deck: H * 1.05, belly: H * 0.5, W };
}

/** Capital ship: stacked armoured decks on a long spine, four swept wing pods with engines, a great main drive. */
function capital(c: Ctx) {
	const { L, kit, THREE, rig } = c, W = L * 0.085, H = W * 0.85;
	const body = hull(THREE, st(L, W, H, [[-0.4, 0.7, 0.7], [-0.34, 1.1, 1], [-0.12, 1.1, 1], [-0.08, 0.8, 0.8], [0.18, 0.9, 0.86], [0.3, 0.72, 0.66], [0.42, 0.56, 0.5], [0.5, 0.2, 0.2, -0.1]]), PROFILES.slab, 0, false);
	const paint = livery({ base: c.base, accent: c.accent, dark: 0x2b313b, stripes: [[0.3, 0.34]], bays: [{ s: [0.34, 0.44], t: [0.38, 0.74] }, { s: [0.08, 0.12], t: [0.2, 0.8] }] }, c.seed);
	plateHull(THREE, c.batch, body, { ns: c.ns + 14, nt: c.nt + 3, thick: L * 0.004, paint, seed: c.seed, flat: true });
	windows(c, body, 0.45, -L * 0.3, L * 0.28, 60, L * 0.0025, L * 0.005);
	windows(c, body, 0.24, -L * 0.04, L * 0.34, 34, L * 0.0022, L * 0.005);
	const rnd = rand(c.seed + 40);
	for (const [z, w, h, len] of [[-0.2, 0.7, 0.5, 0.18], [-0.18, 0.44, 0.4, 0.1], [0.1, 0.5, 0.3, 0.14], [0.3, 0.3, 0.24, 0.08]] as const) {
		const lvl = h > 0.38 && w < 0.5 ? 1.45 : 1;
		const deck = hull(THREE, st(L, W, H, [[z - len / 2, w * 0.9, h * 0.5, lvl], [z - len * 0.3, w, h, lvl + 0.1], [z + len * 0.3, w * 0.9, h, lvl + 0.1], [z + len / 2, w * 0.5, h * 0.4, lvl]]), PROFILES.slab, 0, false);
		plateHull(THREE, c.batch, deck, { ns: 10, nt: 5, thick: L * 0.0028, paint, seed: c.seed + Math.round(len * 100), flat: true });
		windows(c, deck, 0.4, L * (z - len * 0.3), L * (z + len * 0.3), 12, L * 0.0018, L * 0.0035);
	}
	for (let i = 0; i < 70; i++) { const z = (rnd() * 0.7 - 0.36) * L, h = L * (0.006 + rnd() * 0.022); boxAt(c, 'metal', GREY, L * 0.0012, h, L * 0.0012, [(rnd() - 0.5) * W * 1.1, body.at(z).h + h / 2, z]); }
	for (const sx of [-1, 1]) for (const [z, s] of [[0.06, 1], [-0.24, 1.15]] as const) {
		const span = W * 2.4 * s;
		wingAt(c, sx, [[W * 0.85, 0, L * (z + 0.07)], [span, -H * 0.1, L * (z - 0.05)], [span, -H * 0.1, L * (z - 0.11)], [W * 0.85, 0, L * (z - 0.09)]], H * 0.36, paint, 10, 6);
		const x = sx * span * 0.82, r = W * 0.34;
		const pod = hull(THREE, st(L, r, r, [[z - 0.14, 0.82, 0.82, -0.5], [z - 0.1, 1.05, 1.05, -0.5], [z - 0.01, 1, 1, -0.5], [z + 0.03, 0.55, 0.55, -0.5]]), PROFILES.round, x);
		plateHull(THREE, c.batch, pod, { ns: 9, nt: 6, thick: L * 0.0026, paint, seed: c.seed + sx });
		rig.add('glow', new THREE.CircleGeometry(r * 0.45, 24).translate(x, -r * 0.5, L * (z + 0.031)), rig.root, 0x6fd4ff);
		rig.add('chrome', new THREE.TorusGeometry(r * 0.56, r * 0.1, 8, 32).translate(x, -r * 0.5, L * (z + 0.03)), rig.root, 0x8d96a4);
		kit.engine([x, -r * 0.5, L * (z - 0.15)], r * 0.8, 0x6fd4ff);
		navLights(c, span, -H * 0.1, L * (z - 0.08));
	}
	kit.engine([0, 0, -L * 0.43], W * 0.72, 0xffa04a);
	for (const sx of [-1, 1]) for (const sy of [-1, 1]) kit.engine([sx * W * 0.72, sy * H * 0.55, -L * 0.42], W * 0.22, 0x6fd4ff);
	for (const sx of [-1, 1]) kit.radiator([sx * W * 1.1, H * 0.4, -L * 0.34], sx, 4, W * 0.55, L * 0.09);
	for (const z of [0.14, 0.26, 0.38]) for (const sx of [-1, 1]) kit.turret([sx * W * 0.34, body.at(L * z).h, L * z], W * 0.13, 1, c.base);
	for (const z of [-0.2, 0.2]) kit.turret([0, -body.at(L * z).h, L * z], W * 0.16, -1, c.base);
	dish(c, [0, H * 1.95, -L * 0.2], W * 0.34); mast(c, [0, H * 1.5, -L * 0.14], L * 0.08);
	rcs(c, body, L * 0.4, 0.45); rcs(c, body, -L * 0.36, 0.3);
	kit.bayDoors([0, -H * 0.96, L * 0.04], W * 1.3, L * 0.16, c.base);
	legs(c, [[W * 0.8, -L * 0.28], [W * 0.66, L * 0.02], [W * 0.5, L * 0.3]], (z) => -body.at(z).h * 0.93);
	return { halfW: W * 2.76, deck: H * 2, belly: H, W };
}

/** Twin-hull carrier: two long flight decks joined by a central drive core; the gap between them is the launch lane. */
function twinhull(c: Ctx) {
	const { L, kit, THREE, rig } = c, W = L * 0.075, H = W * 0.9, gap = W * 2.1;
	const paint = livery({ base: c.base, accent: c.accent, dark: 0x1a1e25, stripes: [[0.34, 0.37]], bays: [{ s: [0.18, 0.62], t: [0.5, 0.72] }] }, c.seed);
	for (const sx of [-1, 1]) {
		const body = hull(THREE, st(L, W, H, [[-0.46, 0.8, 0.8], [-0.42, 1.1, 1], [0.34, 1.1, 1], [0.42, 1, 0.8], [0.5, 0.9, 0.3, -0.2]]), PROFILES.slab, sx * gap, false);
		plateHull(THREE, c.batch, body, { ns: c.ns + 14, nt: c.nt + 3, thick: L * 0.004, paint, seed: c.seed + sx, flat: true });
		windows(c, body, 0.44, -L * 0.36, L * 0.34, 56, L * 0.0025, L * 0.005);
		for (let i = 0; i < 26; i++) boxAt(c, 'lamp', 0xfff2d0, W * 0.06, H * 0.03, L * 0.006, [sx * gap, H * 1.05, -L * 0.36 + i * L * 0.028]);
		for (let i = 0; i < 6; i++) rig.add('metal', new THREE.TorusGeometry(H * 0.3, H * 0.07, 8, 24).rotateY(Math.PI / 2).translate(sx * (gap - W * 1.12), 0, -L * 0.2 + i * L * 0.07), rig.root, 0x2b313b);
		for (const [x, y] of [[-0.5, 0.45], [0.5, 0.45], [-0.5, -0.45], [0.5, -0.45]]) kit.engine([sx * gap + W * x, H * y, -L * 0.49], W * 0.34, 0x6fd4ff);
		for (const z of [-0.26, 0.06, 0.28]) kit.turret([sx * (gap + W * 0.55), H * 1.04, L * z], W * 0.2, 1, c.base);
		kit.radiator([sx * (gap + W * 1.15), 0, -L * 0.3], sx, 4, W * 0.55, L * 0.12);
		kit.bayDoors([sx * gap, -H * 0.98, L * 0.02], W * 1.3, L * 0.2, c.base);
		navLights(c, gap + W * 1.2, 0, L * 0.4);
		rcs(c, hull(THREE, st(L, W * 1.1, H, [[-0.5, 1, 1], [0.5, 1, 1]]), PROFILES.slab, sx * gap, false), L * 0.3, 0.4);
	}
	const core = hull(THREE, st(L, gap, H * 0.6, [[-0.24, 0.5, 0.8], [-0.18, 0.62, 1], [-0.02, 0.62, 1], [0.03, 0.4, 0.6]]), PROFILES.slab, 0, false);
	plateHull(THREE, c.batch, core, { ns: 14, nt: c.nt, thick: L * 0.004, paint, seed: c.seed + 9, flat: true });
	canopy(c, [0, H * 0.65, -L * 0.03], W * 0.5, H * 0.28, L * 0.06, 4);
	for (let i = 0; i < 9; i++) for (const sx of [-1, 1]) rig.add('metal', new THREE.CylinderGeometry(H * 0.14, H * 0.14, H * 0.36, 12).translate(sx * W * 0.5, H * 0.66, -L * 0.2 + i * L * 0.018), rig.root, 0x3a414c);
	dish(c, [0, H * 0.9, -L * 0.14], W * 0.5); mast(c, [W * 0.7, H * 0.6, -L * 0.1], L * 0.07);
	legs(c, [[gap, -L * 0.34], [gap, -L * 0.04], [gap, L * 0.3]], () => -H * 0.93);
	return { halfW: gap + W * 1.1, deck: H, belly: H, W };
}

/** Smooth pearl liner: whale-backed hull, recessed machinery along the flanks, rows of cabin windows. */
function liner(c: Ctx) {
	const { L, kit, THREE, rig } = c, W = L * 0.13, H = W * 0.62;
	const body = hull(THREE, st(L, W, H, [[-0.42, 0.7, 0.66], [-0.28, 1, 0.92], [0.02, 1.04, 1], [0.26, 0.86, 0.86, -0.05], [0.42, 0.52, 0.56, -0.16], [0.5, 0.06, 0.1, -0.26]]), PROFILES.round);
	const paint = livery({ base: c.base, accent: c.accent, dark: 0x2b313b, nose: 0.93, bays: [{ s: [0.14, 0.56], t: [0.48, 0.62] }] }, c.seed);
	plateHull(THREE, c.batch, body, { ns: c.ns + 10, nt: c.nt + 2, thick: L * 0.0026, paint, seed: c.seed });
	for (const t of [0.46, 0.64]) trim(c, body, t, -L * 0.3, L * 0.26, L * 0.0022, 0x14171c);
	trim(c, body, 0.645, -L * 0.34, L * 0.38, L * 0.0011, 0x6fd4ff, 'lamp');
	windows(c, body, 0.36, -L * 0.28, L * 0.3, 40, L * 0.0028, L * 0.003);
	windows(c, body, 0.24, -L * 0.2, L * 0.22, 24, L * 0.0026, L * 0.003);
	canopy(c, [0, H * 0.8, L * 0.24], W * 0.42, H * 0.34, L * 0.2, 5);
	for (const sx of [-1, 1]) {
		for (let k = 0; k < 3; k++) tubeAt(c, 'chrome', 0x8d96a4, [body.point(-L * 0.24, 0.5 + k * 0.04, sx, L * 0.008), body.point(-L * 0.08, 0.53 + k * 0.035, sx, L * 0.012), body.point(L * 0.04, 0.5 + k * 0.04, sx, L * 0.008)], L * 0.0026);
		wingAt(c, sx, [[W * 0.82, -H * 0.2, -L * 0.18], [W * 1.45, -H * 0.3, -L * 0.36], [W * 1.45, -H * 0.3, -L * 0.45], [W * 0.66, -H * 0.2, -L * 0.42]], H * 0.34, paint, 7, 5);
		kit.engine([sx * W * 1.2, -H * 0.3, -L * 0.45], W * 0.2);
		kit.radiator([sx * W * 0.92, H * 0.25, -L * 0.22], sx, 3, W * 0.26, L * 0.12);
		for (let i = 0; i < 4; i++) rig.add('glow', new THREE.CircleGeometry(L * 0.004, 12).rotateY((sx * Math.PI) / 2).translate(sx * (body.at(L * (0.1 - i * 0.06)).w + L * 0.004), 0, L * (0.1 - i * 0.06)), rig.root, 0x9fd8ff);
	}
	for (const x of [-0.38, 0.38]) kit.engine([x * W, 0, -L * 0.45], W * 0.3);
	rcs(c, body, L * 0.34, 0.45); rcs(c, body, -L * 0.34, 0.45);
	navLights(c, W * 1.45, -H * 0.3, -L * 0.4);
	mast(c, [0, H, -L * 0.14], L * 0.05);
	kit.airbrake([0, H * 1.0, -L * 0.24], W * 0.6, L * 0.08, c.base);
	kit.bayDoors([0, -H * 0.86, -L * 0.06], W * 0.9, L * 0.2, c.base);
	legs(c, [[W * 0.66, -L * 0.24], [W * 0.46, L * 0.22]], () => -H * 0.7);
	return { halfW: W * 1.45, deck: H, belly: H * 0.86, W };
}

/** Rounded city runabout: teardrop shell, bubble canopy, two turbine pods, little tail fins. */
function pod(c: Ctx) {
	const { L, kit, THREE, rig } = c, W = L * 0.19, H = W * 0.6;
	const body = hull(THREE, st(L, W, H, [[-0.38, 0.6, 0.6], [-0.22, 0.9, 0.9], [0.0, 0.92, 1], [0.24, 1, 0.82, -0.1], [0.42, 0.74, 0.56, -0.2], [0.5, 0.2, 0.18, -0.25]]), PROFILES.round);
	const paint = livery({ base: c.base, accent: c.accent, stripes: [[0.62, 0.66]] }, c.seed);
	plateHull(THREE, c.batch, body, { ns: c.ns, nt: c.nt + 1, thick: L * 0.004, paint, seed: c.seed });
	canopy(c, [0, H * 0.74, L * 0.06], W * 0.56, H * 0.66, L * 0.4, 3, 0x0a1620);
	trim(c, body, 0.45, -L * 0.3, L * 0.44, L * 0.0018, 0xff8a3a, 'lamp');
	rig.add('lamp', new THREE.SphereGeometry(W * 0.09, 16, 10).translate(0, -H * 0.06, L * 0.49), rig.root, 0xffa04a);
	rig.add('chrome', new THREE.TorusGeometry(W * 0.12, W * 0.025, 8, 24).translate(0, -H * 0.06, L * 0.492), rig.root, 0x8d96a4);
	for (const sx of [-1, 1]) {
		const x = sx * W * 1.12, r = W * 0.34;
		const p = hull(THREE, st(L, r, r, [[-0.3, 0.7, 0.7], [-0.2, 1, 1], [0.02, 1, 1], [0.08, 0.86, 0.86]]), PROFILES.round, x);
		plateHull(THREE, c.batch, p, { ns: 9, nt: 5, thick: L * 0.003, paint, seed: c.seed + sx });
		rig.add('chrome', new THREE.TorusGeometry(r * 0.78, r * 0.12, 10, 28).translate(x, 0, L * 0.082), rig.root, 0x8d96a4);
		rig.add('metal', new THREE.CircleGeometry(r * 0.74, 24).translate(x, 0, L * 0.078), rig.root, 0x14171c);
		const fan = kit.spinner([x, 0, L * 0.085], [0, 0, 1], sx * 30, (s) => 0.15 + s.throttle);
		for (let i = 0; i < 9; i++) { const g = new THREE.BoxGeometry(r * 0.56, r * 0.14, r * 0.03); g.rotateX(0.5); g.translate(r * 0.42, 0, 0); g.rotateZ((i / 9) * Math.PI * 2); g.translate(x, 0, L * 0.086); rig.add('chrome', g, fan, 0x6b7482); }
		rig.add('chrome', new THREE.ConeGeometry(r * 0.2, r * 0.36, 16).rotateX(Math.PI / 2).translate(x, 0, L * 0.11), fan, 0xc7cfda);
		kit.engine([x, 0, -L * 0.33], r * 0.62, 0xffa04a);
		wingAt(c, sx, [[W * 0.45, H * 0.5, -L * 0.22], [W * 0.62, H * 1.8, -L * 0.42], [W * 0.62, H * 1.8, -L * 0.48], [W * 0.45, H * 0.5, -L * 0.38]], H * 0.14, livery({ base: c.accent, accent: c.base }, c.seed), 5, 3);
		kit.flap([sx * W * 0.45, H * 0.5, -L * 0.38], wingFlap(c, [sx * W * 0.45, H * 0.5, -L * 0.385], [sx * W * 0.62, H * 1.8, -L * 0.485], L * 0.04, L * 0.004), c.accent, [sx * 0.17 * W, 1.3 * H, -0.1 * L], (s) => s.yaw);
	}
	kit.engine([0, 0, -L * 0.4], W * 0.3, 0xffa04a);
	rcs(c, body, L * 0.3, 0.5);
	navLights(c, W * 1.5, 0, -L * 0.1);
	kit.bayDoors([0, -H * 0.84, -L * 0.08], W * 0.8, L * 0.16, c.base);
	legs(c, [[W * 0.56, -L * 0.2], [W * 0.46, L * 0.26]], () => -H * 0.66, Math.max(0.035, L * 0.009));
	return { halfW: W * 1.5, deck: H, belly: H * 0.86, W };
}

export const FAMILIES: Record<Family, (c: Ctx) => { halfW: number; deck: number; belly: number; W: Z }> = { needle, nacelle, stealth, hauler, yacht, gunboat, capital, twinhull, liner, pod };
