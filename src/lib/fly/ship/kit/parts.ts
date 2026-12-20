// src/lib/fly/ship/kit/parts.ts
// Pieces shared by every ship family: the build context, liveries, canopies, window rows, trim lines, domes, dishes, legs.
import type * as T from 'three';
import type { Rig, Three, V3 } from './rig';
import type { Mechanics, MechKit } from './mech';
import { Batch, hull, rand, PROFILES, type Hull, type Station, type Tile } from './hull';

/** A glazed space the interior is built to fill: its base centre, half width, height and length, in hull metres. */
export interface Glazing { at: V3; w: number; h: number; len: number }
export interface Ctx { /** the pilot's eye, set by the first canopy */ eye?: V3; /** every canopy and dome, first = the pilot's */ glazing?: Glazing[];
	THREE: Three; rig: Rig; mech: Mechanics; kit: MechKit; batch: Batch;
	/** overall length, size class 0..4, seed */ L: number; size: number; seed: number;
	/** colours */ base: number; accent: number;
	/** plate density */ ns: number; nt: number;
	/** modules this ship carries */ mods: Set<string>;
	/** legs asked for by the family, fitted last so they reach below everything */ gear: { spots: [number, number][]; bellyAt: (z: number) => number; r: number }[];
}
export const DARK = 0x262c35, GREY = 0x6b7482, GOLD = 0xd4a94f;

export const shade = (c: number, k: number) => (Math.min(255, ((c >> 16) & 255) * k) << 16) | (Math.min(255, ((c >> 8) & 255) * k) << 8) | Math.min(255, (c & 255) * k) | 0;

export interface Livery {
	base: number; accent: number; dark?: number;
	/** accent stripes as [from, to] round the profile (0 top .. 1 belly) */ stripes?: [number, number][];
	/** lengthwise range given to open machinery, and the profile range */ bays?: { s: [number, number]; t: [number, number] }[];
	/** lit strips */ lights?: { s: [number, number]; t: [number, number]; color: number }[];
	/** dark nose / spine */ nose?: number; spine?: number;
}
const inside = (v: number, [a, b]: [number, number]) => v >= a && v <= b;
export function livery(l: Livery, seed: number): (s: number, t: number, side: number) => Tile {
	const rnd = rand(seed + 99), jit = new Map<string, number>();
	return (s, t) => {
		for (const q of l.lights ?? []) if (inside(s, q.s) && inside(t, q.t)) return { color: q.color, slot: 'lamp' };
		for (const q of l.bays ?? []) if (inside(s, q.s) && inside(t, q.t)) return { color: DARK, mech: true };
		const key = `${s.toFixed(4)}:${t.toFixed(4)}`; let k = jit.get(key); if (k === undefined) jit.set(key, (k = [0.93, 1, 1, 1.04, 0.97][(rnd() * 5) | 0]));
		let color = l.base;
		if (t > 0.72) color = l.dark ?? DARK;
		for (const q of l.stripes ?? []) if (inside(t, q)) color = l.accent;
		if (l.nose !== undefined && s > l.nose) color = l.dark ?? DARK;
		if (l.spine !== undefined && t < l.spine) color = l.dark ?? DARK;
		return { color: shade(color, k) };
	};
}

export const boxAt = (c: Ctx, slot: 'paint' | 'metal' | 'chrome' | 'lamp' | 'glow' | 'glass', color: number, w: number, h: number, d: number, at: V3, bone?: T.Bone, rot?: V3) => {
	const g = new c.THREE.BoxGeometry(w, h, d); if (rot) { g.rotateX(rot[0]); g.rotateY(rot[1]); g.rotateZ(rot[2]); } g.translate(...at); c.rig.add(slot, g, bone ?? c.rig.root, color);
};
export const tubeAt = (c: Ctx, slot: 'paint' | 'metal' | 'chrome' | 'lamp' | 'glow', color: number, pts: V3[], r: number, bone?: T.Bone, seg = 48) => {
	const curve = new c.THREE.CatmullRomCurve3(pts.map((p) => new c.THREE.Vector3(...p)), false, 'catmullrom', 0.2);
	c.rig.add(slot, new c.THREE.TubeGeometry(curve, seg, r, 6, false), bone ?? c.rig.root, color);
};
/** A line that follows the skin at fraction `t` round the profile, on both sides. */
export function trim(c: Ctx, h: Hull, t: number, z0: number, z1: number, r: number, color: number, slot: 'chrome' | 'lamp' | 'glow' = 'chrome', lift = r) {
	for (const side of [1, -1]) tubeAt(c, slot, color, Array.from({ length: 17 }, (_, i) => h.point(z0 + ((z1 - z0) * i) / 16, t, side, lift)), r);
}
/** Rows of lit windows recessed in dark frames. */
export function windows(c: Ctx, h: Hull, t: number, z0: number, z1: number, n: number, size: number, lift: number) {
	for (const side of [1, -1]) for (let i = 0; i < n; i++) {
		const z = z0 + ((z1 - z0) * (i + 0.5)) / n, [x, y] = h.point(z, t, side, lift);
		boxAt(c, 'metal', 0x14171c, size * 0.5, size * 1.5, size * 2.4, [x - side * size * 0.12, y, z]);
		boxAt(c, 'lamp', i % 7 === 3 ? 0x9fd8ff : 0xffd9a0, size * 0.3, size, size * 1.8, [x + side * size * 0.05, y, z]);
	}
}
/** A glazed canopy with metal frames. */
/** Smallest glazed space a pilot and a console can be seen in, by size class: no canopy is a sliver you cannot look into. */
export const MIN_GLASS = [{ w: 0.5, h: 0.9, len: 1.2 }, { w: 0.75, h: 1.4, len: 2.6 }, { w: 0.95, h: 1.5, len: 3.2 }, { w: 1.8, h: 2.0, len: 6 }, { w: 3.0, h: 3.0, len: 10 }] as const;
export function canopy(c: Ctx, at: V3, w: number, h: number, len: number, frames = 5, tint = 0x0e2436) {
	const [x, y, z] = at; c.eye ??= [x, y + h * 0.6, z - len * 0.1]; // where the pilot sits under this glass
	(c.glazing ??= []).push({ at, w, h, len });
	const st: Station[] = [[z - len * 0.5, w * 0.62, h * 0.7, y], [z - len * 0.2, w, h, y], [z + len * 0.12, w * 0.9, h * 0.86, y], [z + len * 0.5, w * 0.12, h * 0.1, y]];
	const body = hull(c.THREE, st, PROFILES.round.slice(0, 5), x);
	for (const side of [1, -1]) {
		const s = body.surf(side);
		for (let i = 0; i < 20; i++) for (let j = 0; j < 8; j++) c.batch.quad('glass', tint, undefined, [s(i / 20, j / 8), s((i + 1) / 20, j / 8), s((i + 1) / 20, (j + 1) / 8), s(i / 20, (j + 1) / 8)]);
		for (let f = 0; f <= frames; f++) { const zz = z - len * 0.5 + (len * f) / frames; tubeAt(c, 'metal', DARK, Array.from({ length: 9 }, (_, i) => body.point(zz, i / 8, side, h * 0.02)), h * 0.035, undefined, 16); }
		for (const t of [0.42, 1]) tubeAt(c, 'chrome', 0x9aa3b0, Array.from({ length: 13 }, (_, i) => body.point(z - len * 0.5 + (len * i) / 12, t, side, h * 0.02)), h * 0.03, undefined, 24);
	}
}
export function dome(c: Ctx, at: V3, r: number, garden = true) {
	const [x, y, z] = at, { THREE } = c;
	(c.glazing ??= []).push({ at: [x, y + r * 0.1, z], w: r * 0.9, h: r * 0.95, len: r * 1.8 }); c.eye ??= [x, y + r * 0.6, z - r * 0.15];
	c.rig.add('metal', new THREE.CylinderGeometry(r * 1.14, r * 1.24, r * 0.22, 32).translate(x, y, z), c.rig.root, 0x565e6b);
	c.rig.add('paint', new THREE.TorusGeometry(r * 1.1, r * 0.08, 8, 48).rotateX(Math.PI / 2).translate(x, y + r * 0.12, z), c.rig.root, c.accent);
	if (garden) { const rnd = rand(c.seed + 5); for (let i = 0; i < 26; i++) { const a = rnd() * 7, d = Math.sqrt(rnd()) * r * 0.82, k = r * (0.08 + rnd() * 0.12); c.rig.add('paint', new THREE.ConeGeometry(k, k * (1.4 + rnd() * 2), 6).translate(x + Math.cos(a) * d, y + r * 0.1 + k, z + Math.sin(a) * d), c.rig.root, rnd() > 0.5 ? 0x2f7a3a : 0x4f9a48); } }
	c.rig.add('glass', new THREE.SphereGeometry(r, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2).translate(x, y + r * 0.1, z), c.rig.root, 0x9fd0ff);
	for (let i = 0; i < 8; i++) c.rig.add('chrome', new THREE.TorusGeometry(r, r * 0.018, 6, 32, Math.PI).rotateY((i / 8) * Math.PI).translate(x, y + r * 0.1, z), c.rig.root, 0xc7cfda);
}
export function dish(c: Ctx, at: V3, r: number) {
	const [x, y, z] = at, { THREE } = c;
	boxAt(c, 'metal', DARK, r * 0.45, r * 0.3, r * 0.45, [x, y, z]);
	const b = c.kit.spinner([x, y + r * 0.5, z], [0, 1, 0], 0.5);
	c.rig.add('chrome', new THREE.CylinderGeometry(r * 0.09, r * 0.09, r * 0.7, 8).translate(x, y + r * 0.45, z), b, 0x8d96a4);
	const face = new THREE.SphereGeometry(r, 32, 8, 0, Math.PI * 2, 0, Math.PI * 0.27).rotateX(-Math.PI * 0.82).translate(x, y + r * 1.1, z + r * 0.75); c.rig.add('paint', face, b, 0xd8dee6);
	c.rig.add('chrome', new THREE.CylinderGeometry(r * 0.03, r * 0.03, r * 0.8, 6).rotateX(Math.PI * 0.39).translate(x, y + r, z + r * 0.15), b, 0xc7cfda);
	c.rig.add('lamp', new THREE.SphereGeometry(r * 0.08, 10, 8).translate(x, y + r * 1.14, z + r * 0.5), b, 0xff5a3a);
}
export function mast(c: Ctx, at: V3, h: number) {
	const [x, y, z] = at, r = h * 0.02;
	c.rig.add('chrome', new c.THREE.CylinderGeometry(r * 0.5, r, h, 8).translate(x, y + h / 2, z), c.rig.root, 0x8d96a4);
	for (let i = 1; i <= 4; i++) boxAt(c, 'metal', GREY, h * (0.4 - i * 0.07), r, r, [x, y + h * (0.3 + i * 0.14), z]);
	boxAt(c, 'lamp', 0xff3b30, r * 2.4, r * 2.4, r * 2.4, [x, y + h, z]);
}
export function navLights(c: Ctx, halfW: number, y: number, z: number) {
	const u = Math.max(0.05, c.L * 0.006);
	for (const [sx, col] of [[-1, 0xff3b30], [1, 0x32ff7a]] as const) boxAt(c, 'lamp', col, u, u, u * 2, [sx * halfW, y, z]);
}
/** Attitude thruster quad-blocks near both ends. */
export function rcs(c: Ctx, h: Hull, z: number, t: number) {
	const u = Math.max(0.05, c.L * 0.007);
	for (const side of [1, -1]) {
		const [x, y] = h.point(z, t, side, u * 0.8);
		boxAt(c, 'metal', DARK, u * 1.2, u * 2.2, u * 2.6, [x, y, z]);
		for (const [dy, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) c.rig.add('chrome', new c.THREE.CylinderGeometry(u * 0.45, u * 0.2, u * 0.6, 10, 1, true).rotateX(dz * Math.PI / 2 + (dy < 0 ? Math.PI : 0)).translate(x + side * u * 0.5, y + dy * u * 1.3, z + dz * u * 1.5), c.rig.root, 0xaab3c0);
	}
}
/** Ask for landing legs; `fitLegs` builds them once every other part is in place. */
export function legs(c: Ctx, spots: [x: number, z: number][], bellyAt: (z: number) => number, r = Math.max(0.035, c.L * 0.0055)) { c.gear.push({ spots, bellyAt, r }); }
/** Landing legs whose pads sit below everything else on the ship. */
export function fitLegs(c: Ctx) {
	const floor = c.rig.lowest() - Math.max(0.2, c.L * 0.03);
	for (const g of c.gear) for (const [x, z] of g.spots) for (const sx of [-1, 1]) {
		const belly = g.bellyAt(z), y = belly + g.r * 3.2;
		c.kit.gearLeg([sx * x, y, z], y - floor, g.r, belly);
	}
}
