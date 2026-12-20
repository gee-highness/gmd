// src/lib/fly/ship/kit/station.ts
// Stations built with the ship kit: plated rings and spires that really turn, glazed garden domes, docking hardware.
// Docking collar faces +Z. Metres.
import { Rig, type Three, type V3 } from './rig';
import { Mechanics, mechKit } from './mech';
import { Batch, hull, plateHull, skin, rand, PROFILES } from './hull';
import { boxAt, dish, dome, livery, mast, shade, DARK, GREY, type Ctx } from './parts';

export type StationStyle = 'spire' | 'garden' | 'yard' | 'depot' | 'truss';
const HULL = 0xd3d8df, PEARL = 0xe6e2d8, STEEL = 0x8d96a4;

function context(THREE: Three, seed: number): Ctx {
	const rig = new Rig(THREE), mech = new Mechanics(rig);
	return { THREE, rig, mech, kit: mechKit(mech), batch: new Batch(THREE), L: 200, size: 4, seed, base: HULL, accent: 0xc46b3c, ns: 20, nt: 8, mods: new Set(), gear: [] };
}

/** A plated habitat ring about the Z axis, with spokes, window bands and lights, turning on its own bone. */
function habitatRing(c: Ctx, z: number, R: number, r: number, rate: number, spokes: number, paint: number) {
	const { THREE, rig, kit } = c, wheel = kit.spinner([0, 0, z], [0, 0, 1], rate);
	const surf = (s: number, t: number) => { const a = s * Math.PI * 2, b = t * Math.PI * 2, k = R + Math.cos(b) * r * 1.3; return new THREE.Vector3(Math.cos(a) * k, Math.sin(a) * k, z + Math.sin(b) * r); };
	const tile = livery({ base: paint, accent: c.accent, dark: 0x3a414c, stripes: [[0.47, 0.5]] }, c.seed);
	skin(THREE, c.batch, surf, { ns: Math.round(R * 0.8), nt: 10, thick: r * 0.09, bone: wheel, flip: false, seed: c.seed + R, paint: (s, t) => (Math.abs(t - 0.25) < 0.05 || Math.abs(t - 0.75) < 0.05 ? { color: (s * 97) % 1 < 0.7 ? 0xffd9a0 : 0x6fd4ff, slot: 'lamp' } : tile(s, t > 0.7 ? 0.8 : 0.4, 1)) });
	for (let i = 0; i < spokes; i++) {
		const a = (i / spokes) * Math.PI * 2, mid = R / 2;
		const g = new THREE.CylinderGeometry(r * 0.08, r * 0.08, R - r, 8).rotateZ(Math.PI / 2).translate(mid, 0, z + r * 0.55); g.translate(0, 0, -z).rotateZ(a).translate(0, 0, z); rig.add('chrome', g, wheel, STEEL);
		const spoke = new THREE.CylinderGeometry(r * 0.3, r * 0.42, R - r, 12).rotateZ(Math.PI / 2).translate(mid, 0, 0).rotateZ(a).translate(0, 0, z); rig.add('paint', spoke, wheel, shade(paint, 0.85));
		boxAt(c, 'lamp', 0x6fd4ff, r * 0.4, r * 0.4, r * 0.4, [Math.cos(a) * (R + r * 1.4), Math.sin(a) * (R + r * 1.4), z], wheel);
	}
	rig.add('metal', new THREE.TorusGeometry(R - r * 1.45, r * 0.14, 8, 96).translate(0, 0, z), wheel, 0x3a414c);
}

/** The ring spire: a tall central mast with a glowing conduit and stacked counter-rotating rings. */
function spire(c: Ctx) {
	const { THREE, rig } = c;
	const paint = livery({ base: PEARL, accent: c.accent, dark: 0x3a414c, bays: [{ s: [0.2, 0.28], t: [0.2, 0.8] }, { s: [0.6, 0.66], t: [0.3, 0.7] }] }, c.seed);
	const core = hull(THREE, [[-230, 2, 2], [-200, 7, 7], [-120, 11, 11], [-60, 14, 14], [-20, 24, 24], [6, 22, 22], [30, 14, 14], [44, 11, 11]], PROFILES.round);
	plateHull(THREE, c.batch, core, { ns: 80, nt: 10, thick: 0.9, paint, seed: c.seed });
	for (let i = 0; i < 4; i++) { // flying buttresses, and the energy conduit between them
		const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
		const fin = new THREE.BoxGeometry(2.4, 5, 150).translate(0, 0, -95); fin.translate(17, 0, 0).rotateZ(a); rig.add('paint', fin, rig.root, PEARL);
		const line = new THREE.CylinderGeometry(0.55, 0.55, 190, 8).rotateX(Math.PI / 2).translate(0, 0, -100); line.translate(0, 13.5, 0).rotateZ(a - Math.PI / 4); rig.add('glow', line, rig.root, 0x6fd4ff);
	}
	habitatRing(c, -12, 120, 7, 0.19, 8, HULL);
	habitatRing(c, -96, 84, 5, -0.22, 6, PEARL);
	habitatRing(c, -158, 50, 3.4, 0.29, 4, HULL);
	for (let i = 0; i < 12; i++) rig.add('chrome', new THREE.TorusGeometry(13 - i * 0.55, 0.45, 6, 40).translate(0, 0, -124 - i * 8), rig.root, STEEL);
	rig.add('glow', new THREE.SphereGeometry(3, 20, 14).translate(0, 0, -234), rig.root, 0x9fe8ff);
	for (const sx of [-1, 1]) { dish(c, [sx * 20, 12, 8], 7); mast(c, [sx * 9, 20, -18], 26); }
}

/** The garden station: a spined tower and four glazed domes on broad decks, each one a small forest. */
function garden(c: Ctx) {
	const { THREE, rig } = c, rnd = rand(c.seed);
	const drum = (y: number, r: number, h: number, color: number) => { rig.add('paint', new THREE.CylinderGeometry(r, r, h, 24).translate(0, y, 0), rig.root, color); rig.add('chrome', new THREE.TorusGeometry(r * 1.03, h * 0.05, 8, 48).rotateX(Math.PI / 2).translate(0, y + h / 2, 0), rig.root, STEEL); for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2; boxAt(c, 'lamp', i % 4 ? 0xffd9a0 : 0x9fd8ff, r * 0.09, h * 0.16, r * 0.04, [Math.sin(a) * r, y, Math.cos(a) * r], undefined, [0, a, 0]); boxAt(c, 'metal', i % 2 ? DARK : GREY, r * 0.16, h * 0.82, r * 0.14, [Math.sin(a + 0.17) * r, y, Math.cos(a + 0.17) * r], undefined, [0, a + 0.17, 0]); } };
	for (const [y, r, h] of [[0, 26, 16], [13, 20, 10], [26, 12, 16], [42, 15, 8], [56, 9, 20], [74, 11, 6], [86, 6, 18], [-13, 20, 10], [-28, 11, 20], [-48, 14, 8], [-62, 7, 20], [-78, 9, 6]] as const) drum(y, r, h, y % 2 ? shade(HULL, 0.82) : HULL);
	mast(c, [0, 95, 0], 46); mast(c, [0, -81, 0], -34);
	for (let i = 0; i < 4; i++) {
		const a = (i / 4) * Math.PI * 2 + Math.PI / 4, x = Math.sin(a) * 86, z = Math.cos(a) * 86, r = i % 2 ? 30 : 36;
		for (const [dy, off] of [[2, -6], [2, 6], [-7, 0]] as const) rig.add('paint', new THREE.CylinderGeometry(3.6, 3.6, 62, 14).rotateX(Math.PI / 2).translate(off, dy, 45).rotateY(a), rig.root, dy < 0 ? GREY : HULL);
		for (let k = 0; k < 7; k++) rig.add('metal', new THREE.TorusGeometry(10, 1.1, 6, 20).translate(0, -1, 24 + k * 6.5).rotateY(a), rig.root, 0x3a414c);
		const surf = (s: number, t: number) => { const q = s * Math.PI * 2, k = r * (1.34 - 0.16 * Math.abs(t * 2 - 1)); return new THREE.Vector3(x + Math.cos(q) * k, -5 + t * 9, z + Math.sin(q) * k); };
		const paint = livery({ base: HULL, accent: c.accent, bays: [{ s: [0.4, 0.5], t: [0, 1] }] }, c.seed + i);
		skin(THREE, c.batch, surf, { ns: 56, nt: 3, thick: 0.8, flip: true, seed: c.seed + i, paint: (s, t) => (t > 0.34 && t < 0.66 && (s * 31) % 1 < 0.5 ? { color: 0xffd9a0, slot: 'lamp' } : paint(s, 0.4, 1)) });
		rig.add('paint', new THREE.CylinderGeometry(r * 1.18, r * 0.7, 6, 40).translate(x, -8, z), rig.root, shade(HULL, 0.7));
		rig.add('metal', new THREE.CircleGeometry(r * 1.2, 48).rotateX(-Math.PI / 2).translate(x, 4, z), rig.root, 0x3a414c);
		dome(c, [x, 6, z], r, false);
		rig.add('paint', new THREE.CircleGeometry(r * 0.96, 48).rotateX(-Math.PI / 2).translate(x, 9.6, z), rig.root, 0x3d6b33);
		for (let k = 0; k < 46; k++) { // palms and shrubs
			const q = rnd() * 7, d = Math.sqrt(rnd()) * r * 0.78, px = x + Math.cos(q) * d, pz = z + Math.sin(q) * d, th = r * (0.1 + rnd() * 0.3) * (1 - (d / r) * 0.45), green = [0x2f7a3a, 0x4f9a48, 0x76ab4a][(rnd() * 3) | 0];
			rig.add('paint', new THREE.CylinderGeometry(r * 0.008, r * 0.016, th, 6).translate(px, 9.6 + th / 2, pz), rig.root, 0x6b4a2c);
			for (let f = 0; f < 7; f++) rig.add('paint', new THREE.ConeGeometry(r * 0.028, r * 0.17, 4).rotateZ(Math.PI / 2 + 0.35).translate(-r * 0.075, 0, 0).rotateY((f / 7) * Math.PI * 2 + q).translate(px, 9.6 + th, pz), rig.root, green);
		}
		rig.add('chrome', new THREE.CylinderGeometry(0.5, 1.2, 14, 8).translate(x, 6 + r + 6, z), rig.root, STEEL);
		boxAt(c, 'lamp', 0xff3b30, 2, 2, 2, [x, 6 + r + 14, z]);
	}
	rig.add('paint', new THREE.CylinderGeometry(8, 8, 22, 24).rotateX(Math.PI / 2).translate(0, 0, 31), rig.root, HULL);
	for (const k of [24, 32, 39]) rig.add('chrome', new THREE.TorusGeometry(8.4, 0.7, 8, 32).translate(0, 0, k), rig.root, STEEL);
	for (const sx of [-1, 1]) dish(c, [sx * 16, 18, 0], 8);
}

/** Working depots, trusses and drydocks: plated tanks and frames with floodlit, moving hardware. */
function works(c: Ctx, style: 'yard' | 'depot' | 'truss') {
	const { THREE, rig, kit } = c, paint = livery({ base: HULL, accent: 0xf2c230, dark: 0x3a414c, stripes: [[0.48, 0.53]], bays: [{ s: [0.35, 0.45], t: [0.2, 0.8] }] }, c.seed);
	const body = (x: number, y: number, z0: number, z1: number, r: number) => { const h = hull(THREE, [[z0, r * 0.6, r * 0.6, y], [z0 + 6, r, r, y], [z1 - 6, r, r, y], [z1, r * 0.6, r * 0.6, y]], PROFILES.round, x, false); plateHull(THREE, c.batch, h, { ns: 24, nt: 8, thick: 0.7, paint, seed: c.seed + x + y }); };
	const beam = (a: V3, b: V3, t: number) => { const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), g = new THREE.CylinderGeometry(t, t, d.length(), 8); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())); g.translate(A.x + d.x / 2, A.y + d.y / 2, A.z + d.z / 2); rig.add('metal', g, rig.root, 0x6b7482); };
	const frame = (cx: number, cy: number, w: number, z0: number, z1: number) => { const k = [[-w, -w], [w, -w], [w, w], [-w, w]]; for (const [x, y] of k) beam([cx + x, cy + y, z0], [cx + x, cy + y, z1], 0.8); const n = Math.round((z1 - z0) / (w * 2)); for (let i = 0; i <= n; i++) { const z = z0 + ((z1 - z0) * i) / n; for (let j = 0; j < 4; j++) { const [ax, ay] = k[j], [bx, by] = k[(j + 1) % 4]; beam([cx + ax, cy + ay, z], [cx + bx, cy + by, z], 0.45); if (i < n) beam([cx + ax, cy + ay, z], [cx + bx, cy + by, z + (z1 - z0) / n], 0.3); } } };
	if (style === 'depot') { body(0, 0, -50, 48, 10); for (let i = 0; i < 4; i++) { const x = ((i % 2) - 0.5) * 44, y = (Math.floor(i / 2) - 0.5) * 44; rig.add('paint', new THREE.SphereGeometry(18, 40, 28).translate(x, y, -10), rig.root, i % 3 ? HULL : 0xc99a3a); for (const rot of [0, Math.PI / 2]) rig.add('chrome', new THREE.TorusGeometry(18.4, 0.7, 8, 64).rotateY(rot).translate(x, y, -10), rig.root, STEEL); beam([0, 0, -10], [x, y, -10], 2.2); } for (const sx of [-1, 1]) kit.radiator([sx * 9, 0, -40], sx, 5, 13, 18); }
	if (style === 'truss') { frame(0, 0, 7, -80, 60); body(0, 0, 18, 58, 17); for (const sx of [-1, 1]) { kit.radiator([sx * 8, 0, -50], sx, 6, 13, 30, true); body(sx * 16, -12, -30, 6, 6); for (const z of [-22, -2]) beam([sx * 7, -7, z], [sx * 16, -12, z], 1); } beam([0, 7, -70], [0, 14, -70], 1); }
	if (style === 'yard') { for (const sx of [-1, 1]) { frame(sx * 45, 0, 4, -75, 75); frame(sx * 45, 30, 3, -75, 75); for (const z of [-50, 0, 50]) { beam([sx * 45, -4, z], [sx * 45, 30, z], 1.4); const sh = rig.bone(`crane${sx}${z}`, [sx * 42, 4, z]), el = rig.bone(`crane.elbow${sx}${z}`, [sx * 30, 4, z], sh); boxAt(c, 'paint', 0xf2c230, 12, 2, 2, [sx * 36, 4, z], sh); boxAt(c, 'paint', 0xf2c230, 11, 1.5, 1.5, [sx * 24.5, 4, z], el); boxAt(c, 'lamp', 0x9fd8ff, 1.2, 1.2, 1.2, [sx * 19, 4, z], el); c.mech.on((_s, t) => { sh.rotation.set(0, sx * Math.sin(t * 0.3 + z) * 0.5, sx * Math.sin(t * 0.22 + z) * 0.25); el.rotation.set(0, sx * Math.sin(t * 0.4 + z * 2) * 0.8, 0); }); } for (let z = -70; z <= 70; z += 20) boxAt(c, 'lamp', 0xfff2d0, 0.8, 2.4, 5, [sx * 40.5, 30, z]); } frame(0, 33, 3, -75, 75); for (const z of [-75, -25, 25, 75]) { beam([-45, 33, z], [45, 33, z], 1.2); } body(0, 0, 58, 72, 14); for (const sx of [-1, 1]) { beam([sx * 9, 0, 64], [sx * 45, 0, 64], 2); beam([sx * 9, 7, 64], [sx * 45, 30, 64], 1.4); } beam([0, 12, 64], [0, 33, 64], 1.6); }
}

export function buildStationModel(THREE: Three, style: StationStyle, materials: Parameters<Rig['build']>[0]) {
	const c = context(THREE, style.length * 977);
	if (style === 'spire') spire(c); else if (style === 'garden') garden(c); else works(c, style);
	c.batch.flush(c.rig);
	const g = c.rig.build(materials); c.mech.pose(); g.userData.mech = c.mech;
	return g;
}
