// src/lib/fly/ship/kit/mech.ts
// Working mechanisms. Each one is authored deployed (or at rest) in model space and moves its own bones the way the real
// thing would: trunnions and drag braces for gear, gimbals and petals for nozzles, rams that stay pinned at both ends.
import type * as T from 'three';
import type { Rig, V3 } from './rig';

/** What a ship is being asked to do. Every channel slews at a real-world rate; nothing snaps unless `set` is used. */
export interface ShipControls {
	/** landing gear 0 up .. 1 down */ gear: number;
	/** cargo / weapon bay doors 0 shut .. 1 open */ bay: number;
	/** radiator wings 0 folded .. 1 deployed */ radiator: number;
	/** airbrakes 0 flush .. 1 open */ brake: number;
	/** VTOL pod tilt, radians: 0 exhaust down, + exhaust aft */ vtol: number;
	/** 0…1: the belly lift jets that hold the ship up */ lift: number;
	/** stick, -1..1 */ pitch: number; yaw: number; roll: number;
	/** 0..1 */ throttle: number;
	/** turret aim, radians */ az: number; el: number;
	/** working tools (arms, drill) 0 stowed .. 1 deployed */ tool: number;
}
export const REST: ShipControls = { gear: 1, bay: 0, radiator: 0, brake: 0, vtol: 0, lift: 0, pitch: 0, yaw: 0, roll: 0, throttle: 0, az: 0, el: 0, tool: 0 };
const RATE: ShipControls = { gear: 0.22, bay: 0.35, radiator: 0.14, brake: 1.4, vtol: 1.6, lift: 4, pitch: 3, yaw: 3, roll: 3, throttle: 1.6, az: 0.7, el: 0.5, tool: 0.25 };

type Move = (s: ShipControls, t: number) => void;
const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
/** 0..1 progress of `x` through [a, b] with soft ends, for sequencing one part of a mechanism after another. */
export const phase = (x: number, a: number, b: number) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };

export class Mechanics {
	readonly state: ShipControls = { ...REST };
	private moves: Move[] = [];
	private time = 0;
	constructor(readonly rig: Rig) {}
	on(move: Move) { this.moves.push(move); }
	pose() { for (const m of this.moves) m(this.state, this.time); this.rig.solveRams(); }
	/** Jump straight to these values. */
	set(c: Partial<ShipControls>) { Object.assign(this.state, c); this.pose(); }
	/** Advance `dt` seconds toward these values. */
	update(dt: number, c: Partial<ShipControls> = {}) {
		this.time += dt;
		for (const k of Object.keys(c) as (keyof ShipControls)[]) {
			const want = c[k]; if (want === undefined) continue;
			const d = want - this.state[k], step = RATE[k] * dt;
			this.state[k] += Math.abs(d) <= step ? d : Math.sign(d) * step;
		}
		this.pose();
	}
}

const XA = [1, 0, 0] as const, YA = [0, 1, 0] as const, ZA = [0, 0, 1] as const;

export function mechKit(mech: Mechanics) {
	const { rig } = mech, { THREE } = rig;
	const v = (p: readonly number[]) => new THREE.Vector3(p[0], p[1], p[2]);
	const turn = (b: T.Bone, axis: readonly number[], a: number) => b.quaternion.setFromAxisAngle(v(axis), a);
	const aim = (b: T.Bone, from: T.Vector3, to: T.Vector3) => b.quaternion.setFromUnitVectors(from, to.clone().normalize());

	const box = (w: number, h: number, d: number, at: V3, rz = 0) => { const g = new THREE.BoxGeometry(w, h, d); if (rz) g.rotateZ(rz); g.translate(...at); return g; };
	const cyl = (r0: number, r1: number, len: number, at: V3, axis: 'x' | 'y' | 'z' = 'z', seg = 16, open = false) => {
		const g = new THREE.CylinderGeometry(r1, r0, len, seg, 1, open); if (axis === 'z') g.rotateX(Math.PI / 2); if (axis === 'x') g.rotateZ(-Math.PI / 2); g.translate(...at); return g;
	};
	const ring = (R: number, r: number, at: V3, axis: 'x' | 'y' | 'z' = 'z', seg = 32) => { const g = new THREE.TorusGeometry(R, r, 6, seg); if (axis === 'y') g.rotateX(Math.PI / 2); if (axis === 'x') g.rotateY(Math.PI / 2); g.translate(...at); return g; };
	let n = 0; const id = (s: string) => `${s}${n++}`;

	/** Retractable leg. `at` is the trunnion (inside the belly), `drop` the distance to the bottom of the pad; folds forward. */
	function gearLeg(at: V3, drop: number, r: number, bellyY: number) {
		const [x, y, z] = at, trunnion = rig.bone(id('gear.trunnion'), at), strut = drop * 0.62, foot = y - drop;
		rig.add('metal', cyl(r * 1.5, r * 1.5, r * 5, at, 'x', 14), rig.root, 0x2b313b);
		rig.add('paint', cyl(r, r, strut, [x, y - strut / 2, z], 'y', 14), trunnion, 0xc9d1dc);
		for (const k of [0.25, 0.6, 0.96]) rig.add('metal', ring(r * 1.08, r * 0.2, [x, y - strut * k, z], 'y', 18), trunnion, 0x2b313b);
		const piston = rig.bone(id('gear.oleo'), [x, y - strut, z], trunnion);
		rig.add('chrome', cyl(r * 0.62, r * 0.62, drop - strut + strut * 0.35, [x, (y - strut + foot) / 2 + strut * 0.175, z], 'y', 14), piston, 0xe8eef6);
		const ankle = rig.bone(id('gear.ankle'), [x, foot + r * 1.6, z], piston);
		rig.add('metal', cyl(r * 0.9, r * 0.9, r * 2.6, [x, foot + r * 1.6, z], 'x', 12), ankle, 0x2b313b);
		rig.add('metal', cyl(r * 3.1, r * 2.4, r * 1.1, [x, foot + r * 0.55, z], 'y', 18), ankle, 0x3a414c);
		rig.add('paint', ring(r * 2.55, r * 0.22, [x, foot + r * 1.05, z], 'y', 22), ankle, 0xd4a94f);
		// torque links keep the pad from spinning about the oleo; they also limit how far it can travel
		const travel = Math.max(0, drop - strut * 0.82 - r * 1.8) * 0.17;
		rig.ram(id('gear.scissor'), trunnion, [x, y - strut * 0.82, z - r * 1.5], piston, [x, foot + r * 1.8, z - r * 1.3], r * 0.2, 0.8);
		// retraction actuator
		rig.ram(id('gear.actuator'), rig.root, [x, y, z - drop * 0.17], trunnion, [x, y - drop * 0.3, z], r * 0.55);
		// folding drag brace: two rigid links, the elbow solved every pose
		const anchor = v([x, y, z + drop * 0.42]), attach = 0.55 * drop, half = Math.hypot(attach, drop * 0.42) * 0.503;
		const p0 = v([x, y - attach, z]), mid0 = anchor.clone().add(p0).multiplyScalar(0.5);
		const elbowFor = (p: T.Vector3) => { const d = p.clone().sub(anchor), len = d.length(), h = Math.sqrt(Math.max(0, half * half - (len * len) / 4)), side = v([0, d.z, -d.y]).normalize(); if (side.y < 0) side.negate(); return anchor.clone().add(p).multiplyScalar(0.5).addScaledVector(side, h); };
		const e0 = elbowFor(p0); void mid0;
		const upper = rig.bone(id('gear.brace'), anchor.toArray() as V3), lower = rig.bone(id('gear.brace'), e0.toArray() as V3);
		const link = (a: T.Vector3, b: T.Vector3) => { const d = b.clone().sub(a), g = new THREE.CylinderGeometry(r * 0.34, r * 0.34, d.length(), 8); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(v(YA), d.clone().normalize())); g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); return g; };
		rig.add('chrome', link(anchor, e0), upper, 0xc7cfda); rig.add('chrome', link(e0, p0), lower, 0xc7cfda);
		rig.add('metal', cyl(r * 0.55, r * 0.55, r * 1.3, e0.toArray() as V3, 'x', 10), lower, 0x2b313b);
		// bay doors
		const w = r * 4.2, len = strut + r * 2, doors = ([-1, 1] as const).map((sx) => {
			const door = rig.bone(id('gear.door'), [x + (sx * w) / 2, bellyY, z]);
			rig.add('paint', box(w / 2 - r * 0.15, r * 0.35, len, [x + sx * w * 0.25, bellyY, z + len / 2 - r], 0), door, 0x2a303a);
			rig.add('metal', box(w * 0.06, r * 0.5, len * 0.92, [x + sx * w * 0.06, bellyY, z + len / 2 - r]), door, 0x59616d);
			return [door, sx] as const;
		});
		const d0 = p0.clone().sub(anchor).normalize();
		mech.on((s) => {
			const open = phase(s.gear, 0, 0.25), swing = 1 - phase(s.gear, 0.2, 0.88), ext = phase(s.gear, 0.72, 1);
			for (const [door, sx] of doors) turn(door, ZA, sx * 1.6 * open); // hinge on the outer edge, opening downward
			const a = -swing * (Math.PI / 2); turn(trunnion, XA, a); turn(ankle, XA, -a);
			piston.position.y = -strut + (1 - ext) * travel;
			const p = v([x, y - attach * Math.cos(a), z - attach * Math.sin(a)]), e = elbowFor(p);
			aim(upper, d0.clone().set(0, e0.y - anchor.y, e0.z - anchor.z).normalize(), e.clone().sub(anchor));
			lower.position.copy(e); aim(lower, p0.clone().sub(e0).normalize(), p.clone().sub(e));
		});
	}

	/** Gimballed rocket with a petal nozzle and its plume. `at` is the gimbal centre; the bell trails aft (-Z). */
	function engine(at: V3, r: number, hot = 0x6fd4ff, parent: T.Bone = rig.root, gimbal = true) {
		const [x, y, z] = at, g = rig.bone(id('engine.gimbal'), at, parent);
		rig.nozzles.push({ bone: g, at: [x, y, z - r * 0.9], r: r * 0.62, kind: 'main' }); /* where the exhaust leaves, for the flight scene's plume */
		rig.add('metal', cyl(r * 0.72, r * 0.72, r * 1.3, [x, y, z + r * 0.75]), parent, 0x2b313b);
		rig.add('metal', ring(r * 0.95, r * 0.11, [x, y, z + r * 0.15]), parent, 0x565e6b);
		rig.add('chrome', ring(r * 0.62, r * 0.09, [x, y, z]), g, 0xc7cfda);
		rig.add('metal', cyl(r * 0.88, r * 0.55, r * 0.85, [x, y, z - r * 0.42], 'z', 24, true), g, 0x454d59);
		rig.add('metal', cyl(r * 0.8, r * 0.48, r * 0.82, [x, y, z - r * 0.42], 'z', 24, true), g, 0x14171c);
		for (let i = 0; i < 4; i++) rig.add('chrome', ring(r * (0.62 + i * 0.085), r * 0.035, [x, y, z - r * (0.1 + i * 0.22)]), g, i % 2 ? 0xd4a94f : 0x9aa3b0);
		for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; rig.add('metal', box(r * 0.07, r * 0.11, r * 0.8, [x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8, z - r * 0.4], a + Math.PI / 2), g, 0x6b7482); }
		rig.add('glow', new THREE.CircleGeometry(r * 0.5, 24).rotateY(Math.PI).translate(x, y, z - r * 0.02), g, hot);
		rig.add('glow', ring(r * 0.64, r * 0.035, [x, y, z - r * 0.06]), g, hot);
		const petals: [T.Bone, number, number][] = [];
		for (let i = 0; i < 12; i++) {
			const a = (i / 12) * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a), R = r * 0.87, hinge: V3 = [x + c * R, y + sn * R, z - r * 0.84];
			const p = rig.bone(id('engine.petal'), hinge, g);
			rig.add('metal', box(r * 0.43, r * 0.07, r * 0.62, [hinge[0], hinge[1], hinge[2] - r * 0.31], a + Math.PI / 2), p, i % 2 ? 0x525b68 : 0x3b424d);
			rig.add('chrome', box(r * 0.06, r * 0.05, r * 0.56, [hinge[0] + c * r * 0.05, hinge[1] + sn * r * 0.05, hinge[2] - r * 0.3], a + Math.PI / 2), p, 0xaab3c0);
			petals.push([p, c, sn]);
		}
		const flame = rig.bone(id('engine.plume'), [x, y, z - r * 0.9], g);
		for (const [k, len, color] of [[0.62, 6.5, hot], [0.34, 4, 0xffffff]] as const) rig.add('plume', new THREE.ConeGeometry(r * k, r * len, 20, 1, true).rotateX(-Math.PI / 2).translate(x, y, z - r * 0.9 - (r * len) / 2), flame, color);
		if (gimbal) {
			rig.ram(id('engine.pitch'), parent, [x, y + r * 1.02, z + r * 0.9], g, [x, y + r * 0.84, z - r * 0.55], r * 0.07);
			rig.ram(id('engine.yaw'), parent, [x + r * 1.02, y, z + r * 0.9], g, [x + r * 0.84, y, z - r * 0.55], r * 0.07);
		}
		mech.on((s, t) => {
			if (gimbal) g.quaternion.setFromEuler(new THREE.Euler(s.pitch * 0.13, -s.yaw * 0.13, 0));
			const squeeze = 0.26 - s.throttle * 0.34; for (const [p, c, sn] of petals) aim(p, v([0, 0, -1]), v([-c * Math.sin(squeeze), -sn * Math.sin(squeeze), -Math.cos(squeeze)]));
			const k = Math.max(0.001, s.throttle), f = 1 + Math.sin(t * 47) * 0.04; flame.scale.set(s.throttle > 0.001 ? (0.6 + 0.4 * k) * f : 0.001, s.throttle > 0.001 ? (0.6 + 0.4 * k) * f : 0.001, k * f);
		});
	}

	/** Lift engine in a pod that swivels about the span axis: 0 = exhaust down, + = exhaust aft. */
	function vtolPod(at: V3, r: number, side: number, skin: number, trim: number) {
		const [x, y, z] = at, pod = rig.bone(id('vtol.pod'), at);
		rig.nozzles.push({ bone: pod, at: [x, y - r * 1.5, z], r: r * 0.6, kind: 'lift' });
		rig.add('metal', cyl(r * 0.5, r * 0.5, r * 1.6, [x - side * r * 1.05, y, z], 'x', 16), rig.root, 0x3a414c);
		rig.add('chrome', ring(r * 0.55, r * 0.12, [x - side * r * 0.95, y, z], 'x', 20), rig.root, 0xc7cfda);
		rig.add('paint', new THREE.CylinderGeometry(r, r * 0.86, r * 2.1, 8).translate(x, y + r * 0.1, z), pod, skin);
		rig.add('paint', new THREE.CylinderGeometry(r * 0.66, r, r * 0.45, 8).translate(x, y + r * 1.35, z), pod, skin);
		rig.add('paint', new THREE.CylinderGeometry(r * 1.04, r * 1.04, r * 0.2, 8).translate(x, y + r * 0.45, z), pod, trim);
		for (let i = 0; i < 5; i++) rig.add('metal', box(r * 1.1, r * 0.07, r * 0.16, [x, y + r * 1.59, z - r * 0.4 + i * r * 0.2]), pod, 0x20252d);
		for (let i = 0; i < 4; i++) rig.add('metal', box(r * 0.12, r * 0.9, r * 0.5, [x + side * r * 0.93, y - r * 0.25, z - r * 0.45 + i * r * 0.3]), pod, 0x2b313b);
		rig.add('metal', new THREE.CylinderGeometry(r * 0.66, r * 0.78, r * 0.6, 20, 1, true).translate(x, y - r * 1.2, z), pod, 0x454d59);
		rig.add('chrome', ring(r * 0.78, r * 0.07, [x, y - r * 1.5, z], 'y', 24), pod, 0x9aa3b0);
		rig.add('glow', new THREE.CircleGeometry(r * 0.58, 20).rotateX(Math.PI / 2).translate(x, y - r * 1.22, z), pod, 0xffb45a);
		const flame = rig.bone(id('vtol.plume'), [x, y - r * 1.4, z], pod);
		rig.add('plume', new THREE.ConeGeometry(r * 0.6, r * 4.5, 16, 1, true).rotateX(Math.PI).translate(x, y - r * 3.65, z), flame, 0xff9a3a);
		mech.on((s, t) => { turn(pod, XA, clamp(s.vtol - s.yaw * side * 0.45, -1.75, 1.75)); const k = s.throttle * (1 - s.roll * side * 0.3); if (k > 0.001) flame.scale.set(1, k * (1 + Math.sin(t * 53) * 0.05), 1); else flame.scale.setScalar(0.001); });
	}

	/** Accordion radiator: hinged panels that unfold sideways from the hull. */
	function radiator(at: V3, side: number, panels: number, width: number, chord: number, solar = false) {
		const [x, y, z] = at, t = Math.max(0.02, width * 0.035);
		let parent = rig.root; const chain: T.Bone[] = [];
		for (let i = 0; i < panels; i++) {
			const x0 = x + side * width * i, b = rig.bone(id('radiator.panel'), [x0, y, z], parent); chain.push(b); parent = b;
			rig.add('metal', box(width * 0.94, t, chord, [x0 + side * width * 0.5, y, z]), b, solar ? 0x1b3a7a : 0x20242d);
			for (let k = 0; k < 7; k++) rig.add(solar ? 'chrome' : 'glow', box(width * 0.86, t * 1.3, chord * 0.012, [x0 + side * width * 0.5, y, z - chord * 0.42 + chord * 0.14 * k]), b, solar ? 0x6f8fd0 : 0xd8481a);
			for (const e of [-1, 1]) rig.add('chrome', box(width * 0.94, t * 2, chord * 0.035, [x0 + side * width * 0.5, y, z + (e * chord) / 2]), b, 0xaab3c0);
			rig.add('chrome', cyl(t * 1.5, t * 1.5, chord * 1.04, [x0, y, z], 'z', 10), b, 0xc7cfda);
		}
		mech.on((s) => { const f = (1 - s.radiator) * 1.5; chain.forEach((b, i) => turn(b, ZA, side * (i === 0 ? f : i % 2 ? -2 * f : 2 * f))); });
	}

	/** Belly bay with two doors on rams; `at` is the centre of the opening. */
	function bayDoors(at: V3, width: number, len: number, skin: number) {
		const [x, y, z] = at;
		rig.add('metal', box(width * 1.04, width * 0.03, len * 1.02, [x, y + width * 0.12, z]), rig.root, 0x14171c);
		for (let i = 0; i < 6; i++) rig.add('metal', box(width, width * 0.05, len * 0.025, [x, y + width * 0.09, z - len * 0.42 + i * len * 0.17]), rig.root, 0x565e6b);
		rig.add('lamp', box(width * 0.9, width * 0.015, len * 0.012, [x, y + width * 0.07, z + len * 0.48]), rig.root, 0xbfefff);
		for (const sx of [-1, 1]) {
			const door = rig.bone(id('bay.door'), [x + (sx * width) / 2, y, z]);
			rig.add('paint', box(width * 0.49, width * 0.035, len, [x + sx * width * 0.25, y, z]), door, skin);
			for (let i = 0; i < 4; i++) rig.add('paint', box(width * 0.4, width * 0.02, len * 0.2, [x + sx * width * 0.25, y - width * 0.025, z - len * 0.36 + i * len * 0.24]), door, i % 2 ? skin : 0x3a414c);
			for (const e of [-0.32, 0.32]) rig.ram(id('bay.ram'), rig.root, [x + sx * width * 0.4, y + width * 0.5, z + e * len], door, [x + sx * width * 0.2, y, z + e * len], width * 0.022, 0.8);
			mech.on((s) => turn(door, ZA, sx * 1.75 * phase(s.bay, 0, 1)));
		}
	}

	/** Dorsal (or, with `up` = -1, ventral) turret: yaw ring, elevating cradle, recoiling barrels. */
	function turret(at: V3, r: number, up: number, skin: number) {
		const [x, y, z] = at, yaw = rig.bone(id('turret.yaw'), at);
		rig.add('metal', ring(r * 1.12, r * 0.12, [x, y + up * r * 0.08, z], 'y'), rig.root, 0x565e6b);
		rig.add('paint', new THREE.CylinderGeometry(up > 0 ? r * 0.72 : r, up > 0 ? r : r * 0.72, r * 0.7, 8).translate(x, y + up * r * 0.4, z), yaw, skin);
		rig.add('metal', box(r * 0.5, r * 0.3, r * 0.5, [x, y + up * r * 0.85, z - r * 0.35]), yaw, 0x3a414c);
		rig.add('lamp', box(r * 0.3, r * 0.08, r * 0.06, [x, y + up * r * 0.72, z + r * 0.76]), yaw, 0xff5a3a);
		const pitch = rig.bone(id('turret.pitch'), [x, y + up * r * 0.6, z + r * 0.45], yaw), py = y + up * r * 0.6;
		rig.add('metal', cyl(r * 0.24, r * 0.24, r * 1.15, [x, py, z + r * 0.45], 'x', 14), pitch, 0x2b313b);
		const barrels = rig.bone(id('turret.recoil'), [x, py, z + r * 0.45], pitch);
		for (const sx of [-1, 1]) {
			rig.add('metal', box(r * 0.22, r * 0.24, r * 0.8, [x + sx * r * 0.34, py, z + r * 0.85]), pitch, 0x3a414c);
			rig.add('chrome', cyl(r * 0.085, r * 0.07, r * 2.2, [x + sx * r * 0.34, py, z + r * 2.1], 'z', 10), barrels, 0x8d96a4);
			for (let i = 0; i < 4; i++) rig.add('metal', ring(r * 0.105, r * 0.03, [x + sx * r * 0.34, py, z + r * (1.55 + i * 0.14)], 'z', 12), barrels, 0x20252d);
		}
		mech.on((s, t) => { turn(yaw, YA, up * s.az); turn(pitch, XA, -up * clamp(s.el, -0.08, 1.2)); barrels.position.z = -(t % 0.4 < 0.05 && s.tool > 0.9 ? r * 0.18 : 0); });
	}

	/** Airbrake panel hinged at its forward edge on the upper hull. */
	function airbrake(at: V3, w: number, len: number, skin: number) {
		const [x, y, z] = at, b = rig.bone(id('brake.panel'), at);
		rig.add('paint', box(w, w * 0.05, len, [x, y, z - len / 2]), b, skin);
		rig.add('metal', box(w * 0.8, w * 0.02, len * 0.8, [x, y - w * 0.035, z - len / 2]), b, 0x2b313b);
		rig.ram(id('brake.ram'), rig.root, [x, y - len * 0.45, z - len * 0.3], b, [x, y, z - len * 0.55], w * 0.05, 0.82);
		mech.on((s) => turn(b, XA, s.brake * 0.76));
	}

	/** A control surface: geometry is welded to a hinge that follows the stick. `axis` is the hinge line. */
	function flap(at: V3, geo: T.BufferGeometry, color: number, axis: V3, mix: (s: ShipControls) => number) {
		const b = rig.bone(id('flap'), at), a = v(axis).normalize();
		rig.add('paint', geo, b, color);
		mech.on((s) => b.quaternion.setFromAxisAngle(a, clamp(mix(s), -1, 1) * 0.38));
	}

	/** Something that turns continuously (gravity ring, lift fan, radar dish); returns the bone to weld parts to. */
	function spinner(at: V3, axis: V3, rate: number, when: (s: ShipControls) => number = () => 1): T.Bone {
		const b = rig.bone(id('spin'), at), a = v(axis).normalize(); let ang = 0, last = 0;
		mech.on((s, t) => { ang += (t - last) * rate * when(s); last = t; b.quaternion.setFromAxisAngle(a, ang); });
		return b;
	}

	/** Three-joint manipulator: folded along the hull when stowed, reaching forward with an opening gripper when deployed. */
	function arm(at: V3, side: number, len: number, r: number, skin: number) {
		const [x, y, z] = at, sh = rig.bone(id('arm.shoulder'), at), l = len / 2;
		const elbowAt: V3 = [x, y, z + l], wristAt: V3 = [x, y, z + l * 1.9];
		const el = rig.bone(id('arm.elbow'), elbowAt, sh), wr = rig.bone(id('arm.wrist'), wristAt, el);
		const joint = (p: V3, b: T.Bone) => { rig.add('metal', cyl(r * 1.7, r * 1.7, r * 2.4, p, 'x', 14), b, 0x2b313b); rig.add('chrome', ring(r * 1.2, r * 0.25, [p[0] + side * r * 1.25, p[1], p[2]], 'x', 18), b, 0xc7cfda); };
		joint(at, sh); joint(elbowAt, el); joint(wristAt, wr);
		rig.add('paint', box(r * 1.7, r * 2, l * 0.86, [x, y, z + l * 0.5]), sh, skin); rig.add('paint', box(r * 1.35, r * 1.6, l * 0.8, [x, y, z + l * 1.45]), el, skin);
		rig.ram(id('arm.ram'), sh, [x, y + r * 2.1, z + l * 0.2], el, [x, y + r * 1.5, z + l * 1.35], r * 0.45);
		const tip = wristAt[2] + r * 3.2;
		rig.add('metal', box(r * 3, r * 1.8, r * 1.2, [x, y, wristAt[2] + r * 1.6]), wr, 0x3a414c);
		const claws = [-1, 1].map((c) => { const f = rig.bone(id('arm.claw'), [x + c * r * 1.2, y, wristAt[2] + r * 2.2], wr); rig.add('chrome', box(r * 0.5, r * 1.1, r * 2.6, [x + c * r * 1.2, y, tip]), f, 0xb6bfcc); rig.add('metal', box(r * 1, r * 0.8, r * 0.5, [x + c * r * 0.8, y, tip + r * 1.3]), f, 0x2b313b); return [f, c] as const; });
		mech.on((s) => {
			const u = phase(s.tool, 0, 0.8), grip = phase(s.tool, 0.7, 1);
			sh.quaternion.setFromEuler(new THREE.Euler(0.25 * u, side * 0.45 * u, 0));
			el.quaternion.setFromEuler(new THREE.Euler(0, -side * 0.75 * u, 0));
			wr.quaternion.setFromEuler(new THREE.Euler(-0.3 * u, 0, side * u * 1.2));
			for (const [f, c] of claws) turn(f, YA, c * 0.45 * grip);
		});
	}

	return { gearLeg, engine, vtolPod, radiator, bayDoors, turret, airbrake, flap, spinner, arm, box, cyl, ring };
}
export type MechKit = ReturnType<typeof mechKit>;
