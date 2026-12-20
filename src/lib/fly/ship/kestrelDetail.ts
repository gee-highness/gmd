// src/lib/fly/ship/kestrelDetail.ts
// The Kestrel's fine detail: a wrap-around lit cockpit whose stick, throttle and pedals move on bones, and surface
// hardware for the hull and engine pods. Everything is welded into a few skinned meshes so draw calls stay low.
import { addReadout } from './readouts';
import type * as T from 'three';
import { Rig, type Three, type V3, type Slot } from './kit/rig';
import { Mechanics, type ShipControls } from './kit/mech';
import { rand } from './kit/hull';
import type { Section } from './loft';

export interface Detail { group: T.Group; update(dt: number, c?: Partial<ShipControls>): void; dispose(): void }

const HULL = 0xdfe4e8, DARK = 0x2a2e35, MID = 0x4a515c, STEEL = 0x9aa2ad, CYAN = 0x8fe4ff, WHITE = 0xeaf8ff, AMBER = 0xffa23a, RED = 0xff5a46;

function materials(THREE: Three): Record<Slot, T.Material> {
	const std = (metalness: number, roughness: number) => new THREE.MeshStandardMaterial({ vertexColors: true, metalness, roughness });
	const lit = () => new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
	return { paint: std(0.2, 0.45), metal: std(0.75, 0.55), chrome: std(1, 0.25), glass: std(0.8, 0.08), glow: lit(), lamp: lit(), plume: lit() };
}
function finish(THREE: Three, rig: Rig, mech: Mechanics, name: string): Detail {
	const mats = materials(THREE), group = rig.build(mats); group.name = name; mech.pose();
	return {
		group,
		update: (dt, c) => mech.update(dt, c ?? {}),
		dispose: () => { group.children.forEach((o) => { const m = o as T.SkinnedMesh; if (m.isSkinnedMesh) { m.geometry.dispose(); m.skeleton.dispose(); } }); Object.values(mats).forEach((m) => m.dispose()); },
	};
}
const box = (THREE: Three, rig: Rig, slot: Slot, color: number, size: V3, at: V3, bone?: T.Bone, rot?: V3) => {
	const g = new THREE.BoxGeometry(...size); if (rot) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot))); g.translate(...at); rig.add(slot, g, bone, color);
};
const pipe = (THREE: Three, rig: Rig, slot: Slot, color: number, pts: V3[], r: number, bone?: T.Bone) => {
	rig.add(slot, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), Math.max(4, pts.length * 3), r, 5, false), bone, color);
};

/**
 * The cockpit, in the bubble's own frame (origin at its centre, radius 1.17, +X forward). The pilot's eye is at about
 * (-0.09, 0.35, 0.36): everything that would block the view forward stays below y = 0.1.
 */
export function buildCockpit(THREE: Three): Detail {
	const rig = new Rig(THREE), mech = new Mechanics(rig), rnd = rand(7781), screens = new THREE.Group();
	const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

	/** A backlit instrument panel: `u` runs across it, `n` is the way it faces. */
	const panel = (at: V3, u: V3, n: V3, w: number, h: number) => {
		const U = V(...u).normalize(), N = V(...n).normalize(), up = N.clone().cross(U), m = new THREE.Matrix4().makeBasis(U, up, N).setPosition(...at);
		const put = (slot: Slot, color: number, sx: number, sy: number, sz: number, x: number, y: number, z: number) => { const g = new THREE.BoxGeometry(sx, sy, sz).translate(x, y, z); g.applyMatrix4(m); rig.add(slot, g, undefined, color); };
		put('metal', MID, w + 0.025, h + 0.025, 0.035, 0, 0, -0.02);
		put('paint', 0x0b1118, w, h, 0.008, 0, 0, 0);
		for (const s of [-1, 1]) { put('chrome', STEEL, w + 0.035, 0.008, 0.012, 0, s * (h / 2 + 0.012), 0); for (const t of [-1, 1]) put('chrome', STEEL, 0.012, 0.012, 0.012, s * (w / 2), t * (h / 2), 0.006); }
		const cols = Math.max(2, Math.round(w / 0.055)), rows = Math.max(2, Math.round(h / 0.045)), cw = (w * 0.92) / cols, ch = (h * 0.9) / rows;
		for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
			const x = -w * 0.46 + (i + 0.5) * cw, y = -h * 0.45 + (j + 0.5) * ch, k = rnd(), c = rnd() < 0.08 ? AMBER : rnd() < 0.3 ? WHITE : CYAN;
			if (k < 0.3) for (let b = 0; b < 3; b++) put('glow', c, cw * (0.25 + rnd() * 0.5), ch * 0.1, 0.004, x, y + (b - 1) * ch * 0.27, 0.006);
			else if (k < 0.48) { for (const s of [-1, 1]) { put('glow', c, cw * 0.56, ch * 0.09, 0.004, x, y + s * ch * 0.26, 0.006); put('glow', c, cw * 0.09, ch * 0.56, 0.004, x + s * cw * 0.26, y, 0.006); } put('glow', c, cw * 0.14, ch * 0.14, 0.004, x, y, 0.006); }
			else if (k < 0.6) { put('glow', c, cw * 0.12, ch * 0.7, 0.004, x - cw * 0.2, y, 0.006); put('glow', c, cw * 0.42, ch * 0.12, 0.004, x + cw * 0.08, y + ch * 0.2, 0.006); }
			else if (k < 0.72) put('lamp', rnd() < 0.15 ? RED : c, cw * 0.3, ch * 0.3, 0.012, x, y, 0.008);
			else if (k < 0.84) { put('chrome', STEEL, cw * 0.14, ch * 0.5, 0.022, x, y, 0.012); put('metal', DARK, cw * 0.4, ch * 0.2, 0.01, x, y - ch * 0.28, 0.006); }
		}
	};

	// deck with tread ribs
	rig.add('metal', new THREE.CylinderGeometry(0.86, 0.78, 0.04, 40).translate(0, -0.76, 0), undefined, DARK);
	for (let x = -0.6; x <= 0.65; x += 0.09) box(THREE, rig, 'metal', MID, [0.025, 0.014, 2 * Math.sqrt(Math.max(0.04, 0.6 - x * x))], [x, -0.735, 0]);
	// dashboard: five facets wrapped round the front
	for (let i = -2; i <= 2; i++) {
		const q = i * 0.34, x = 0.82 * Math.cos(q) - 0.04, z = 0.82 * Math.sin(q);
		panel([x, -0.19 - Math.abs(i) * 0.012, z], [Math.sin(q), 0, Math.cos(q)], [-Math.cos(q) * 0.76, 0.65, -Math.sin(q) * 0.76], 0.245, i === 0 ? 0.2 : 0.17);
		box(THREE, rig, 'metal', DARK, [0.1, 0.34, 0.2], [x + 0.03, -0.46, z], undefined, [0, -q, 0]);
		pipe(THREE, rig, 'metal', 0x15181d, [[x + 0.04, -0.32, z], [x - 0.02, -0.55, z * 1.02], [x - 0.12, -0.73, z * 0.85]], 0.012);
	}
	/* live screens on the three front facets */
	for (const [i, page] of [[-1, 'nav'], [0, 'flight'], [1, 'ship']] as const) {
		const q = i * 0.34, x = 0.82 * Math.cos(q) - 0.04, z = 0.82 * Math.sin(q), n = V(-Math.cos(q) * 0.76, 0.65, -Math.sin(q) * 0.76).normalize(), lift = 0.022;
		addReadout(THREE, screens, page, [x + n.x * lift, -0.19 - Math.abs(i) * 0.012 + n.y * lift, z + n.z * lift], [Math.sin(q), 0, Math.cos(q)], [n.x, n.y, n.z], 0.215, i === 0 ? 0.17 : 0.14);
	}
	// side consoles and the small uprights
	for (const s of [1, -1]) {
		for (const [i, x] of [-0.2, 0.1, 0.4].entries()) panel([x, -0.3 + i * 0.012, s * (0.76 - i * i * 0.025)], [-s, 0, 0], [0, 0.72, -s * 0.7], 0.27, 0.19);
		box(THREE, rig, 'metal', DARK, [0.86, 0.3, 0.14], [0.08, -0.55, s * 0.72]);
		for (let k = 0; k < 9; k++) box(THREE, rig, 'chrome', STEEL, [0.022, 0.2, 0.012], [-0.28 + k * 0.085, -0.55, s * 0.644]);
		panel([0.66, 0.01, s * 0.62], [s * 0.66, 0, 0.75], [-0.75, 0.18, -s * 0.66], 0.13, 0.11);
		pipe(THREE, rig, 'chrome', STEEL, [[0.7, -0.3, s * 0.6], [0.68, -0.06, s * 0.62]], 0.014);
		pipe(THREE, rig, 'metal', 0x15181d, [[-0.45, -0.42, s * 0.7], [0.05, -0.4, s * 0.84], [0.5, -0.36, s * 0.7], [0.72, -0.34, s * 0.42]], 0.018);
		// canopy structure: a ribbed pillar each side and the arch over the top
		const rib: V3[] = []; for (let a = -0.3; a <= 2.85; a += 0.35) rib.push([Math.cos(a) * 0.99, Math.sin(a) * 0.99, s * 0.56]);
		pipe(THREE, rig, 'metal', MID, rib, 0.03); pipe(THREE, rig, 'chrome', STEEL, rib.map(([x, y, z]) => [x * 0.955, y * 0.955, z * 0.98] as V3), 0.008);
		for (const [x, y, z] of rib) box(THREE, rig, 'metal', DARK, [0.07, 0.07, 0.085], [x, y, z]);
		for (const a of [0.55, 1.05]) box(THREE, rig, 'lamp', CYAN, [0.012, 0.012, 0.1], [Math.cos(a) * 0.95, Math.sin(a) * 0.95, s * 0.56]);
	}
	for (const a of [0.95, 2.3]) pipe(THREE, rig, 'metal', MID, [[Math.cos(a) * 0.99, Math.sin(a) * 0.99, -0.56], [Math.cos(a) * 1.04, Math.sin(a) * 1.04, 0], [Math.cos(a) * 0.99, Math.sin(a) * 0.99, 0.56]], 0.028);
	panel([0.3, 0.93, 0], [0, 0, 1], [-0.34, -0.94, 0], 0.42, 0.2);
	// centre pedestal
	box(THREE, rig, 'metal', DARK, [0.62, 0.22, 0.2], [0.24, -0.62, 0]);
	panel([0.34, -0.495, 0], [0, 0, 1], [-0.2, 0.98, 0], 0.17, 0.26);

	// dual controls: stick, throttle and pedals move together, as linked controls do
	for (const s of [1, -1]) {
		const z = s * 0.36;
		const stick = rig.bone(`stick${s}`, [0.27, -0.72, z]);
		rig.add('metal', new THREE.SphereGeometry(0.05, 12, 8).translate(0.27, -0.72, z), undefined, MID);
		pipe(THREE, rig, 'chrome', STEEL, [[0.27, -0.72, z], [0.24, -0.5, z], [0.25, -0.33, z]], 0.017, stick);
		rig.add('paint', new THREE.CapsuleGeometry(0.03, 0.08, 4, 10).translate(0.25, -0.29, z), stick, DARK);
		box(THREE, rig, 'lamp', RED, [0.018, 0.012, 0.018], [0.235, -0.22, z], stick);
		const lever = rig.bone(`throttle${s}`, [0.08, -0.55, s * 0.13]);
		box(THREE, rig, 'metal', MID, [0.3, 0.05, 0.06], [0.08, -0.52, s * 0.13]);
		pipe(THREE, rig, 'chrome', STEEL, [[0.08, -0.55, s * 0.13], [0.08, -0.37, s * 0.13]], 0.012, lever);
		box(THREE, rig, 'paint', DARK, [0.05, 0.05, 0.085], [0.08, -0.35, s * 0.13], lever);
		const pedals = [-1, 1].map((p) => { const b = rig.bone(`pedal${s}${p}`, [0.55, -0.7, z + p * 0.09]); box(THREE, rig, 'metal', STEEL, [0.025, 0.13, 0.09], [0.56, -0.64, z + p * 0.09], b, [0, 0, -0.35]); for (const k of [-1, 0, 1]) box(THREE, rig, 'metal', DARK, [0.012, 0.012, 0.094], [0.545 + k * 0.012, -0.64 + k * 0.035, z + p * 0.09], b); pipe(THREE, rig, 'chrome', STEEL, [[0.57, -0.64, z + p * 0.09], [0.66, -0.7, z + p * 0.09]], 0.008); return b; });
		mech.on((c) => {
			stick.rotation.set(c.roll * 0.24, 0, c.pitch * 0.22);
			lever.rotation.z = 0.5 - c.throttle;
			pedals.forEach((b, i) => { b.position.x = 0.55 + (i ? -1 : 1) * c.yaw * 0.04 - rig.pivotOf(rig.root).x; });
		});
		// seat hardware around the old seat blocks
		for (const t of [-1, 1]) { box(THREE, rig, 'paint', MID, [0.44, 0.1, 0.05], [-0.15, -0.49, z + t * 0.23]); box(THREE, rig, 'paint', MID, [0.09, 0.56, 0.05], [-0.36, -0.2, z + t * 0.23], undefined, [0, 0, 0.15]); pipe(THREE, rig, 'paint', AMBER, [[-0.34, 0.08, z + t * 0.13], [-0.24, -0.2, z + t * 0.12], [-0.12, -0.48, z + t * 0.1]], 0.012); }
		box(THREE, rig, 'paint', DARK, [0.09, 0.14, 0.24], [-0.4, 0.2, z], undefined, [0, 0, 0.15]);
		pipe(THREE, rig, 'chrome', STEEL, [[-0.2, -0.61, z], [-0.2, -0.75, z]], 0.06);
	}
	const d = finish(THREE, rig, mech, 'cockpit-detail');
	d.group.add(screens);
	d.group.children.forEach((o) => { if (o.name === 'glow') o.name = 'screen'; });
	return d;
}

/** Plates, vents, hoses and fasteners along the spine and pod necks (ship frame). */
export function buildHullDetail(THREE: Three, spine: Section[], pod: { x: number; y: number; z: number }): Detail {
	const rig = new Rig(THREE), mech = new Mechanics(rig), rnd = rand(3109);
	const at = (x: number) => {
		let i = 0; while (i < spine.length - 2 && spine[i + 1].x < x) i++;
		const a = spine[i], b = spine[i + 1], t = Math.min(1, Math.max(0, (x - a.x) / (b.x - a.x))), mix = (p: number, q: number) => p + (q - p) * t;
		return { w: mix(a.w, b.w), top: mix(a.top, b.top), bottom: mix(a.bottom, b.bottom), y: mix(a.y ?? 0, b.y ?? 0) };
	};
	for (let x = -4.7; x < 1.0; x += 0.17) {
		const s = at(x);
		for (const side of [-1, 1]) {
			box(THREE, rig, 'paint', rnd() < 0.16 ? MID : HULL, [0.13, 0.03 + s.top * 0.35, 0.02 + rnd() * 0.02], [x, s.y, side * s.w * 0.985]);
			box(THREE, rig, 'chrome', STEEL, [0.018, 0.018, 0.012], [x - 0.05, s.y + s.top * 0.16, side * (s.w + 0.015)]);
			if (rnd() < 0.3) box(THREE, rig, 'metal', DARK, [0.1, 0.035, 0.09], [x, s.y - s.bottom * 0.93, side * s.w * 0.35]);
		}
		if (rnd() < 0.45) box(THREE, rig, 'metal', rnd() < 0.5 ? DARK : MID, [0.1, 0.035, s.w * (0.4 + rnd() * 0.5)], [x, s.y + s.top * 0.99, 0]);
	}
	for (const side of [-1, 1]) {
		const along = (k: number): V3[] => [-4.4, -3, -1.7, -0.9, -0.2].map((x) => { const s = at(x); return [x, s.y - s.bottom * (0.62 + k * 0.2), side * (s.w * (0.86 - k * 0.22) + 0.02)]; });
		pipe(THREE, rig, 'metal', DARK, along(0), 0.022); pipe(THREE, rig, 'chrome', STEEL, along(1), 0.014);
		for (const [dx, dy, r] of [[0.2, -0.26, 0.04], [-0.22, -0.22, 0.03], [0.05, 0.3, 0.025]] as const) pipe(THREE, rig, 'metal', DARK, [[pod.x + dx, pod.y + dy, side * 0.5], [pod.x + dx * 1.2, pod.y + dy * 1.35, side * 0.95], [pod.x + dx * 0.6, pod.y + dy, side * (pod.z - 0.75)]], r);
		for (let k = 0; k < 5; k++) rig.add(k % 2 ? 'chrome' : 'metal', new THREE.TorusGeometry(0.315, 0.022, 6, 20).translate(pod.x, pod.y, side * (0.72 + k * 0.19)), undefined, k % 2 ? STEEL : MID);
		box(THREE, rig, 'lamp', AMBER, [0.3, 0.02, 0.02], [-1.3, at(-1.3).y + 0.05, side * (at(-1.3).w + 0.025)]);
	}
	return finish(THREE, rig, mech, 'hull-detail');
}

/** Hardware over one engine sphere, in the sphere's own frame (polar axis +Y is the thrust axis). */
export function buildPodDetail(THREE: Three, r: number, side: number): Detail {
	const rig = new Rig(THREE), mech = new Mechanics(rig), rnd = rand(900 + side);
	const ring = (lat: number, t: number, slot: Slot, color: number) => rig.add(slot, new THREE.TorusGeometry(Math.cos(lat) * r, t, 4, 40).rotateX(Math.PI / 2).translate(0, Math.sin(lat) * r, 0), undefined, color);
	ring(0.62, 0.016, 'metal', DARK); ring(0.12, 0.012, 'metal', MID); ring(-0.2, 0.012, 'metal', MID); ring(-0.6, 0.02, 'chrome', STEEL);
	const stick = (lat: number, lon: number, slot: Slot, color: number, size: V3, lift = 0.012) => {
		const n = new THREE.Vector3(Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon)), g = new THREE.BoxGeometry(...size);
		g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n)); g.translate(n.x * (r + lift), n.y * (r + lift), n.z * (r + lift)); rig.add(slot, g, undefined, color);
	};
	for (let i = 0; i < 18; i++) { const lon = (i / 18) * Math.PI * 2; stick(-0.02, lon, i % 3 ? 'paint' : 'metal', i % 3 ? HULL : MID, [0.2, 0.025, 0.16]); stick(0.37, lon + 0.17, 'chrome', STEEL, [0.03, 0.03, 0.03], 0.014); if (rnd() < 0.55) stick(-0.4, lon, 'metal', DARK, [0.14, 0.035, 0.09]); if (i % 2 === 0) for (let k = 0; k < 3; k++) stick(0.4, lon + k * 0.035, 'metal', DARK, [0.016, 0.02, 0.13], 0.006); }
	for (let i = 0; i < 6; i++) stick(-0.82, (i / 6) * Math.PI * 2, 'lamp', CYAN, [0.05, 0.02, 0.05], 0.014);
	return finish(THREE, rig, mech, 'pod-detail');
}
