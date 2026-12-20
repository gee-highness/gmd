// src/lib/fly/npc/cyber/build.ts - builds the cyborg hardware for a body and hangs it on the skeleton (docs/fly/35-cyborg-bodies.md).
// Everything is fitted from the real, already-shaped body: the radius of each limb is measured from the undersuit surface at six stations,
// so the shells follow any height and any slider setting. Parts are rigid pieces attached to the bones (CC_Base_*), so they ride the same
// walk, idle and IK as the person. Lights are driven by `tick`: they pulse, breathe or sweep, and the jets flare when the body is thrusting.
import type * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Cyber } from './catalog';

type Three = typeof import('three');
export interface Motion { t: number; dt: number; /** 0…1 walking */ walk: number; run: boolean; air: boolean; /** 0…1 how hard the jets are firing */ jet: number; /** 0…1 how hard the body is working */ effort: number }
export interface CyberRig { tick(m: Motion): void; dispose(): void }
export interface BuildCtx { THREE: Three; c: Cyber; body: T.Group; bone: (n: string) => T.Bone | undefined; suit: ArrayLike<number>; head: ArrayLike<number> }

export function buildCyber(X: BuildCtx): CyberRig {
	const { THREE, c, body, bone } = X;
	const owned: { dispose(): void }[] = [], own = <O extends { dispose(): void }>(o: O) => (owned.push(o), o);
	const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), tmp = V();
	const std = (p: T.MeshStandardMaterialParameters) => own(new THREE.MeshStandardMaterial(p));
	const M = {
		plate: std({ color: c.plate, roughness: 0.3, metalness: 0.25, side: THREE.DoubleSide }),
		dark: std({ color: 0x14161b, roughness: 0.42, metalness: 0.8, side: THREE.DoubleSide }),
		steel: std({ color: 0xaab2bb, roughness: 0.22, metalness: 1, side: THREE.DoubleSide }),
		under: std({ color: c.under, roughness: 0.55, metalness: 0.25, side: THREE.DoubleSide }),
		rubber: std({ color: 0x0c0d10, roughness: 0.92, metalness: 0 }),
		glass: std({ color: new THREE.Color(c.light).multiplyScalar(0.5), roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }),
	};
	/* lights: each has its own material so the glow style can drive it; `ph` (0…1, feet to head) places it on the sweep */
	const lights: { m: T.MeshStandardMaterial; ph: number; k: number }[] = [], flames: { mesh: T.Mesh }[] = [];
	const light = (ph: number, k = 1) => { const m = std({ color: 0x000000, emissive: c.light, emissiveIntensity: 2.2 * k, roughness: 0.4 }); lights.push({ m, ph, k }); return m; };
	const flameMat = own(new THREE.MeshBasicMaterial({ color: 0xffa84a, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
	const coreMat = own(new THREE.MeshBasicMaterial({ color: 0xbfe8ff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));

	const mesh = (g: T.BufferGeometry, m: T.Material, p: T.Object3D, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(own(g), m); o.position.set(x, y, z); p.add(o); return o; };
	const lathe = (prof: [number, number][], seg = 28) => new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(Math.max(0.0005, r), y)), seg);
	const cyl = (r1: number, r2: number, h: number, seg = 20, open = false) => new THREE.CylinderGeometry(r2, r1, h, seg, 1, open);
	const rbox = (w: number, h: number, d: number, r = 0.008) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.2, h / 2.2, d / 2.2));
	const torus = (r: number, t: number, seg = 28) => new THREE.TorusGeometry(r, t, 10, seg);
	const sphere = (r: number) => new THREE.SphereGeometry(r, 14, 10);
	const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
	/** a jet flame: an outer and an inner cone that open downward from (x, y, z) in `p`; `tick` lights them */
	const flame = (p: T.Object3D, r: number, h: number, x = 0, y = 0, z = 0) => {
		const g = new THREE.Group(); g.position.set(x, y, z); p.add(g);
		const outer = mesh(new THREE.ConeGeometry(r, h, 12, 1, true), flameMat, g, 0, -h / 2, 0), inner = mesh(new THREE.ConeGeometry(r * 0.5, h * 0.62, 10, 1, true), coreMat, g, 0, -h * 0.31, 0);
		outer.rotation.x = Math.PI; inner.rotation.x = Math.PI; outer.visible = false; inner.visible = false; flames.push({ mesh: outer }, { mesh: inner });
		outer.userData.pivot = h / 2; inner.userData.pivot = h * 0.31; return g;
	};
	const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

	/* ------------------------------------------------ fitting */
	body.updateMatrixWorld(true);
	const at = (o: T.Object3D | undefined, def: [number, number, number]) => (o ? body.worldToLocal(o.getWorldPosition(tmp.set(0, 0, 0))).clone() : V(...def));
	/** a group sitting on bone `a`, its +Y running to bone `b`; children are built along 0…len. */
	const seg = (a: T.Object3D, b: T.Object3D) => {
		const A = at(a, [0, 0, 0]), B = at(b, [0, -0.3, 0]), d = B.clone().sub(A), len = d.length() || 0.3, dir = d.clone().normalize();
		const g = new THREE.Group(); g.position.copy(A); g.quaternion.setFromUnitVectors(V(0, 1, 0), dir); body.add(g); body.updateMatrixWorld(true); a.attach(g);
		return { g, len, A, B, dir };
	};
	/** radius of the undersuit round the axis A→B at n stations (90th percentile of the nearby surface) */
	const radii = (A: T.Vector3, B: T.Vector3, n = 6, cap = 0.2, fallback = 0.05) => {
		const side = Math.abs(A.x) > 0.04 && Math.abs(B.x) > 0.02 && Math.abs(A.y - B.y) > Math.abs(A.x - B.x) ? Math.sign(A.x) : 0, d = B.clone().sub(A), len = d.length(), u = d.clone().normalize(), bands: number[][] = Array.from({ length: n }, () => []), p = V(), q = V();
		for (let i = 0; i < X.suit.length; i += 3) {
			if (side && X.suit[i]! * side < -0.005) continue; // one limb only: never the other leg
			p.set(X.suit[i]!, X.suit[i + 1]!, X.suit[i + 2]!).sub(A); const t = p.dot(u) / len; if (t < -0.02 || t > 1.02) continue;
			q.copy(p).addScaledVector(u, -p.dot(u)); const r = q.length(); if (r < cap) bands[Math.min(n - 1, Math.max(0, Math.floor(t * n)))]!.push(r);
		}
		return bands.map((l) => { if (l.length < 4) return fallback; l.sort((a, b) => a - b); return l[Math.floor(l.length * 0.72)]!; });
	};
	const at01 = (rr: number[], t: number) => { const f = Math.min(rr.length - 1, Math.max(0, t * (rr.length - 1))), i = Math.floor(f), j = Math.min(rr.length - 1, i + 1); return lerp(rr[i]!, rr[j]!, f - i); };
	/** a lathe shell over a limb: radius follows the measured body (+pad) and is shaped by `bulge(t)` (1 = as measured) */
	const shell = (parent: T.Object3D, len: number, rr: number[], pad: number, mat: T.Material, bulge: (t: number) => number = () => 1, t0 = 0, t1 = 1, n = 14) => {
		const prof: [number, number][] = []; for (let i = 0; i <= n; i++) { const t = lerp(t0, t1, i / n); prof.push([(at01(rr, t) + pad) * bulge(t), t * len]); }
		return mesh(lathe(prof), mat, parent);
	};
	const jointRing = (parent: T.Object3D, y: number, r: number, mat: T.Material = M.dark, tube = 0.007) => { const m = mesh(torus(r, tube), mat, parent, 0, y, 0); m.rotation.x = Math.PI / 2; return m; };
	const glowRing = (parent: T.Object3D, y: number, r: number, ph: number, tube = 0.0035) => jointRing(parent, y, r, light(ph), tube);
	const hose = (parent: T.Object3D, pts: [number, number, number][], r: number, mat: T.Material) => mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V(...p))), 20, r, 6, false), mat, parent);
	const bb = (n: string) => bone(n);

	/* ---- detail helpers: layered armour, rivets, cable runs, diodes ---- */
	/** a ring of small domed rivets (one draw call) */
	const rivets = (parent: T.Object3D, y: number, rad: number, n: number, size = 0.0034, mat: T.Material = M.steel, phase = 0) => {
		const im = new THREE.InstancedMesh(own(new THREE.SphereGeometry(size, 6, 5)), mat, n), o = new THREE.Object3D();
		for (let i = 0; i < n; i++) { const a = phase + (i / n) * Math.PI * 2; o.position.set(Math.sin(a) * rad, y, Math.cos(a) * rad); o.scale.set(1, 0.6, 1); o.updateMatrix(); im.setMatrixAt(i, o.matrix); }
		parent.add(im); return im;
	};
	/** overlapping armour plates down a limb: each one flares at the lip, with a dark gap between and a row of rivets on the upper edge */
	const plates = (parent: T.Object3D, len: number, rr: number[], mat: T.Material, count: number, pad: number, t0: number, t1: number, shape: (t: number) => number = () => 1, rivet = true) => {
		const h = (t1 - t0) / count;
		for (let i = 0; i < count; i++) {
			const a = t0 + i * h, b = a + h * 0.93, prof: [number, number][] = [], k = (t: number) => (at01(rr, t) + pad) * shape(t);
			prof.push([k(a) * 0.985, a * len], [k(a) * 1.035, (a + h * 0.1) * len], [k(a + h * 0.4) * 1.02, (a + h * 0.4) * len], [k((a + b) / 2) * 1.0, ((a + b) / 2) * len], [k(b) * 0.98, b * len], [k(b) * 0.94, (b + h * 0.03) * len]);
			mesh(lathe(prof, 36), mat, parent);
			mesh(cyl(k(b) * 0.95, k(b + h * 0.07) * 0.95, h * len * 0.1, 30, true), M.dark, parent, 0, (b + h * 0.035) * len, 0); // the gap between plates
			if (rivet) rivets(parent, (a + h * 0.2) * len, k(a + h * 0.2) * 1.03, 10, 0.0032, M.steel, i * 0.31);
		}
	};
	/** a cable run down a limb, hugging the surface */
	const cableRun = (parent: T.Object3D, len: number, rr: number[], ang: number, mat: T.Material, t0 = 0.05, t1 = 0.95, pad = 0.01, r = 0.003) => {
		const pts: [number, number, number][] = [];
		for (let i = 0; i <= 10; i++) { const t = lerp(t0, t1, i / 10), a = ang + Math.sin(i * 0.9) * 0.07, rad = at01(rr, t) + pad; pts.push([Math.sin(a) * rad, t * len, Math.cos(a) * rad]); }
		return hose(parent, pts, r, mat);
	};
	/* ---- working mechanics: pistons that stretch with the limb, gears that turn with the bend ---- */
	const abs: T.Object3D[] = [];
	const pistons: { a: T.Object3D; b: T.Object3D; sleeve: T.Object3D; rod: T.Object3D; len: number }[] = [], gears: { bone: T.Object3D; spin: T.Object3D; k: number; rest: T.Quaternion | null }[] = [];
	/** a mount point fixed to a bone, given in body space */
	const anchor = (b: T.Object3D, p: T.Vector3) => { const o = new THREE.Object3D(); o.position.copy(p); body.add(o); body.updateMatrixWorld(true); b.attach(o); return o; };
	/** a hydraulic piston between two mounts: a sleeve from one and a rod from the other, overlapping by what the limb's bend allows */
	const piston = (ba: T.Object3D, pa: T.Vector3, bb2: T.Object3D, pb: T.Vector3, r = 0.011) => {
		const a = anchor(ba, pa), b = anchor(bb2, pb), sg = new THREE.CylinderGeometry(r * 1.45, r * 1.45, 1, 14); sg.translate(0, 0.5, 0);
		const rg = new THREE.CylinderGeometry(r * 0.6, r * 0.6, 1, 10); rg.translate(0, 0.5, 0);
		const sleeve = new THREE.Group(), rod = new THREE.Group(); mesh(sg, M.dark, sleeve); mesh(rg, M.steel, rod);
		mesh(torus(r * 1.5, r * 0.28, 14), M.steel, sleeve, 0, 0.02, 0).rotation.x = Math.PI / 2; mesh(torus(r * 1.5, r * 0.2, 14), light(0.5, 1.2), sleeve, 0, 0.98, 0).rotation.x = Math.PI / 2;
		mesh(sphere(r * 1.3), M.steel, sleeve); mesh(sphere(r * 1.0), M.steel, rod);
		body.add(sleeve, rod); pistons.push({ a, b, sleeve, rod, len: pb.clone().sub(pa).length() });
	};
	/** a joint gear (toothed disc and hub) on a bone, turning with how far the joint has bent */
	const gear = (b: T.Object3D, p: T.Vector3, r = 0.026, k = 2.2) => {
		const spin = new THREE.Group(), o = anchor(b, p); o.add(spin);
		const d = mesh(new THREE.CylinderGeometry(r, r, 0.008, 12), M.steel, spin); d.rotation.z = Math.PI / 2;
		const h = mesh(new THREE.CylinderGeometry(r * 0.55, r * 0.55, 0.013, 16), M.dark, spin); h.rotation.z = Math.PI / 2;
		const l = mesh(new THREE.CircleGeometry(r * 0.3, 12), light(0.5, 1.5), spin, 0.0075, 0, 0); l.rotation.y = Math.PI / 2;
		for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, t = mesh(box(0.008, r * 0.34, r * 0.3), M.steel, spin, 0, Math.sin(a) * r * 1.02, Math.cos(a) * r * 1.02); t.rotation.x = -a; }
		gears.push({ bone: b, spin, k, rest: null });
	};
	/** a ball joint: steel ball, a dark collar and a lit ring */
	const ball = (parent: T.Object3D, r: number, x = 0, y = 0, z = 0) => { mesh(new THREE.SphereGeometry(r, 22, 16), M.steel, parent, x, y, z); mesh(torus(r * 1.02, r * 0.14, 20), M.dark, parent, x, y, z).rotation.x = Math.PI / 2; mesh(torus(r * 0.86, r * 0.05, 20), light(0.5, 1.4), parent, x, y, z + r * 0.34).rotation.y = 0; };
	/** a few lit diodes in a column */
	const diodes = (parent: T.Object3D, len: number, rr: number[], ang: number, n: number, t0: number, t1: number, ph: number, pad = 0.012) => {
		for (let i = 0; i < n; i++) { const t = lerp(t0, t1, n === 1 ? 0 : i / (n - 1)), rad = at01(rr, t) + pad; mesh(new THREE.SphereGeometry(0.0028, 8, 6), light(ph, 1.4), parent, Math.sin(ang) * rad, t * len, Math.cos(ang) * rad); }
	};
	/** a grille of slats on a flat face */
	const grille = (parent: T.Object3D, w: number, h: number, n: number, x: number, y: number, z: number, mat: T.Material = M.dark) => { for (let i = 0; i < n; i++) mesh(box(w, h / (n * 2), 0.004), i % 2 ? mat : M.steel, parent, x, y + (i - (n - 1) / 2) * (h / n), z); };

	const torso = (() => { // front and back of the undersuit through the chest, and where the bust stands out most
		let front = 0.09, back = -0.09, bustY = 1.33, bustX = 0.085, best = -9;
		for (let i = 0; i < X.suit.length; i += 3) {
			const x = X.suit[i]!, y = X.suit[i + 1]!, z = X.suit[i + 2]!;
			if (Math.abs(x) < 0.13 && y > 1.2 && y < 1.42) { front = Math.max(front, z); back = Math.min(back, z); }
			if (x > 0.03 && x < 0.16 && y > 1.25 && y < 1.42 && z > best) { best = z; bustY = y; bustX = x; }
		}
		return { front, back, bustY, bustX, depth: front - back, mid: (front + back) / 2 };
	})();

	/* ------------------------------------------------ finish: what the panels look like */
	const finish = (parent: T.Object3D, len: number, rr: number[], ph0: number, ph1: number, mirror: number) => {
		const f = c.finish; if (f === 'plain') return;
		if (f === 'seams') for (const t of [0.34, 0.68]) glowRing(parent, len * t, at01(rr, t) + 0.011, lerp(ph0, ph1, t), 0.0025);
		else if (f === 'chevron') for (let i = 0; i < 3; i++) { const t = 0.28 + i * 0.22; mesh(cyl(at01(rr, t) + 0.013, at01(rr, t + 0.06) + 0.016, len * 0.07, 24, true), M.plate, parent, 0, len * t, 0); }
		else if (f === 'circuit') { const pts: [number, number, number][] = []; for (let i = 0; i <= 8; i++) { const t = 0.12 + i * 0.095, r = at01(rr, t) + 0.012, a = (i % 2 ? 0.5 : 0.2) * mirror; pts.push([Math.sin(a) * r, len * t, Math.cos(a) * r]); } hose(parent, pts, 0.0018, light(lerp(ph0, ph1, 0.5), 0.8)); }
		else if (f === 'hex') for (let i = 0; i < 8; i++) { const t = 0.12 + i * 0.1, a = (i % 2 ? 0.7 : 0.25) * mirror, r = at01(rr, t) + 0.011, h = mesh(cyl(0.011, 0.011, 0.004, 6), M.steel, parent, Math.sin(a) * r, len * t, Math.cos(a) * r); h.lookAt(parent.localToWorld(V(Math.sin(a) * r * 2, len * t, Math.cos(a) * r * 2))); h.rotateX(Math.PI / 2); }
		else if (f === 'racer') { const rm = at01(rr, 0.5) + 0.012; mesh(box(0.012, len * 0.8, 0.004), light(lerp(ph0, ph1, 0.5), 0.9), parent, rm * 0.9 * mirror, len * 0.5, rm * 0.55).rotation.y = -mirror * 0.5; }
	};

	/* ------------------------------------------------ arms */
	const arm = (s: 'L' | 'R', kind: string) => {
		if (!kind) return; const up = bb(`${s}_Upperarm`), fo = bb(`${s}_Forearm`), ha = bb(`${s}_Hand`); if (!up || !fo || !ha) return;
		const m = s === 'L' ? 1 : -1, U = seg(up, fo), F = seg(fo, ha), ru = radii(U.A, U.B, 6, 0.11, 0.045), rf = radii(F.A, F.B, 6, 0.1, 0.034);
		const plated = ['plated', 'pulse', 'arc', 'rail', 'blade', 'shield', 'tool'].includes(kind), sleeve = kind === 'ceramic' || kind === 'slim' ? M.plate : M.dark;
		shell(U.g, U.len, ru, 0.006, M.dark, (t) => 0.98 + 0.05 * Math.sin(t * Math.PI), 0.12, 0.98);
		if (kind !== 'slim') plates(U.g, U.len, ru, M.plate, kind === 'hydraulic' ? 2 : 3, 0.01, 0.16, kind === 'hydraulic' ? 0.56 : 0.8, (t) => 1 + 0.05 * Math.sin(Math.PI * t));
		else plates(U.g, U.len, ru, M.plate, 2, 0.007, 0.28, 0.88, (t) => 1 + 0.03 * Math.sin(Math.PI * t), false);
		cableRun(U.g, U.len, ru, Math.PI * 0.62 * m, M.rubber, 0.12, 0.98); diodes(U.g, U.len, ru, Math.PI * 0.35 * m, 3, 0.3, 0.7, 0.8);
		jointRing(U.g, U.len * 0.98, at01(ru, 1) + 0.012, M.dark, 0.011); glowRing(U.g, U.len * 0.98, at01(ru, 1) + 0.013, 0.8, 0.003);
		shell(F.g, F.len, rf, 0.005, M.dark, (t) => 1.02 - 0.02 * t, 0.04, 0.97);
		plates(F.g, F.len, rf, sleeve, 4, 0.008, 0.08, 0.92, (t) => 1.1 - 0.26 * t * t);
		cableRun(F.g, F.len, rf, Math.PI * 0.7 * m, M.rubber, 0.05, 0.98); diodes(F.g, F.len, rf, -Math.PI * 0.5 * m, 4, 0.25, 0.8, 0.6);
		if (plated) for (const t of [0.26, 0.5, 0.74]) mesh(torus(at01(rf, t) + 0.018, 0.0045, 24), M.steel, F.g, 0, F.len * t, 0).rotation.x = Math.PI / 2;
		if (kind === 'hydraulic') {
			for (const a of [0.9, -0.9]) { const x = Math.sin(a) * (at01(rf, 0.4) + 0.03), z = Math.cos(a) * (at01(rf, 0.4) + 0.03); mesh(cyl(0.011, 0.011, F.len * 0.55, 10), M.steel, F.g, x, F.len * 0.42, z); mesh(cyl(0.017, 0.017, F.len * 0.28, 10), M.dark, F.g, x, F.len * 0.22, z); }
			hose(F.g, [[0.03 * m, 0.02, at01(rf, 0) + 0.02], [0.05, F.len * 0.3, at01(rf, 0.3) + 0.03], [0.02, F.len * 0.7, at01(rf, 0.7) + 0.025], [0, F.len * 0.95, at01(rf, 1) + 0.02]], 0.0045, light(0.6));
		}
		if (kind === 'slim' || kind === 'ceramic') glowRing(F.g, F.len * 0.12, at01(rf, 0.12) + 0.014, 0.55, 0.0026);
		// weapons and tools sit on the outer side of the forearm and reach past the hand
		const out = at01(rf, 0.5) + 0.03, ox = m * out * 0.2, oz = out * 0.88;
		if (kind === 'pulse') {
			mesh(rbox(0.05, F.len * 0.5, 0.055, 0.012), M.plate, F.g, ox, F.len * 0.55, oz); mesh(cyl(0.013, 0.013, F.len * 0.55, 16), M.dark, F.g, ox, F.len * 0.95, oz);
			for (let i = 0; i < 3; i++) jointRing(F.g, F.len * (0.78 + i * 0.1), 0.02, M.steel, 0.004).position.set(ox, F.len * (0.78 + i * 0.1), oz);
			mesh(sphere(0.014), light(0.5, 1.4), F.g, ox, F.len * 1.23, oz);
		}
		if (kind === 'arc') {
			for (const sgn of [-1, 1]) mesh(new THREE.ConeGeometry(0.009, F.len * 0.55, 8), M.steel, F.g, ox + sgn * 0.022, F.len * 1.05, oz).rotation.z = -sgn * 0.12;
			mesh(rbox(0.065, 0.06, 0.06, 0.012), M.plate, F.g, ox, F.len * 0.74, oz); mesh(sphere(0.012), light(0.5, 1.8), F.g, ox, F.len * 1.08, oz);
		}
		if (kind === 'rail') {
			for (const sgn of [-1, 1]) mesh(rbox(0.008, F.len * 0.85, 0.016, 0.002), M.steel, F.g, ox * 0.5 + sgn * 0.016, F.len * 1.12, oz);
			mesh(rbox(0.06, F.len * 0.34, 0.05, 0.01), M.plate, F.g, ox * 0.5, F.len * 0.45, oz);
			for (let i = 0; i < 3; i++) mesh(box(0.044, 0.006, 0.01), light(0.5, 1.1), F.g, ox * 0.5, F.len * (0.62 + i * 0.1), oz);
		}
		if (kind === 'blade') { mesh(rbox(0.034, F.len * 0.7, 0.03, 0.008), M.dark, F.g, ox * 0.5, F.len * 0.55, oz); mesh(box(0.014, F.len * 0.55, 0.004), M.steel, F.g, ox * 0.5, F.len * 1.22, oz); mesh(box(0.003, F.len * 0.54, 0.006), light(0.5, 1.3), F.g, ox * 0.5 + 0.007, F.len * 1.22, oz); }
		if (kind === 'shield') {
			const d = mesh(cyl(0.12, 0.12, 0.012, 6), M.plate, F.g, m * (out + 0.05), F.len * 0.45, 0.02); d.rotation.z = Math.PI / 2;
			const r2 = mesh(cyl(0.1, 0.1, 0.014, 6, true), light(0.5, 1.1), F.g, m * (out + 0.054), F.len * 0.45, 0.02); r2.rotation.z = Math.PI / 2; mesh(sphere(0.025), M.steel, F.g, m * (out + 0.06), F.len * 0.45, 0.02);
		}
		if (kind === 'tool') {
			mesh(rbox(0.05, F.len * 0.4, 0.05, 0.01), M.dark, F.g, ox * 0.75, F.len * 0.62, oz); for (const sgn of [-1, 1]) mesh(cyl(0.007, 0.007, F.len * 0.5, 8), M.steel, F.g, ox * 0.75 + sgn * 0.014, F.len * 1.0, oz);
			mesh(torus(0.026, 0.008, 18), M.rubber, F.g, ox * 0.75, F.len * 0.45, oz + 0.03).rotation.y = Math.PI / 2; mesh(sphere(0.009), light(0.5, 1.4), F.g, ox * 0.75 + 0.014, F.len * 1.27, oz);
		}
		{ // every arm has a working elbow: a link piston behind it and a turning gear
			const ur = at01(ru, 0.5) + 0.022, fr = at01(rf, 0.4) + 0.022, pa = U.A.clone().addScaledVector(U.dir, U.len * 0.42).add(V(0, 0, -ur)), pb = F.A.clone().addScaledVector(F.dir, F.len * 0.3).add(V(0, 0, -fr));
			piston(up, pa, fo, pb, kind === 'hydraulic' ? 0.014 : 0.009); gear(fo, F.A.clone().add(V(m * (at01(ru, 1) + 0.02), 0, 0)), at01(ru, 1) * 0.5, 2.4);
		}
		if (kind === 'frame') {
			ball(U.g, at01(ru, 1) * 1.02, 0, U.len, 0); ball(F.g, at01(rf, 1) * 0.95, 0, F.len, 0);
			plates(F.g, F.len, rf, M.steel, 5, 0.004, 0.1, 0.9, (t) => 1.08 - 0.22 * t * t, false); plates(U.g, U.len, ru, M.steel, 3, 0.004, 0.1, 0.9, (t) => 1.02 + 0.06 * Math.sin(Math.PI * t), false);
			for (const t of [0.3, 0.55, 0.8]) glowRing(F.g, F.len * t, at01(rf, t) + 0.009, 0.6 - t * 0.2, 0.0024);
			hose(F.g, [[0.016, F.len * 0.12, at01(rf, 0.12) + 0.012], [0.03, F.len * 0.5, at01(rf, 0.5) + 0.016], [0.012, F.len * 0.92, at01(rf, 0.92) + 0.012]], 0.003, M.rubber);
		}
		finish(U.g, U.len, ru, 0.82, 0.74, m); finish(F.g, F.len, rf, 0.62, 0.5, m);
	};

	/* ------------------------------------------------ shoulders */
	const shoulders = (kind: string) => {
		if (!kind) return;
		for (const s of ['L', 'R'] as const) {
			const up = bb(`${s}_Upperarm`); if (!up) continue; const m = s === 'L' ? 1 : -1, g = new THREE.Group(), P = at(up, [0.2 * m, 1.4, 0]);
			g.position.copy(P).add(V(0.004 * m, 0.02, 0)); body.add(g); body.updateMatrixWorld(true); up.attach(g);
			const dome = (r: number, sx = 1, sy = 0.7, sz = 1) => { const d = mesh(new THREE.SphereGeometry(r, 26, 16, 0, Math.PI * 2, 0, Math.PI * 0.62), M.plate, g, 0.012 * m, 0.012, 0); d.scale.set(sx, sy, sz); return d; };
			if (kind === 'round') { dome(0.068, 1.05, 0.78, 1); jointRing(g, 0, 0.058, M.dark, 0.009).position.x = 0.006 * m; glowRing(g, -0.02, 0.06, 0.85, 0.0026).position.x = 0.006 * m; }
			if (kind === 'spiked') { dome(0.062, 1, 0.55, 0.95); for (let i = 0; i < 3; i++) mesh(new THREE.ConeGeometry(0.014, 0.1 - i * 0.02, 8), M.plate, g, (0.03 + i * 0.026) * m, 0.04 - i * 0.012, -0.012 + i * 0.012).rotation.z = -m * (1.15 - i * 0.2); }
			if (kind === 'slim') { jointRing(g, 0, 0.05, M.dark, 0.011).position.x = 0.004 * m; glowRing(g, -0.014, 0.052, 0.85, 0.003).position.x = 0.004 * m; mesh(new THREE.SphereGeometry(0.046, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), M.plate, g, 0.008 * m, 0.01, 0).scale.y = 0.6; }
			if (kind === 'servo') { mesh(cyl(0.056, 0.056, 0.05, 24), M.dark, g, 0.012 * m, 0.012, 0).rotation.z = Math.PI / 2; glowRing(g, 0, 0.044, 0.85, 0.003).position.x = 0.04 * m; mesh(sphere(0.03), M.steel, g, 0.044 * m, 0.012, 0); }
			if (kind === 'ball') { ball(g, 0.046, 0.006 * m, 0, 0); mesh(torus(0.052, 0.008, 22), M.dark, g, 0.006 * m, 0.0, 0).rotation.y = Math.PI / 2; mesh(cyl(0.012, 0.012, 0.05, 12), M.steel, g, 0.05 * m, 0.03, 0).rotation.z = Math.PI / 2 - m * 0.4; }
			if (kind === 'turret') {
				if (s === 'R') { dome(0.052, 1, 0.55, 1); mesh(cyl(0.02, 0.026, 0.045, 16), M.dark, g, 0.01 * m, 0.045, 0); mesh(cyl(0.008, 0.008, 0.14, 10), M.steel, g, 0.01 * m, 0.075, 0.07).rotation.x = Math.PI / 2; mesh(sphere(0.009), light(0.9, 1.6), g, 0.01 * m, 0.075, 0.145); }
				else { dome(0.056, 1, 0.7, 1); mesh(box(0.03, 0.005, 0.045), light(0.9), g, 0.01 * m, 0.045, 0.02); }
			}
		}
	};

	/* ------------------------------------------------ chest and torso */
	const chest = (kind: string) => {
		if (!kind) return; const sp2 = bb('Spine02') ?? bb('Spine01'); if (!sp2) return;
		const g = new THREE.Group(); body.add(g); body.updateMatrixWorld(true); sp2.attach(g);
		const fz = torso.front + 0.008, bx = torso.bustX, by = torso.bustY, shellMat = kind === 'chrome' ? M.steel : M.plate, ell = (r: number) => r * 0.5 / 0.115;
		/* a bust shell is a clamshell armour cup: part sphere, a little flattened, standing just outside the body */
		const cup = (x: number) => { const d = mesh(new THREE.SphereGeometry(0.082, 30, 20, 0, Math.PI * 2, 0, Math.PI * 0.55), shellMat, g, x, by - 0.004, fz - 0.055); d.rotation.x = Math.PI / 2; d.scale.set(1.04, 0.95, 0.82); };
		const cups = () => { cup(bx); cup(-bx); };
		const seam = () => { hose(g, [[0, by - 0.1, fz + 0.002], [0, by - 0.03, fz + 0.012], [0, by + 0.05, fz - 0.004]], 0.0028, light(0.75, 1.1)); for (const x of [bx, -bx]) mesh(torus(0.081, 0.003, 36), light(0.75, 1), g, x, by - 0.004, fz - 0.052).scale.set(1.04, 0.95, 0.5); };
		// a dark segmented spine of rings between the ribs and the belt, like a machined waist
		for (let i = 0; i < 4; i++) {
			const y = 1.2 - i * 0.05, rr = 0.115 - i * 0.004, sy = ell(torso.depth) + 0.12 * 0 + torso.depth * 0.5 / rr * 0 + (torso.depth * 0.5) / rr - ell(torso.depth) + 0.0;
			const ring = mesh(torus(rr, 0.005, 28), M.dark, g, 0, y, torso.mid); ring.rotation.x = Math.PI / 2; ring.scale.set(1, (torso.depth * 0.5 + 0.01) / rr, 1); void sy;
			if (i % 2) { const gr = mesh(torus(rr - 0.001, 0.0022, 28), light(0.62, 0.9), g, 0, y + 0.014, torso.mid); gr.rotation.x = Math.PI / 2; gr.scale.set(1, (torso.depth * 0.5 + 0.01) / rr, 1); }
		}
		mesh(rbox(0.11, 0.06, 0.012, 0.004), M.dark, g, 0, 1.05, torso.front * 0.9); grille(g, 0.08, 0.04, 5, 0, 1.05, torso.front * 0.9 + 0.008); rivets(g, 1.12, torso.depth * 0.5 + 0.006, 18, 0.003, M.steel).position.z = torso.mid;
		if (kind === 'frame') {
			cups(); seam();
			for (let i = 0; i < 6; i++) { const y = by - 0.1 - i * 0.04, rr = 0.108 - i * 0.002; const pl = mesh(new THREE.CylinderGeometry(rr, rr * 0.97, 0.045, 30, 1, true, -Math.PI * 0.62, Math.PI * 1.24), M.steel, g, 0, y, torso.mid); pl.scale.z = (torso.depth * 0.5 + 0.012) / rr; pl.rotation.y = Math.PI; mesh(torus(rr * 0.98, 0.0022, 28), light(0.7 - i * 0.02, 0.9), g, 0, y - 0.022, torso.mid).rotation.x = Math.PI / 2; abs.push(pl); }
			mesh(cyl(0.012, 0.012, 0.3, 10), M.dark, g, 0, by - 0.12, torso.back + 0.01); // a spine rod
		}
		if (kind === 'lattice') { cups(); mesh(box(0.07, 0.1, 0.014), M.dark, g, 0, by - 0.045, fz - 0.002); for (let i = 0; i < 5; i++) mesh(cyl(0.004, 0.004, 0.07, 8), M.steel, g, 0, by - 0.085 + i * 0.02, fz + 0.004).rotation.z = Math.PI / 2; seam(); }
		if (kind === 'plate' || kind === 'chrome') { cups(); mesh(rbox(0.07, 0.17, 0.024, 0.01), shellMat, g, 0, by - 0.04, fz + 0.002); seam(); for (const x of [0.11, -0.11]) mesh(rbox(0.04, 0.12, 0.02, 0.008), shellMat, g, x, by - 0.01, fz - 0.07).rotation.y = x > 0 ? -0.7 : 0.7; }
		if (kind === 'reactor') {
			cups(); mesh(torus(0.04, 0.009, 30), M.steel, g, 0, by - 0.06, fz + 0.002); mesh(new THREE.CircleGeometry(0.033, 28), light(0.75, 2.1), g, 0, by - 0.06, fz + 0.001);
			for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; mesh(box(0.006, 0.014, 0.006), M.steel, g, Math.cos(a) * 0.052, by - 0.06 + Math.sin(a) * 0.052, fz + 0.002).rotation.z = a; }
			seam();
		}
		if (kind === 'ribcage') {
			for (let i = 0; i < 5; i++) { const y = by - 0.17 + i * 0.045, rr = 0.108 - Math.abs(i - 2) * 0.004, arc = mesh(new THREE.TorusGeometry(rr, 0.0075, 8, 26, Math.PI * 1.1), M.steel, g, 0, y, torso.mid); arc.rotation.set(Math.PI / 2, 0, Math.PI * 0.45); arc.scale.set(1, (torso.depth * 0.5 + 0.01) / rr, 1); }
			mesh(rbox(0.035, 0.17, 0.02, 0.006), M.dark, g, 0, by - 0.09, fz - 0.002); for (const x of [0.07, -0.07]) mesh(cyl(0.022, 0.022, 0.15, 14), M.plate, g, x, by - 0.1, fz - 0.045).rotation.z = 0.12 * Math.sign(x); seam();
		}
		if (kind === 'vented') { cups(); for (let i = 0; i < 6; i++) mesh(box(0.09, 0.006, 0.01), i % 2 ? M.dark : M.steel, g, 0, by - 0.1 - i * 0.013, fz + 0.002); mesh(box(0.1, 0.004, 0.006), light(0.72, 0.9), g, 0, by - 0.18, fz + 0.002); seam(); }
		if (kind === 'console') {
			cups(); mesh(rbox(0.1, 0.075, 0.018, 0.008), M.dark, g, 0, by - 0.06, fz + 0.002).rotation.x = -0.12; mesh(new THREE.PlaneGeometry(0.084, 0.05), light(0.75, 1.3), g, 0, by - 0.058, fz + 0.012).rotation.x = -0.12;
			for (let i = 0; i < 4; i++) mesh(box(0.012, 0.005, 0.004), M.steel, g, -0.03 + i * 0.02, by - 0.108, fz + 0.012); seam();
		}
		if (kind === 'shieldcore') {
			cups(); mesh(cyl(0.035, 0.035, 0.012, 6), M.steel, g, 0, by - 0.06, fz + 0.004).rotation.x = Math.PI / 2; mesh(cyl(0.022, 0.022, 0.014, 6), light(0.75, 2), g, 0, by - 0.06, fz + 0.006).rotation.x = Math.PI / 2;
			for (let a = 0; a < 6; a++) mesh(box(0.004, 0.02, 0.004), M.steel, g, Math.sin(a * 1.047) * 0.055, by - 0.06 + Math.cos(a * 1.047) * 0.055, fz + 0.004).rotation.z = -a * 1.047; seam();
		}
		for (const x of [0.045, -0.045]) mesh(rbox(0.07, 0.012, 0.02, 0.005), shellMat, g, x, 1.455, fz - 0.025).rotation.z = x > 0 ? 0.28 : -0.28; // collar bones
	};

	/* ------------------------------------------------ neck, head */
	const neck = (kind: string) => {
		if (!kind) return; const nb = bb('NeckTwist01') ?? bb('Head'); if (!nb) return;
		const g = new THREE.Group(); g.position.set(0, 1.5, torso.front * 0.12 - 0.005); body.add(g); body.updateMatrixWorld(true); nb.attach(g);
		if (kind !== 'tall') mesh(torus(0.05, 0.011), M.dark, g).rotation.x = Math.PI / 2;
		if (kind === 'ring') mesh(torus(0.051, 0.0035), light(0.97, 1.2), g, 0, 0.012, 0).rotation.x = Math.PI / 2;
		if (kind === 'cables') for (const x of [-0.022, -0.008, 0.008, 0.022]) hose(g, [[x, -0.02, 0.03], [x * 1.4, 0.05, 0.05], [x * 1.1, 0.12, 0.045]], 0.0038, x > 0 ? M.rubber : light(0.97, 0.9));
		if (kind === 'tall') { mesh(cyl(0.056, 0.05, 0.055, 26, true), M.plate, g, 0, 0.015, 0); mesh(torus(0.056, 0.006), M.dark, g, 0, 0.042, 0).rotation.x = Math.PI / 2; mesh(torus(0.056, 0.0028), light(0.97), g, 0, -0.012, 0).rotation.x = Math.PI / 2; }
		if (kind === 'light') mesh(sphere(0.014), light(0.97, 2.4), g, 0, -0.012, 0.052);
	};
	const headBox = (() => {
		const mn = V(9, 9, 9), mx = V(-9, -9, -9), v = V(); for (let i = 0; i < X.head.length; i += 3) if (X.head[i + 1]! > 1.54) { v.set(X.head[i]!, X.head[i + 1]!, X.head[i + 2]!); mn.min(v); mx.max(v); }
		return { c: mn.clone().add(mx).multiplyScalar(0.5), r: Math.max(mx.x - mn.x, mx.y - mn.y, mx.z - mn.z) * 0.5 };
	})();
	const head = (kind: string) => {
		if (!kind || kind === 'clean') return; const hb = bb('Head'); if (!hb) return; const { c: hc, r } = headBox;
		const g = new THREE.Group(); g.position.copy(hc); body.add(g); body.updateMatrixWorld(true); hb.attach(g);
		const ear = (m: number) => V(m * r * 0.98, -0.005, -0.012), cup = (m: number, rr: number, glow = true) => { const p = ear(m); mesh(cyl(rr, rr, rr * 0.8, 22), M.plate, g, p.x, p.y, p.z).rotation.z = Math.PI / 2; if (glow) mesh(new THREE.CircleGeometry(rr * 0.55, 20), light(1.0, 1.7), g, p.x + m * rr * 0.43, p.y, p.z).rotation.y = m * Math.PI / 2; return p; };
		if (kind === 'halo') { const t = mesh(torus(r * 1.02, 0.006, 40), M.dark, g, 0, r * 0.2, -0.01); t.rotation.x = Math.PI / 2 - 0.25; mesh(torus(r * 1.02, 0.0025, 40), light(1.0, 1.4), g, 0, r * 0.2 + 0.005, -0.01).rotation.x = Math.PI / 2 - 0.25; for (const a of [-0.9, 0.9]) mesh(sphere(0.01), M.steel, g, Math.sin(a) * r, r * 0.28, Math.cos(a) * r * 0.9 - 0.02); }
		if (kind === 'earcups') { for (const m of [-1, 1]) { const p = cup(m, 0.036); mesh(torus(0.037, 0.006, 22), M.dark, g, p.x + m * 0.013, p.y, p.z).rotation.y = Math.PI / 2; if (m > 0) { mesh(cyl(0.004, 0.004, 0.09, 8), M.steel, g, p.x + 0.01, p.y - 0.045, p.z + 0.04).rotation.x = -0.7; mesh(sphere(0.008), light(1.0, 1.6), g, p.x + 0.01, p.y - 0.082, p.z + 0.073); } } mesh(torus(r, 0.005, 36), M.dark, g, 0, r * 0.35, -0.012).rotation.x = Math.PI / 2 - 0.4; }
		if (kind === 'visor') { const v = mesh(new THREE.CylinderGeometry(r * 1.03, r * 1.03, 0.04, 32, 1, true, Math.PI * 0.12, Math.PI * 0.76), M.glass, g, 0, 0.012, 0); v.rotation.y = -Math.PI * 0.12 + Math.PI * 0.0; const rim = mesh(new THREE.CylinderGeometry(r * 1.035, r * 1.035, 0.004, 32, 1, true, Math.PI * 0.12, Math.PI * 0.76), light(1.0, 1.6), g, 0, 0.034, 0); rim.rotation.y = v.rotation.y; for (const m of [-1, 1]) { const p = ear(m); mesh(cyl(0.02, 0.02, 0.024, 16), M.dark, g, p.x, p.y + 0.012, p.z).rotation.z = Math.PI / 2; } }
		if (kind === 'crest') { for (let i = 0; i < 4; i++) mesh(new THREE.ConeGeometry(0.012 - i * 0.002, 0.15 + i * 0.03, 6), i % 2 ? M.plate : M.dark, g, (i - 1.5) * 0.02, r * 0.75, -r * 0.7).rotation.set(-1.1 - i * 0.12, 0, (i - 1.5) * 0.18); for (const m of [-1, 1]) { const p = cup(m, 0.022); mesh(new THREE.ConeGeometry(0.02, 0.1, 6), M.plate, g, p.x + m * 0.012, p.y + 0.03, p.z - 0.01).rotation.set(-1.3, 0, -m * 0.5); } }
		if (kind === 'array') for (const m of [-1, 1]) { const p = ear(m); mesh(cyl(0.024, 0.024, 0.022, 18), M.dark, g, p.x, p.y, p.z).rotation.z = Math.PI / 2; mesh(cyl(0.0035, 0.0035, 0.22, 8), M.steel, g, p.x + m * 0.012, p.y + 0.11, p.z - 0.02).rotation.z = -m * 0.1; mesh(sphere(0.008), light(1.0, 1.8), g, p.x + m * 0.034, p.y + 0.22, p.z - 0.02); mesh(torus(0.02, 0.0025, 18), M.steel, g, p.x + m * 0.02, p.y + 0.06, p.z - 0.02).rotation.x = Math.PI / 2; }
		if (kind === 'circlet') { const t = mesh(new THREE.TorusGeometry(r, 0.006, 8, 40, Math.PI * 1.1), M.steel, g, 0, r * 0.48, -r * 0.02); t.rotation.set(Math.PI / 2 - 0.45, 0, -Math.PI * 0.05); mesh(new THREE.OctahedronGeometry(0.015, 0), light(1.0, 2.2), g, 0, r * 0.5, r * 0.93).scale.set(0.8, 1.2, 0.6); mesh(rbox(0.04, 0.03, 0.006, 0.003), M.plate, g, 0, r * 0.5, r * 0.9).rotation.x = -0.4; for (const m of [-1, 1]) { const p = ear(m); mesh(cyl(0.017, 0.017, 0.012, 14), M.dark, g, p.x, p.y, p.z).rotation.z = Math.PI / 2; } }
		if (kind === 'faceguard') { mesh(new THREE.SphereGeometry(r * 1.03, 30, 16, Math.PI * 0.5 - 0.95, 1.9, Math.PI * 0.6, Math.PI * 0.25), M.plate, g, 0, -r * 0.05, 0); for (let i = 0; i < 4; i++) mesh(box(0.03, 0.004, 0.006), M.dark, g, (i - 1.5) * 0.012, -r * 0.62, r * 0.82).rotation.x = 0.1; mesh(box(0.05, 0.004, 0.005), light(1.0, 1.4), g, 0, -r * 0.44, r * 0.94); }
	};

	/* ------------------------------------------------ waist */
	const waist = (kind: string) => {
		if (!kind) return; const hb = bb('Pelvis') ?? bb('Hip'); if (!hb) return; const g = new THREE.Group(); g.position.set(0, 0.99, torso.mid * 0.6); body.add(g); body.updateMatrixWorld(true); hb.attach(g);
		const rx = 0.145, rz = 0.105, ringE = (y: number, rr: number, t: number, mat: T.Material) => { const m = mesh(torus(rr, t, 36), mat, g, 0, y, 0); m.rotation.x = Math.PI / 2; m.scale.set(1, rz / rx, 1); return m; };
		if (kind === 'belt') { ringE(0, rx, 0.012, M.dark); ringE(0.014, rx, 0.0028, light(0.5)); for (const x of [-0.12, 0.12]) mesh(rbox(0.035, 0.05, 0.03, 0.006), M.plate, g, x, -0.012, 0.045); mesh(rbox(0.05, 0.038, 0.012, 0.004), M.steel, g, 0, 0, rz + 0.012); }
		if (kind === 'skirt') { ringE(0.012, rx, 0.01, M.dark); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.52, pl = mesh(rbox(0.07, 0.11, 0.008, 0.004), M.plate, g, Math.sin(a) * (rx + 0.004), -0.07, Math.cos(a) * (rz + 0.004)); pl.rotation.y = a; pl.rotation.x = 0.1; } }
		if (kind === 'harness') { ringE(0, rx, 0.008, M.rubber); for (const m of [-1, 1]) { mesh(box(0.022, 0.3, 0.004), M.rubber, g, m * 0.06, 0.14, rz * 0.9).rotation.z = m * 0.32; mesh(rbox(0.024, 0.03, 0.01, 0.003), M.steel, g, m * 0.095, 0.01, rz + 0.012); } mesh(rbox(0.045, 0.045, 0.014, 0.004), M.plate, g, 0, 0, rz + 0.008); }
		if (kind === 'spine') { ringE(0, rx, 0.01, M.dark); mesh(box(0.012, 0.3, 0.008), M.dark, g, 0, 0.18, -rz * 0.98); mesh(box(0.004, 0.26, 0.004), light(0.6, 1.4), g, 0, 0.18, -rz * 0.98 - 0.006); for (let i = 0; i < 6; i++) mesh(rbox(0.04, 0.012, 0.012, 0.004), M.steel, g, 0, 0.06 + i * 0.045, -rz - 0.002); }
	};

	/* ------------------------------------------------ legs */
	const leg = (s: 'L' | 'R', kind: string) => {
		if (!kind) return; const th = bb(`${s}_Thigh`), ca = bb(`${s}_Calf`), fo = bb(`${s}_Foot`); if (!th || !ca || !fo) return;
		const m = s === 'L' ? 1 : -1, T0 = seg(th, ca), K = seg(ca, fo), rt = radii(T0.A, T0.B, 8, 0.13, 0.07), rc = radii(K.A, K.B, 8, 0.09, 0.045);
		const slimmer = kind === 'sleek' || kind === 'sprinter' || kind === 'stealth', bT = (t: number) => (slimmer ? 0.97 : 1.04) + 0.03 * Math.sin(Math.PI * t), bC = (t: number) => (kind === 'sprinter' ? 0.9 - 0.1 * t : 1) * (1 + 0.05 * Math.sin(Math.PI * t));
		const skin = kind === 'stealth' ? M.rubber : M.plate;
		shell(T0.g, T0.len, rt, 0.006, M.dark, bT, 0.02, 1);
		plates(T0.g, T0.len, rt, skin, kind === 'plated' ? 4 : 3, kind === 'plated' ? 0.016 : 0.009, 0.08, 0.92, (t) => bT(t) * (1 + 0.04 * Math.sin(Math.PI * t)));
		cableRun(T0.g, T0.len, rt, Math.PI * 0.85 * m, M.rubber, 0.1, 0.96, 0.012, 0.0035); cableRun(T0.g, T0.len, rt, Math.PI * 0.95 * m, light(0.4, 0.7), 0.15, 0.9, 0.011, 0.0022); diodes(T0.g, T0.len, rt, Math.PI * 0.5 * m, 3, 0.3, 0.7, 0.42, 0.014);
		jointRing(T0.g, T0.len, at01(rt, 1) + 0.014, M.dark, 0.012); glowRing(T0.g, T0.len * 0.97, at01(rt, 1) + 0.016, 0.45, 0.003);
		shell(K.g, K.len, rc, 0.005, M.dark, (t) => 1 + 0.02 * Math.sin(Math.PI * t), 0.02, 1);
		plates(K.g, K.len, rc, skin, kind === 'plated' ? 4 : 3, kind === 'plated' || kind === 'magboots' ? 0.014 : 0.007, 0.06, 0.9, bC); cableRun(K.g, K.len, rc, Math.PI * 0.9 * m, M.rubber, 0.08, 0.95, 0.01); diodes(K.g, K.len, rc, Math.PI * 0.5 * m, 3, 0.25, 0.75, 0.2, 0.012);
		const kneeR = at01(rt, 1) + 0.018, calfBack = at01(rc, 0.35) + 0.01;
		mesh(new THREE.SphereGeometry(0.026, 16, 12), M.steel, T0.g, 0, T0.len, kneeR * 0.82);
		if (kind === 'plated') { const cap = mesh(new THREE.SphereGeometry(0.05, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), M.plate, T0.g, 0, T0.len, kneeR * 0.7); cap.rotation.x = Math.PI / 2; cap.scale.set(1, 0.7, 1); for (let i = 0; i < 3; i++) mesh(cyl(at01(rt, 0.3 + i * 0.2) + 0.03, at01(rt, 0.38 + i * 0.2) + 0.03, T0.len * 0.12, 24, true), M.plate, T0.g, 0, T0.len * (0.3 + i * 0.2), 0); }
		if (kind === 'spring') { const pts: V3[] = []; for (let i = 0; i <= 48; i++) { const t = i / 48, a = t * Math.PI * 2 * 6; pts.push(V(Math.cos(a) * 0.017, K.len * (0.1 + t * 0.72), -calfBack - 0.018 + Math.sin(a) * 0.017)); } mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.0035, 5), M.steel, K.g); mesh(cyl(0.011, 0.011, K.len * 0.8, 10), M.dark, K.g, 0, K.len * 0.5, -calfBack - 0.018); }
		if (kind === 'jets') {
			for (const y of [0.22, 0.72]) { mesh(cyl(0.028, 0.04, 0.09, 18), M.dark, K.g, 0, K.len * (y + 0.1), -calfBack - 0.05); mesh(torus(0.04, 0.004, 18), light(0.2, 1.6), K.g, 0, K.len * (y + 0.1) - 0.045, -calfBack - 0.05).rotation.x = Math.PI / 2; flame(K.g, 0.032, 0.34, 0, K.len * (y + 0.1) - 0.045, -calfBack - 0.05); }
			for (const x of [-1, 1]) mesh(rbox(0.03, T0.len * 0.4, 0.03, 0.008), M.plate, T0.g, x * (at01(rt, 0.5) + 0.02) * 0.6, T0.len * 0.4, -(at01(rt, 0.5) + 0.02));
		}
		if (kind === 'boosters') { mesh(cyl(0.03, 0.04, K.len * 0.38, 16), M.dark, K.g, 0, K.len * 0.28, -calfBack - 0.04); mesh(torus(0.037, 0.004, 18), light(0.2, 1.6), K.g, 0, K.len * 0.1, -calfBack - 0.04).rotation.x = Math.PI / 2; flame(K.g, 0.03, 0.28, 0, K.len * 0.1, -calfBack - 0.04); mesh(rbox(0.05, K.len * 0.3, 0.03, 0.01), M.plate, K.g, m * 0.01, K.len * 0.62, -calfBack - 0.015); }
		if (kind === 'hydraulic') { for (const a of [0.7, -0.7]) { const x = Math.sin(a) * (at01(rc, 0.45) + 0.03), z = -Math.cos(a) * (at01(rc, 0.45) + 0.03); mesh(cyl(0.011, 0.011, K.len * 0.55, 10), M.steel, K.g, x, K.len * 0.5, z); mesh(cyl(0.018, 0.018, K.len * 0.3, 10), M.dark, K.g, x, K.len * 0.35, z); } hose(T0.g, [[0.03, T0.len * 0.92, -kneeR], [0.05, T0.len * 0.6, -kneeR * 0.85], [0.02, T0.len * 0.25, -(at01(rt, 0.25) + 0.02)]], 0.005, light(0.4, 0.9)); }
		if (kind === 'glider') { for (let i = 0; i < 3; i++) mesh(box(0.004, K.len * (0.55 - i * 0.12), 0.05), i % 2 ? M.dark : M.plate, K.g, m * (at01(rc, 0.5) + 0.032 + i * 0.012), K.len * (0.5 - i * 0.03), -0.012 - i * 0.012); mesh(box(0.003, K.len * 0.5, 0.004), light(0.3, 1.2), K.g, m * (at01(rc, 0.5) + 0.03), K.len * 0.5, 0.036); }
		if (kind === 'magboots') for (let i = 0; i < 2; i++) { mesh(torus(0.05 + i * 0.004, 0.011, 22), M.dark, K.g, 0, K.len * (0.82 + i * 0.07), 0).rotation.x = Math.PI / 2; if (i) mesh(torus(0.052, 0.003, 22), light(0.1, 1.5), K.g, 0, K.len * 0.89, 0).rotation.x = Math.PI / 2; }
		if (kind === 'sprinter') { mesh(rbox(0.03, K.len * 0.62, 0.012, 0.004), M.steel, K.g, 0, K.len * 0.45, -calfBack - 0.006).rotation.x = 0.08; mesh(box(0.004, K.len * 0.5, 0.004), light(0.3, 1.1), K.g, 0, K.len * 0.45, -calfBack - 0.014); }
		if (kind === 'stealth') for (let i = 0; i < 4; i++) mesh(cyl(at01(rc, 0.2 + i * 0.17) + 0.014, at01(rc, 0.24 + i * 0.17) + 0.014, K.len * 0.03, 24, true), M.under, K.g, 0, K.len * (0.2 + i * 0.17), 0);
		// the boot: a slim shaft, a sculpted heel and a pointed toe, a lit welt round the top; chunky for the mag boots
		const F = new THREE.Group(), A = at(fo, [0, 0.08, 0]); F.position.copy(A); body.add(F); body.updateMatrixWorld(true); fo.attach(F);
		const chunky = kind === 'magboots', ankle = at01(rc, 1) + 0.006, sole = A.y;
		mesh(new THREE.CylinderGeometry(ankle + (chunky ? 0.022 : 0.008), ankle + (chunky ? 0.032 : 0.016), chunky ? 0.17 : 0.11, 22, 1, true), M.plate, F, 0, chunky ? 0.03 : 0.012, 0.004);
		const toe = mesh(new THREE.SphereGeometry(ankle + (chunky ? 0.026 : 0.012), 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.5), M.plate, F, 0, -0.02, 0.1); toe.scale.set(1, 0.55, chunky ? 2.5 : 3.3); toe.rotation.x = Math.PI;
		mesh(rbox(ankle * 2 + (chunky ? 0.055 : 0.03), 0.016, 0.2 + (chunky ? 0.03 : 0), 0.006), M.dark, F, 0, -sole + 0.008, 0.05);
		mesh(cyl(0.012, 0.02, kind === 'sprinter' ? 0.075 : chunky ? 0.03 : 0.065, 14), M.dark, F, 0, -sole + 0.02 + (kind === 'sprinter' ? 0.03 : chunky ? 0.016 : 0.03), -0.046);
		mesh(torus(ankle + 0.012, 0.0035, 24), light(0.04, 1.3), F, 0, 0.062, 0).rotation.x = Math.PI / 2;
		{ // working knee and ankle: a link piston behind the knee, an achilles piston to the heel, and a turning knee gear
			const tr = at01(rt, 0.6) + 0.024, cr = at01(rc, 0.3) + 0.024, pa = T0.A.clone().addScaledVector(T0.dir, T0.len * 0.52).add(V(0, 0, -tr)), pb = K.A.clone().addScaledVector(K.dir, K.len * 0.28).add(V(0, 0, -cr));
			piston(th, pa, ca, pb, kind === 'hydraulic' ? 0.015 : 0.01);
			const hs = K.A.clone().addScaledVector(K.dir, K.len * 0.5).add(V(0, 0, -(at01(rc, 0.5) + 0.02))), hh = at(fo, [0, 0.08, 0]).add(V(0, -0.045, -0.058));
			piston(ca, hs, fo, hh, 0.007); gear(ca, K.A.clone().add(V(m * (at01(rt, 1) + 0.022), 0, 0)), at01(rt, 1) * 0.5, 2.0);
		}
		if (kind === 'frame') {
			ball(T0.g, at01(rt, 0.02) * 0.98, 0, 0, 0); ball(T0.g, at01(rt, 1) * 0.9, 0, T0.len, 0); ball(K.g, at01(rc, 1) * 0.95, 0, K.len, 0);
			plates(T0.g, T0.len, rt, M.steel, 4, 0.003, 0.08, 0.94, (t) => 1.03 + 0.07 * Math.sin(Math.PI * (t * 0.9 + 0.05)), false);
			plates(K.g, K.len, rc, M.steel, 4, 0.003, 0.06, 0.92, (t) => 0.92 + 0.34 * Math.exp(-Math.pow((t - 0.28) / 0.2, 2)) - 0.1 * t, false); // the calf muscle
			for (const t of [0.28, 0.52, 0.76]) glowRing(T0.g, T0.len * t, at01(rt, t) + 0.008, 0.4 + t * 0.1, 0.0022);
			for (const t of [0.35, 0.6]) glowRing(K.g, K.len * t, at01(rc, t) + 0.008, 0.2 + t * 0.1, 0.002);
			hose(T0.g, [[-0.014, T0.len * 0.08, at01(rt, 0.08) + 0.01], [-0.026, T0.len * 0.5, at01(rt, 0.5) + 0.014], [-0.012, T0.len * 0.94, at01(rt, 0.94) + 0.01]], 0.0035, light(0.4, 0.8));
		}
		finish(T0.g, T0.len, rt, 0.4, 0.32, m); finish(K.g, K.len, rc, 0.22, 0.12, m);
	};

	/* ------------------------------------------------ back */
	const back = (kind: string) => {
		if (!kind || kind === 'none') return; const sp = bb('Spine02') ?? bb('Spine01'); if (!sp) return; const g = new THREE.Group(); g.position.set(0, 1.27, torso.back - 0.02); body.add(g); body.updateMatrixWorld(true); sp.attach(g);
		const mount = () => { mesh(rbox(0.2, 0.2, 0.05, 0.015), M.dark, g, 0, 0.03, 0); mesh(box(0.12, 0.004, 0.006), light(0.8, 1.2), g, 0, 0.1, -0.026); };
		if (kind === 'twinjets') { mount(); for (const m of [-1, 1]) { mesh(cyl(0.045, 0.06, 0.28, 22), M.plate, g, m * 0.085, -0.04, -0.07); mesh(cyl(0.05, 0.055, 0.05, 22), M.dark, g, m * 0.085, -0.2, -0.07); mesh(torus(0.054, 0.005, 22), light(0.8, 1.7), g, m * 0.085, -0.222, -0.07).rotation.x = Math.PI / 2; flame(g, 0.055, 0.52, m * 0.085, -0.225, -0.07); mesh(cyl(0.03, 0.03, 0.1, 14), M.steel, g, m * 0.085, 0.13, -0.07); } }
		if (kind === 'wings') {
			mount();
			for (const m of [-1, 1]) {
				const w = new THREE.Group(); w.position.set(m * 0.07, 0.06, -0.035); g.add(w); w.rotation.set(0.15, m * 0.55, m * 0.25);
				for (let i = 0; i < 5; i++) { const len = 0.5 - i * 0.065, f = mesh(box(0.03, len, 0.006), i % 2 ? M.plate : M.dark, w, m * (0.03 + i * 0.026), len * 0.45, -i * 0.004); f.rotation.z = -m * (0.1 + i * 0.1); mesh(box(0.004, len * 0.7, 0.007), light(0.85, 0.9), w, m * (0.03 + i * 0.026), len * 0.4, -i * 0.004 - 0.004).rotation.z = -m * (0.1 + i * 0.1); }
				mesh(sphere(0.022), M.steel, w); mesh(cyl(0.012, 0.016, 0.07, 12), M.dark, g, m * 0.06, -0.1, -0.02); flame(g, 0.014, 0.18, m * 0.06, -0.14, -0.02);
			}
		}
		if (kind === 'vector') { mount(); for (const [x, y] of [[0.1, 0.06], [-0.1, 0.06], [0.07, -0.1], [-0.07, -0.1]] as const) { mesh(cyl(0.022, 0.03, 0.08, 14), M.plate, g, x, y, -0.07).rotation.x = 0.3; mesh(torus(0.027, 0.0035, 16), light(0.8, 1.5), g, x, y - 0.042, -0.082).rotation.x = Math.PI / 2 + 0.3; flame(g, 0.027, 0.3, x, y - 0.045, -0.082); } mesh(rbox(0.12, 0.06, 0.04, 0.01), M.plate, g, 0, 0.02, -0.05); }
		if (kind === 'battery') { mount(); mesh(rbox(0.18, 0.3, 0.07, 0.015), M.plate, g, 0, -0.04, -0.06); for (let i = 0; i < 4; i++) mesh(box(0.12, 0.022, 0.004), light(0.8, 1.2), g, 0, 0.06 - i * 0.045, -0.098); for (const x of [-0.07, 0.07]) mesh(cyl(0.012, 0.012, 0.04, 10), M.steel, g, x, 0.14, -0.06); }
		if (kind === 'mast') { mount(); mesh(cyl(0.008, 0.012, 0.5, 10), M.steel, g, 0.06, 0.3, -0.05); mesh(new THREE.SphereGeometry(0.06, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.4), M.plate, g, 0.06, 0.52, -0.04).rotation.x = -0.5; mesh(sphere(0.01), light(0.95, 1.8), g, 0.06, 0.56, -0.06); mesh(rbox(0.09, 0.1, 0.05, 0.01), M.plate, g, -0.05, 0, -0.05); }
		if (kind === 'cargo') { mount(); for (const x of [-0.1, 0.1]) mesh(cyl(0.01, 0.01, 0.42, 8), M.steel, g, x, 0, -0.075); for (const y of [0.2, -0.2]) mesh(cyl(0.01, 0.01, 0.2, 8), M.steel, g, 0, y, -0.075).rotation.z = Math.PI / 2; mesh(rbox(0.16, 0.24, 0.09, 0.015), M.plate, g, 0, -0.03, -0.125); mesh(box(0.1, 0.004, 0.004), light(0.8, 1.2), g, 0, 0.1, -0.172); }
		if (kind === 'sword') { mount(); const b = new THREE.Group(); g.add(b); b.rotation.z = 0.78; b.position.set(0, 0.04, -0.06); mesh(box(0.034, 0.75, 0.01), M.steel, b); mesh(box(0.006, 0.7, 0.012), light(0.85, 1.1), b); mesh(rbox(0.09, 0.02, 0.025, 0.006), M.dark, b, 0, -0.4, 0); mesh(cyl(0.012, 0.012, 0.13, 10), M.rubber, b, 0, -0.48, 0); }
	};
	type V3 = T.Vector3;

	/* ------------------------------------------------ assemble */
	shoulders(c.shoulders); chest(c.chest); neck(c.neck); head(c.head); waist(c.waist); arm('L', c.armL); arm('R', c.armR); leg('L', c.legs); leg('R', c.legs); back(c.back);
	for (const l of lights) l.m.emissive.set(c.light);

	/* ------------------------------------------------ life */
	let flick = 0; const wa = V(), wb = V(), dd = V(), up = V(0, 1, 0);
	return {
		tick(mo) {
			flick = (flick * 7 + Math.random()) / 8;
			if (pistons.length || gears.length) body.updateMatrixWorld(true);
			for (const p of pistons) {
				p.a.getWorldPosition(wa); p.b.getWorldPosition(wb); body.worldToLocal(wa); body.worldToLocal(wb); dd.copy(wb).sub(wa); const L = Math.max(0.02, dd.length()); dd.multiplyScalar(1 / L);
				p.sleeve.position.copy(wa); p.sleeve.quaternion.setFromUnitVectors(up, dd); p.sleeve.scale.y = L * 0.5;
				p.rod.position.copy(wb); p.rod.quaternion.setFromUnitVectors(up, dd.negate()); p.rod.scale.y = L * 0.62;
			}
			for (const g of gears) { g.rest ??= g.bone.quaternion.clone(); g.spin.rotation.x = g.bone.quaternion.angleTo(g.rest) * g.k; }
			const br = Math.sin(mo.t * 1.7) * 0.03 + mo.effort * Math.sin(mo.t * 5) * 0.03; abs.forEach((a, i) => { a.scale.y = 1 + br * (1 - i * 0.1); });
			for (const l of lights) {
				const t = mo.t; let k = 1;
				switch (c.glow) {
					case 'pulse': k = 0.55 + 0.45 * Math.max(0, Math.sin(t * 3.1 + l.ph * 2)); break;
					case 'breathe': k = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(t * 1.15 + l.ph * 1.5)); break;
					case 'flicker': k = Math.sin(t * 37 + l.ph * 11) > 0.93 ? 0.1 : 0.8 + 0.2 * flick; break;
					case 'sweep': { const u = (t * 0.55) % 1.3 - 0.15, d = Math.abs(u - l.ph); k = 0.18 + 1.6 * Math.exp(-d * d * 60); break; }
					case 'reactive': k = 0.25 + 1.25 * mo.effort + 0.2 * Math.sin(t * 2 + l.ph); break;
					default: k = 1;
				}
				l.m.emissiveIntensity = 2.2 * l.k * k;
			}
			for (const f of flames) { const j = mo.jet; f.mesh.visible = j > 0.03; if (f.mesh.visible) { const w = 0.75 + 0.5 * Math.random(); f.mesh.scale.set(1 + 0.2 * Math.random(), j * w, 1 + 0.2 * Math.random()); } }
		},
		dispose() { for (const o of owned) o.dispose(); },
	};
}
