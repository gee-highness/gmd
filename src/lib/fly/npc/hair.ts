// src/lib/fly/npc/hair.ts - real strand hair: thousands of thin tapered ribbons grown from the scalp, shaped by the style, swaying with the head.
// Each strand has a rest shape (grown in body space from a root on the scalp, wrapped round the skull and shoulders) and is simulated
// with verlet and shape matching: the root follows the head bone exactly, the tip lags and settles back, and segments keep their length.
// The strands share one mesh and one material (vertex colours carry the colour variation), so a head costs a single draw call.
import type * as T from 'three';
import { meshCollider } from './meshCollider';
import { hairline } from './outfit';

type Three = typeof import('three');
type V3 = [number, number, number];
export const STRAND_STYLES = ['pixie', 'bob', 'long', 'loose', 'wavy', 'curly', 'ponytail', 'braid', 'twin', 'bun', 'undercut', 'mohawk', 'bang'] as const;
export interface HairRig { tick(dt: number, t: number): void; dispose(): void }
export interface HairOpts { style: string; colour: string; head: ArrayLike<number>; /** the head's and the body's own surface, which the strands rest on and may not pass through */ headNrm: ArrayLike<number>; torso: ArrayLike<number>; torsoNrm: ArrayLike<number>; headBone: T.Bone; body: T.Group; /** 0…1: share of the full strand count */ detail: number; seed: number }

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const len = (a: V3) => Math.hypot(a[0], a[1], a[2]), norm = (a: V3): V3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mix = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
function rng(seed: number) { let a = seed >>> 0; return () => { let t = (a += 0x6d2b79f5); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const COL: [number, number, number, number, number, number][] = [[0, 1.33, -0.005, 0.185, 0.21, 0.145], [0, 1.47, -0.01, 0.215, 0.075, 0.13], [0, 1.1, -0.01, 0.16, 0.16, 0.13], [0, 0.95, -0.02, 0.185, 0.14, 0.16], [0, 1.53, -0.02, 0.075, 0.06, 0.08]];
interface Spec { count: number; nodes: number; width: number; tip: number /* tip stiffness: low = swings free */ }
const SPEC: Record<string, Spec> = {
	pixie: { count: 2800, nodes: 4, width: 0.0058, tip: 0.55 }, bob: { count: 2000, nodes: 10, width: 0.0042, tip: 0.05 }, long: { count: 1700, nodes: 18, width: 0.0042, tip: 0.012 }, loose: { count: 1700, nodes: 18, width: 0.0042, tip: 0.012 },
	wavy: { count: 1800, nodes: 18, width: 0.0042, tip: 0.012 }, curly: { count: 2200, nodes: 12, width: 0.0062, tip: 0.08 }, ponytail: { count: 1500, nodes: 16, width: 0.0042, tip: 0.012 }, braid: { count: 1500, nodes: 16, width: 0.0042, tip: 0.03 },
	twin: { count: 1500, nodes: 14, width: 0.0042, tip: 0.015 }, bun: { count: 2200, nodes: 10, width: 0.0042, tip: 0.5 }, undercut: { count: 2800, nodes: 5, width: 0.0056, tip: 0.5 }, mohawk: { count: 900, nodes: 4, width: 0.0045, tip: 0.5 },
	bang: { count: 1800, nodes: 14, width: 0.0042, tip: 0.02 },
};

export function buildHair(THREE: Three, o: HairOpts): HairRig | null {
	const spec = SPEC[o.style]; if (!spec) return null;
	const { head, headBone, body } = o, N = spec.nodes, rnd = rng(o.seed);
	// the skull: a centre and radii from the head vertices above the jaw
	const mn: V3 = [9, 9, 9], mx: V3 = [-9, -9, -9], scalp: V3[] = [];
	for (let i = 0; i < head.length; i += 3) {
		const x = head[i]!, y = head[i + 1]!, z = head[i + 2]!; if (y > 1.54) { for (let k = 0; k < 3; k++) { const v = [x, y, z][k]!; mn[k] = Math.min(mn[k]!, v); mx[k] = Math.max(mx[k]!, v); } }
		if (hairline(x, y, z) > 0) scalp.push([x, y, z]);
	}
	if (scalp.length < 20) return null;
	// collision is with the meshes themselves: the head (it turns with the head bone) and the shoulders, back and chest
	const skull = meshCollider(head, o.headNrm, 0.004, (_x, y) => y > 1.42), trunk = meshCollider(o.torso, o.torsoNrm, 0.012, (x, y) => y > 0.8 && y < 1.56 && Math.abs(x) < 0.26);
	const c: V3 = [(mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, (mn[2] + mx[2]) / 2], rad: V3 = [(mx[0] - mn[0]) / 2, (mx[1] - mn[1]) / 2, (mx[2] - mn[2]) / 2], R = (rad[0] + rad[2]) / 2;
	const push = (p: V3, cc: V3, r: V3, k: number): V3 => { const q: V3 = [(p[0] - cc[0]) / (r[0] * k), (p[1] - cc[1]) / (r[1] * k), (p[2] - cc[2]) / (r[2] * k)], n2 = q[0] * q[0] + q[1] * q[1] + q[2] * q[2]; return n2 < 1 ? [cc[0] + (p[0] - cc[0]) / Math.sqrt(n2), cc[1] + (p[1] - cc[1]) / Math.sqrt(n2), cc[2] + (p[2] - cc[2]) / Math.sqrt(n2)] : p; };
	const SH_C: V3 = [0, 1.37, -0.03], SH_R: V3 = [0.2, 0.1, 0.135], CH_C: V3 = [0, 1.2, -0.005], CH_R: V3 = [0.17, 0.26, 0.13];
	const collide = (p: V3) => push(push(push(p, c, rad, 1.07), SH_C, SH_R, 1.04), CH_C, CH_R, 1.04);
	// the face stays open: hair that would hang in front of it is parted to the side it is nearer to (a fringe may cover the forehead, not the eyes)
	const part = (p: number[] | Float32Array, i: number): boolean => {
		const dx = p[i]! - c[0], y = p[i + 1]!, half = rad[0] * 0.78, brow = c[1] + rad[1] * (o.style === 'bang' ? 0.02 : 0.3);
		if (p[i + 2]! < c[2] + rad[2] * 0.45 || y > brow || y < c[1] - rad[1] * 1.7 || Math.abs(dx) >= half) return false;
		p[i] = c[0] + (dx < 0 ? -half : half); return true;
	};
	const DOWN: V3 = [0, -1, 0], BACK: V3 = [0, 0, -1], UP: V3 = [0, 1, 0];
	const T_BACK: V3 = add(c, [0, 0.12 * R, -1.02 * R]), T_HIGH: V3 = add(c, [0, 0.62 * R, -0.82 * R]), T_BUN: V3 = add(c, [0, 1.0 * R, -0.5 * R]), T_BRAID: V3 = add(c, [0, -0.25 * R, -1.0 * R]);
	const tie = (side: number): V3 => add(c, [side * 0.95 * R, -0.1 * R, -0.45 * R]);

	/** grow a strand: leaves the scalp along the normal, then bends toward `target` as it goes; `wave` adds sideways motion */
	const grow = (p: V3, d: V3, length: number, target: (u: number) => V3, bend: (u: number) => number, wave = 0, turns = 3, ph = 0): V3[] => {
		const out: V3[] = [p]; let pos = p, dir = d, side: V3 = norm(cross(d, UP));
		for (let k = 1; k < N; k++) {
			const u = k / (N - 1); dir = norm(mix(d, target(u), bend(u))); if (wave) { side = norm(cross(dir, UP)); dir = norm(add(dir, mul(side, wave * Math.sin(u * turns * Math.PI * 2 + ph)))); }
			pos = collide(add(pos, mul(dir, length / (N - 1)))); out.push(pos);
		}
		return out;
	};
	/** a strand that goes from its root to a tie point, then hangs as a tail */
	const tail = (p: V3, d: V3, T: V3, tailLen: number, dir: V3, wave: number, join = 0.42, jitter = 0.012, extra?: (u: number, base: V3, axis: V3) => V3): V3[] => {
		const off: V3 = [(rnd() - 0.5) * jitter * 2, (rnd() - 0.5) * jitter * 2, (rnd() - 0.5) * jitter * 2], T2 = add(T, off), mid = add(mix(p, T2, 0.5), mul(d, 0.02)), out: V3[] = [];
		for (let k = 0; k < N; k++) {
			const u = k / (N - 1);
			if (u <= join) { const w = u / join, a = mix(p, mid, w), b = mix(mid, T2, w); out.push(collide(mix(a, b, w))); }
			else {
				const w = (u - join) / (1 - join), droop = norm(add(dir, mul(DOWN, 0.7 * w))), base = add(T2, mul(droop, tailLen * w * (1 - 0.1 * w)));
				const side = norm(cross(droop, UP)); out.push(collide(extra ? extra(w, base, droop) : add(base, mul(side, wave * Math.sin(w * 9 + off[0] * 90) * w * 0.02))));
			}
		}
		return out;
	};

	const strands: V3[][] = [], lens: number[] = [];
	const want = Math.max(40, Math.round(spec.count * Math.min(1, Math.max(0.1, o.detail)))), tries = want * 3;
	for (let n = 0; n < tries && strands.length < want; n++) {
		const v = scalp[Math.floor(rnd() * scalp.length)]!, j: V3 = [v[0] + (rnd() - 0.5) * 0.008, v[1] + (rnd() - 0.5) * 0.008, v[2] + (rnd() - 0.5) * 0.008];
		const q: V3 = [(j[0] - c[0]) / rad[0], (j[1] - c[1]) / rad[1], (j[2] - c[2]) / rad[2]], ql = len(q) || 1, p: V3 = [c[0] + (q[0] / ql) * rad[0] * 1.012, c[1] + (q[1] / ql) * rad[1] * 1.012, c[2] + (q[2] / ql) * rad[2] * 1.012];
		const d = norm([(p[0] - c[0]) / (rad[0] * rad[0]), (p[1] - c[1]) / (rad[1] * rad[1]), (p[2] - c[2]) / (rad[2] * rad[2])]), sx = Math.sign(p[0]) || 1, front = smooth(0.2, 0.9, (p[2] - c[2]) / R), topness = smooth(0.2, 0.9, (p[1] - c[1]) / rad[1]), r1 = rnd();
		let path: V3[] | null = null;
		const hang = (L: number, drift = 0.18): V3[] => grow(p, d, L * (0.9 + r1 * 0.2), () => norm(add(add(mul(DOWN, 1), mul(BACK, drift * (1 - front))), [sx * 0.22 * front, 0, 0])), (u) => smooth(0, 0.34, u) * 0.96);
		switch (o.style) {
			case 'long': case 'loose': path = hang(o.style === 'long' ? 0.46 : 0.4); break;
			case 'wavy': path = grow(p, d, 0.44 * (0.9 + r1 * 0.2), () => norm(add(mul(DOWN, 1), mul(BACK, 0.12 * (1 - front)))), (u) => smooth(0, 0.3, u) * 0.94, 0.55, 3.2, r1 * 6); break;
			case 'bang': path = front > 0.5 && topness > 0.4 ? grow(p, d, 0.13 * (0.9 + r1 * 0.2), () => norm([sx * 0.5, -0.85, 0.35]), (u) => smooth(0, 0.3, u) * 0.9) : hang(0.43); break;
			case 'bob': path = grow(p, d, 0.15 * (0.9 + r1 * 0.2), (u) => norm(add(add(mul(DOWN, 1), mul(BACK, 0.1 * (1 - front))), mul(norm(sub(c, p)), 0.9 * smooth(0.55, 1, u)))), (u) => smooth(0, 0.3, u) * 0.96); break;
			case 'pixie': path = grow(p, d, 0.06 * (0.8 + r1 * 0.4), () => norm([sx * 0.3 * front, -0.25, 0.55 * front - 0.25]), (u) => smooth(0, 0.6, u) * 0.7); break;
			case 'curly': { const a = grow(p, d, 0.11 * (0.8 + r1 * 0.4), () => norm(add(mul(d, 0.45), mul(DOWN, 0.9))), (u) => 0.25 + u * 0.7), ph = r1 * 6.28, R2 = 0.014 + r1 * 0.008; path = a.map((pt, k) => { const u = k / (N - 1), th = u * Math.PI * 2 * 3.5 + ph, s2 = norm(cross(d, UP)), up2 = norm(cross(s2, d)); return collide(add(pt, add(mul(s2, Math.cos(th) * R2 * Math.min(1, u * 3)), mul(up2, Math.sin(th) * R2 * Math.min(1, u * 3))))); }); break; }
			case 'ponytail': path = topness > 0.15 || Math.abs(p[0] - c[0]) < 0.06 || p[2] < c[2] ? tail(p, d, T_HIGH, 0.34 * (0.92 + r1 * 0.16), norm([0, -0.25, -1]), 1) : null; break;
			case 'twin': path = tail(p, d, tie(sx), 0.3 * (0.92 + r1 * 0.16), norm([sx * 0.6, -0.4, -0.5]), 1, 0.42, 0.01); break;
			case 'braid': { const g = n % 3, ph = (g / 3) * Math.PI * 2, ax = 0.46 * (0.97 + r1 * 0.06); path = tail(p, d, T_BRAID, ax, norm([0, -0.45, -0.9]), 0, 0.3, 0.004, (w, base, axis) => { const s2 = norm(cross(axis, [1, 0, 0])), u2 = norm(cross(s2, axis)), th = w * Math.PI * 2 * 7 + ph, a = 0.019 * Math.min(1, w * 6) * (1 - 0.4 * w); return add(base, add(mul(s2, Math.cos(th) * a), mul(u2, Math.sin(th) * a))); }); break; }
			case 'bun': path = tail(p, d, T_BUN, 0.0, norm([0, 0.4, -1]), 0, 0.45, 0.01, (w, base) => { const th = w * Math.PI * 2 * 3 + r1 * 6, ph = 0.25 + w * 2.6; return add(T_BUN, [Math.sin(ph) * Math.cos(th) * 0.04, Math.cos(ph) * 0.04, Math.sin(ph) * Math.sin(th) * 0.04 - 0.005 * 0 * base[0]]); }); break;
			case 'undercut': path = topness > 0.55 ? grow(p, d, 0.13 * (0.9 + r1 * 0.2), () => norm([0, 0.15, -1]), (u) => smooth(0, 0.35, u) * 0.85) : (p[1] < c[1] + rad[1] * 0.5 ? grow(p, d, 0.012, () => d, () => 0) : null); break;
			case 'mohawk': path = Math.abs(p[0] - c[0]) < 0.013 && topness > 0.25 ? grow(p, d, 0.085 * (0.8 + r1 * 0.4), () => norm([0, 1, -0.25]), (u) => smooth(0, 0.5, u) * 0.85) : null; break;
		}
		if (path) { strands.push(path); lens.push(0); }
	}
	if (!strands.length) return null;
	const S = strands.length, per = N * 2;
	// rest shapes in the head bone's frame, so the root follows the head exactly
	body.updateMatrixWorld(true); headBone.updateMatrixWorld(true);
	const toHead = headBone.matrixWorld.clone().invert().multiply(body.matrixWorld), restL = new Float32Array(S * N * 3), seg = new Float32Array(S * N), tmp = new THREE.Vector3();
	for (let s = 0; s < S; s++) for (let k = 0; k < N; k++) {
		const p = strands[s]![k]!;
		if (k) { const d = push(p, c, rad, 0.9); p[0] = d[0]; p[1] = d[1]; p[2] = d[2]; trunk.push(p, 0); skull.push(p, 0); part(p, 0); } // the rest shape must sit outside the body too, or it fights the collision and the tips jitter
		tmp.set(p[0], p[1], p[2]).applyMatrix4(toHead).toArray(restL, (s * N + k) * 3);
		if (k) seg[s * N + k] = len(sub(p, strands[s]![k - 1]!));
	}
	const stiff = new Float32Array(N); for (let k = 0; k < N; k++) stiff[k] = k === 0 ? 1 : spec.tip + (1 - spec.tip) * Math.exp(-k * (spec.tip > 0.3 ? 0.35 : 0.9)); // held near the root, free further out so gravity decides the fall
	const col = new Float32Array(S * per * 3), base = new THREE.Color(o.colour), shade = new THREE.Color();
	for (let s = 0; s < S; s++) {
		const k0 = 0.72 + rnd() * 0.55 + (rnd() < 0.06 ? 0.3 : 0);
		for (let k = 0; k < N; k++) { const u = k / (N - 1), f = k0 * (k === 0 ? 0.5 : k === 1 ? 0.75 : 1) * (1 + 0.12 * u); shade.copy(base).multiplyScalar(f); for (let h = 0; h < 2; h++) shade.toArray(col, ((s * N + k) * 2 + h) * 3); }
	}
	const idx: number[] = [];
	for (let s = 0; s < S; s++) for (let k = 0; k < N - 1; k++) { const a = (s * N + k) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
	const geo = new THREE.BufferGeometry(), posA = new Float32Array(S * per * 3), nrmA = new Float32Array(S * per * 3);
	geo.setAttribute('position', new THREE.BufferAttribute(posA, 3).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('normal', new THREE.BufferAttribute(nrmA, 3).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
	geo.setIndex(idx); geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(c[0], c[1] - 0.2, c[2]), 0.8);
	const mat = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.58, metalness: 0, sheen: 0.5, sheenRoughness: 0.5, sheenColor: base.clone().multiplyScalar(2.4), side: THREE.DoubleSide });
	const mesh = new THREE.Mesh(geo, mat); mesh.name = 'hair'; mesh.frustumCulled = false; body.add(mesh);

	const cur = new Float32Array(S * N * 3), prev = new Float32Array(S * N * 3), target = new Float32Array(S * N * 3), HM = new THREE.Matrix4(), cHead = new THREE.Vector3(), cc = new THREE.Vector3(c[0], c[1], c[2]).applyMatrix4(toHead);
	let first = true, wind = 0;
	const widths = new Float32Array(N); for (let k = 0; k < N; k++) widths[k] = spec.width * (0.3 + 2.5 * (1 - k / (N - 1)) ** 2.2); // wide at the root so the scalp is covered without any cap mesh
	const toRest = new THREE.Matrix4(), fromRest = new THREE.Matrix4(), node = new THREE.Vector3(), q: number[] = [0, 0, 0];
	return {
		tick(dt, t) {
			dt = Math.min(0.1, Math.max(0.001, dt)); headBone.updateMatrixWorld(true); HM.copy(body.matrixWorld).invert().multiply(headBone.matrixWorld);
			fromRest.copy(HM).multiply(toHead); toRest.copy(fromRest).invert(); // where the head has moved to, as a rigid move of its rest pose
			cHead.copy(cc).applyMatrix4(HM); wind = Math.sin(t * 0.7) * 0.5 + Math.sin(t * 1.9) * 0.3;
			// small fixed steps: one big step at a low frame rate would throw the strands about
			const steps = Math.min(5, Math.max(1, Math.ceil(dt * 60 - 0.2))), h = dt / steps, g = 9.8 * h * h, damp = Math.pow(0.015, h), fr = h * 60;
			for (let st = 0; st < steps; st++) {
			for (let s = 0; s < S; s++) {
				for (let k = 0; k < N; k++) { const i = (s * N + k) * 3; tmp.set(restL[i]!, restL[i + 1]!, restL[i + 2]!).applyMatrix4(HM); target[i] = tmp.x; target[i + 1] = tmp.y; target[i + 2] = tmp.z; }
				for (let k = 0; k < N; k++) {
					const i = (s * N + k) * 3;
					if (first || k === 0) { cur[i] = prev[i] = target[i]!; cur[i + 1] = prev[i + 1] = target[i + 1]!; cur[i + 2] = prev[i + 2] = target[i + 2]!; continue; }
					for (let a = 0; a < 3; a++) { const lim = seg[s * N + k]! * 0.5, v = Math.max(-lim, Math.min(lim, (cur[i + a]! - prev[i + a]!) * damp)) + (a === 1 ? -g : 0); prev[i + a] = cur[i + a]!; cur[i + a] = cur[i + a]! + v; cur[i + a] = cur[i + a]! + (target[i + a]! - cur[i + a]!) * (1 - Math.pow(1 - stiff[k]!, fr)); }
					// keep the segment length
					const j = i - 3, dx = cur[i]! - cur[j]!, dy = cur[i + 1]! - cur[j + 1]!, dz = cur[i + 2]! - cur[j + 2]!, l = Math.hypot(dx, dy, dz) || 1, f = seg[s * N + k]! / l;
					cur[i] = cur[j]! + dx * f; cur[i + 1] = cur[j + 1]! + dy * f; cur[i + 2] = cur[j + 2]! + dz * f;
					// stay out of the body (body space) and out of the head (asked in the head's own rest pose, as the head turns)
					if (trunk.push(cur, i)) { prev[i] = cur[i]!; prev[i + 1] = cur[i + 1]!; prev[i + 2] = cur[i + 2]!; } // touching: lose the speed, so it settles instead of bouncing
					node.set(cur[i]!, cur[i + 1]!, cur[i + 2]!).applyMatrix4(toRest).toArray(q);
					// a strand that got deep inside (further than the surface search reaches) would come out through the face: a core inside the skull stops that
					const core = push([q[0]!, q[1]!, q[2]!], c, rad, 0.9), deep = core[0] !== q[0] || core[1] !== q[1] || core[2] !== q[2]; q[0] = core[0]; q[1] = core[1]; q[2] = core[2];
					const moved = skull.push(q, 0), parted = part(q, 0);
					if (moved || parted || deep) { node.fromArray(q).applyMatrix4(fromRest); cur[i] = prev[i] = node.x; cur[i + 1] = prev[i + 1] = node.y; cur[i + 2] = prev[i + 2] = node.z; }
				}
				}
				first = false;
			}
			for (let s = 0; s < S; s++) {
				// ribbons: each node gets a left and a right vertex, turned to face away from the head
				for (let k = 0; k < N; k++) {
					const i = (s * N + k) * 3, a = Math.max(0, k - 1) * 3 + s * N * 3, b = Math.min(N - 1, k + 1) * 3 + s * N * 3;
					let tx = cur[b]! - cur[a]!, ty = cur[b + 1]! - cur[a + 1]!, tz = cur[b + 2]! - cur[a + 2]!; const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
					let ox = cur[i]! - cHead.x, oy = cur[i + 1]! - cHead.y, oz = cur[i + 2]! - cHead.z; const ol = Math.hypot(ox, oy, oz) || 1; ox /= ol; oy /= ol; oz /= ol;
					let sx2 = ty * oz - tz * oy, sy = tz * ox - tx * oz, sz = tx * oy - ty * ox; const sl = Math.hypot(sx2, sy, sz) || 1; sx2 /= sl; sy /= sl; sz /= sl;
					const w = widths[k]!, o2 = ((s * N + k) * 2) * 3;
					posA[o2] = cur[i]! - sx2 * w; posA[o2 + 1] = cur[i + 1]! - sy * w; posA[o2 + 2] = cur[i + 2]! - sz * w; posA[o2 + 3] = cur[i]! + sx2 * w; posA[o2 + 4] = cur[i + 1]! + sy * w; posA[o2 + 5] = cur[i + 2]! + sz * w;
					for (let h = 0; h < 2; h++) { nrmA[o2 + h * 3] = ox; nrmA[o2 + h * 3 + 1] = oy; nrmA[o2 + h * 3 + 2] = oz; }
				}
			}
			geo.attributes.position!.needsUpdate = true; geo.attributes.normal!.needsUpdate = true;
		},
		dispose() { mesh.removeFromParent(); geo.dispose(); mat.dispose(); },
	};
}
