// src/lib/fly/npc/garments.ts - casual clothes for every body: shells cut from the body surface, flared skirts and coats lofted from the hips, all with cloth physics for the loose parts.
// Tight parts follow the skeleton on the GPU. Loose parts (hems, cuffs, skirts, coats) are particles: verlet motion, edge-length constraints, a pull back to where the skeleton wants them,
// collision with capsules along the body's bones, and a share of the character's own movement left behind (inertia).
import type * as T from 'three';
import type { Look } from './look';

type Three = typeof import('three');

export const TOPS = [['none', 'None'], ['romper', 'Ribbed playsuit']] as const;
export const OUTERS = [['none', 'None']] as const;
export const BOTTOMS = [['none', 'None']] as const;
export const FABRICS = [['rib', 'Ribbed knit']] as const;
export interface Garments { top: (typeof TOPS)[number][0]; outer: (typeof OUTERS)[number][0]; bottom: (typeof BOTTOMS)[number][0]; topColour: string; outerColour: string; bottomColour: string; trim: string; fabric: (typeof FABRICS)[number][0] }
/** The one piece of casual clothing for now: a fitted ribbed playsuit, scoop neck, thin straps, bike-short legs. Black with white trim by default. */
export const defaultGarments = (): Garments => ({ top: 'none', outer: 'none', bottom: 'none', topColour: '#15161a', outerColour: '#2e4668', bottomColour: '#2e4668', trim: '#f4f1ea', fabric: 'rib' });
export const dressed = (g: Garments) => g.top !== 'none';

const sm = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** A piece cut from the body surface: margin > 0 inside the garment (metres to the nearest cut), free 0…1 how loose the cloth hangs there. */
interface Shell { margin: (x: number, y: number, z: number) => number; off: number; free: (x: number, y: number, z: number) => number; flare?: (x: number, y: number, z: number) => number; slot: 'top' | 'outer' | 'bottom'; /** 1 where the trim colour is used */ zone?: (x: number, y: number, z: number, m: number) => number; subdivide: number; stretch: number }
interface Loft { yTop: number; yHem: number; flare: number; off: number; slot: 'top' | 'outer' | 'bottom'; slit?: boolean }

// the playsuit: a scoop neckline (front low, back lower), two thin straps over the shoulders, armholes at the sides, and legs to the upper thigh
const neckY = (ax: number, z: number) => (z > 0 ? 1.345 + 5.2 * ax * ax : 1.3 + 4.6 * ax * ax);
const STRAP_X = 0.064, STRAP_W = 0.0085, HEM = 0.76;
function shells(g: Garments): { shells: Shell[]; lofts: Loft[] } {
	if (g.top !== 'romper') return { shells: [], lofts: [] };
	return { lofts: [], shells: [{
		slot: 'top', off: 0.0035, subdivide: 2, stretch: 0.0,
		margin: (x, y, z) => {
			const ax = Math.abs(x); if (y > 1.5 || y < HEM || (ax > 0.19 && y > 1.0)) return -1;
			const ny = neckY(ax, z);
			if (y > ny) return ax > STRAP_X - STRAP_W && ax < STRAP_X + STRAP_W && y < 1.468 ? Math.min(STRAP_W - Math.abs(ax - STRAP_X), 1.468 - y) : -1;   // above the neckline only the straps remain
			if (y > 1.0 && ax > 0.158) return -1;                                                                                                                  // the armhole
			return Math.min(ny - y + 0.012, y - HEM, y > 1.0 ? 0.158 - ax + 0.01 : 1);
		},
		zone: (x, y, z, m) => { const ax = Math.abs(x), ny = neckY(ax, z); return y > ny - 0.004 || ny - y < 0.011 || (y > 1.0 && 0.158 - ax < 0.0075) ? 1 : 0; },
		free: (x, y, z) => {
			const ax = Math.abs(x), ny = neckY(ax, z);
			if (y > ny - 0.01) return 0.04;                                                              // straps and the neckline edge: nearly pinned
			const bust = sm(0.1, 0.02, ax) * sm(1.2, 1.26, y) * sm(1.4, 1.32, y) * sm(0.0, 0.04, z) * 0.62;
			const seat = z < -0.03 && y < 1.02 && y > 0.82 ? 0.5 : 0, belly = y > 1.03 && y < 1.2 ? 0.2 : 0, thigh = y < 0.95 ? 0.34 : 0, hem = 0.25 * (1 - sm(0, 0.05, y - HEM));
			return Math.min(1, Math.max(0.1, bust * 0.5, seat * 0.5, belly * 0.4, thigh * 0.45) + hem * 0.5);   // stiff, elastic knit: it springs back, it does not flap
		},
	}] };
}

export interface GarmentCtx {
	THREE: Three; look: Look; body: T.Group; skeleton: T.Skeleton; bones: T.Bone[]; own: <X extends { dispose: () => void }>(x: X) => X;
	/** the unsliced suit surface in the shape of this Look (rest pose) */ pos: Float32Array; nrm: Float32Array; idx: Uint16Array; si: Uint8Array; sw: Uint8Array; boneNames: string[];
	/** the fabric's PBR maps */ fabric: { albedo: T.Texture; normal: T.Texture; orm: T.Texture } | null;
	/** simulate the loose parts (the player and the customiser; crowds just follow the skeleton) */ cloth: boolean;
	/** pushes everything outward (a body in plates is thicker) */ extra: number;
}
export interface GarmentRig { tick: (dt: number) => void; dispose: () => void }

const CAPS: [string, string, number][] = [['L_Thigh', 'L_Calf', 0.095], ['R_Thigh', 'R_Calf', 0.095], ['L_Calf', 'L_Foot', 0.06], ['R_Calf', 'R_Foot', 0.06], ['Pelvis', 'Spine01', 0.145], ['Spine01', 'Spine02', 0.14], ['Spine02', 'Neck', 0.125], ['L_Upperarm', 'L_Forearm', 0.052], ['R_Upperarm', 'R_Forearm', 0.052], ['L_Forearm', 'L_Hand', 0.042], ['R_Forearm', 'R_Hand', 0.042]];

interface Piece { pos: number[]; nrm: number[]; col: number[]; uv: number[]; si: number[]; sw: number[]; free: number[]; idx: number[]; off: number }

/** One round of midpoint subdivision: edges half as long, so the cut edges of a garment are twice as clean. */
function subdivide(pos: Float32Array, nrm: Float32Array, si: Uint8Array, sw: Uint8Array, idx: ArrayLike<number>) {
	const n0 = pos.length / 3, mid = new Map<number, number>(), P = Array.from(pos), N = Array.from(nrm), SI = Array.from(si), SW = Array.from(sw), I: number[] = [];
	const m = (a: number, b: number) => {
		const k = Math.min(a, b) * n0 + Math.max(a, b); let v = mid.get(k); if (v !== undefined) return v;
		v = P.length / 3; mid.set(k, v);
		P.push((P[a * 3] + P[b * 3]) / 2, (P[a * 3 + 1] + P[b * 3 + 1]) / 2, (P[a * 3 + 2] + P[b * 3 + 2]) / 2);
		const nx = N[a * 3] + N[b * 3], ny = N[a * 3 + 1] + N[b * 3 + 1], nz = N[a * 3 + 2] + N[b * 3 + 2], l = Math.hypot(nx, ny, nz) || 1; N.push(nx / l, ny / l, nz / l);
		const w: Record<number, number> = {}; for (const [vv, f] of [[a, 0.5], [b, 0.5]] as const) for (let q = 0; q < 4; q++) { const bi = si[vv * 4 + q], ww = sw[vv * 4 + q] * f; if (ww) w[bi] = (w[bi] ?? 0) + ww; }
		const top = Object.entries(w).sort((x, y) => y[1] - x[1]).slice(0, 4), sum = top.reduce((s, x) => s + x[1], 0) || 1;
		for (let q = 0; q < 4; q++) { SI.push(top[q] ? Number(top[q][0]) : 0); SW.push(top[q] ? Math.round((top[q][1] / sum) * 255) : 0); }
		return v;
	};
	for (let t = 0; t < idx.length; t += 3) { const a = idx[t], b = idx[t + 1], d = idx[t + 2], ab = m(a, b), bc = m(b, d), ca = m(d, a); I.push(a, ab, ca, ab, b, bc, ca, bc, d, ab, bc, ca); }
	return { pos: Float32Array.from(P), nrm: Float32Array.from(N), si: Uint8Array.from(SI), sw: Uint8Array.from(SW), idx: Uint32Array.from(I) };
}

export function buildGarments(c0: GarmentCtx): GarmentRig | null {
	const c = (globalThis as { __noCloth?: boolean }).__noCloth ? { ...c0, cloth: false } : c0, { THREE, look, body } = c, g = look.garments;
	if (!dressed(g)) return null;
	const spec = shells(g), colour = { top: new THREE.Color(g.topColour), outer: new THREE.Color(g.outerColour), bottom: new THREE.Color(g.bottomColour) }, trim = new THREE.Color(g.trim);
	const pieces: Piece[] = [], nameIdx = (n: string) => c.boneNames.indexOf(`CC_Base_${n}`);
	const mk = (): Piece => ({ pos: [], nrm: [], col: [], uv: [], si: [], sw: [], free: [], idx: [], off: 0 });
	const uvOf = (p: number[], n: number[]) => { const ax = Math.abs(n[0]) > Math.abs(n[1]) && Math.abs(n[0]) > Math.abs(n[2]) ? 0 : Math.abs(n[1]) > Math.abs(n[2]) ? 1 : 2; return [(ax === 0 ? p[2] : p[0]) / 0.3, (ax === 1 ? p[2] : p[1]) / 0.3]; };
	const sub1 = subdivide(c.pos, c.nrm, c.si, c.sw, c.idx), sub = c.cloth ? sub1 : subdivide(sub1.pos, sub1.nrm, sub1.si, sub1.sw, sub1.idx), P = sub.pos, N = sub.nrm, I = sub.idx, nv = P.length / 3, SIs = sub.si, SWs = sub.sw;

	// ---- shells
	for (const s of spec.shells) {
		const pc = mk(); pc.off = s.off + c.extra; const col = colour[s.slot];
		const keep: Record<number, number> = {};
		const idxs: number[] = [];
		for (let t = 0; t < I.length; t += 3) {
			const a = I[t], b = I[t + 1], d = I[t + 2];
			const cx = (P[a * 3] + P[b * 3] + P[d * 3]) / 3, cy = (P[a * 3 + 1] + P[b * 3 + 1] + P[d * 3 + 1]) / 3, cz = (P[a * 3 + 2] + P[b * 3 + 2] + P[d * 3 + 2]) / 3;
			const m = s.margin(cx, cy, cz); if (m <= 0) continue;
			const hem = s.zone ? s.zone(cx, cy, cz, m) > 0 : m < 0.02;
			for (const v of [a, b, d]) {
				const key = v * 2 + (hem ? 1 : 0);
				if (keep[key] === undefined) {
					keep[key] = pc.pos.length / 3;
					const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2], nx = N[v * 3], ny = N[v * 3 + 1], nz = N[v * 3 + 2], o = pc.off + (s.flare ? s.flare(x, y, z) : 0);
					pc.pos.push(x + nx * o, y + ny * o, z + nz * o); pc.nrm.push(nx, ny, nz);
					const cc = hem ? (s.zone ? trim : trim.clone().lerp(col, 0.35)) : col; pc.col.push(cc.r, cc.g, cc.b);
					const uv = uvOf([x, y, z], [nx, ny, nz]); pc.uv.push(uv[0], uv[1]);
					const wsum = SWs[v * 4] + SWs[v * 4 + 1] + SWs[v * 4 + 2] + SWs[v * 4 + 3] || 255; // weights must add up to exactly one, or the cloth drifts toward the root
					for (let k = 0; k < 4; k++) { pc.si.push(SIs[v * 4 + k]); pc.sw.push(SWs[v * 4 + k] / wsum); }
					pc.free.push(s.free(x, y, z));
				}
				idxs.push(keep[key]);
			}
		}
		pc.idx = idxs; if (idxs.length) pieces.push(pc);
	}

	// ---- lofted skirts and coat skirts: ellipse rings from the hips down, skinned to the pelvis and thighs
	const hipBox = (y: number) => { let ax = 0.13, bz = 0.1, zc = 0; let zmin = 9, zmax = -9;
		for (let v = 0; v < nv; v++) { if (Math.abs(P[v * 3 + 1] - y) > 0.02 || Math.abs(P[v * 3]) > 0.3) continue; ax = Math.max(ax, Math.abs(P[v * 3])); zmin = Math.min(zmin, P[v * 3 + 2]); zmax = Math.max(zmax, P[v * 3 + 2]); }
		if (zmax > zmin) { bz = (zmax - zmin) / 2; zc = (zmax + zmin) / 2; } return { ax, bz, zc }; };
	for (const l of spec.lofts) {
		const pc = mk(); pc.off = 0; const col = colour[l.slot], rows = 16, seg = 44, hip = hipBox(0.92), pel = nameIdx('Pelvis'), tl = nameIdx('L_Thigh'), tr = nameIdx('R_Thigh');
		for (let r = 0; r <= rows; r++) {
			const f = r / rows, y = l.yTop + (l.yHem - l.yTop) * f, drop = l.yTop - y;
			const ax = hip.ax + l.off + c.extra + l.flare * drop, bz = hip.bz + l.off + c.extra + l.flare * drop * 0.8;
			for (let s = 0; s < seg; s++) {
				const a = (s / seg) * Math.PI * 2, x = Math.sin(a) * ax, z = hip.zc + Math.cos(a) * bz, nx = Math.sin(a), nz = Math.cos(a) * 0.9;
				const nl = Math.hypot(nx, nz) || 1; pc.pos.push(x, y, z); pc.nrm.push(nx / nl, 0, nz / nl);
				const cc = r >= rows - 1 ? trim.clone().lerp(col, 0.4) : col; pc.col.push(cc.r, cc.g, cc.b);
				const u = (a / (Math.PI * 2)) * 2 * Math.PI * ax / 0.3; pc.uv.push(u, y / 0.3);
				const toThigh = sm(0.04, 0.3, drop), leg = x >= 0 ? tl : tr;
				pc.si.push(pel, leg, 0, 0); pc.sw.push(1 - toThigh, toThigh, 0, 0);
				pc.free.push(Math.min(1, sm(0.03, 0.2, drop) * 0.95));
			}
		}
		for (let r = 0; r < rows; r++) for (let s = 0; s < seg; s++) { const a = r * seg + s, b = r * seg + (s + 1) % seg, d = (r + 1) * seg + s, e = (r + 1) * seg + (s + 1) % seg; pc.idx.push(a, d, b, b, d, e); }
		pieces.push(pc);
	}
	if (!pieces.length) return null;

	// ---- meshes: the tight triangles are skinned on the GPU, the loose ones are cloth
	const fab = c.fabric, mat = (): T.MeshStandardMaterial => c.own(new THREE.MeshStandardMaterial({ vertexColors: true, map: fab?.albedo, normalMap: fab?.normal, aoMap: fab?.orm, roughnessMap: fab?.orm, roughness: fab ? 1 : 0.85, metalness: 0, side: THREE.DoubleSide }));
	const matFor = new Map<string, T.MeshStandardMaterial>(); const mm = (k: string) => { let m = matFor.get(k); if (!m) { m = mat(); matFor.set(k, m); } return m; };
	const probes: T.SkinnedMesh[] = [], loose: { mesh: T.Mesh; probe: T.SkinnedMesh; n: number; free: Float32Array; P: Float32Array; Q: Float32Array; Tg: Float32Array; rest: Float32Array; edges: Uint32Array; len: Float32Array; pos: T.BufferAttribute }[] = [];
	const bufGeo = (pc: Piece, tris: number[], remapOnly: boolean) => {
		const used = new Map<number, number>(); const ix: number[] = []; const sel: number[] = [];
		for (const v of tris) { if (!used.has(v)) { used.set(v, sel.length); sel.push(v); } ix.push(used.get(v)!); }
		const g2 = c.own(new THREE.BufferGeometry()), f3 = (a: number[], k: number) => { const o = new Float32Array(sel.length * k); sel.forEach((v, i) => { for (let q = 0; q < k; q++) o[i * k + q] = a[v * k + q]; }); return o; };
		g2.setAttribute('position', new THREE.BufferAttribute(f3(pc.pos, 3), 3)); g2.setAttribute('normal', new THREE.BufferAttribute(f3(pc.nrm, 3), 3)); g2.setAttribute('color', new THREE.BufferAttribute(f3(pc.col, 3), 3)); g2.setAttribute('uv', new THREE.BufferAttribute(f3(pc.uv, 2), 2));
		const si = new Uint16Array(sel.length * 4); sel.forEach((v, i) => { for (let q = 0; q < 4; q++) si[i * 4 + q] = pc.si[v * 4 + q]; });
		g2.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g2.setAttribute('skinWeight', new THREE.BufferAttribute(f3(pc.sw, 4), 4));
		g2.setIndex(ix); void remapOnly; return { g2, sel };
	};
	pieces.forEach((pc, pi) => {
		const tight: number[] = [], loosT: number[] = [];
		for (let t = 0; t < pc.idx.length; t += 3) { const a = pc.idx[t], b = pc.idx[t + 1], d = pc.idx[t + 2], f = Math.max(pc.free[a], pc.free[b], pc.free[d]); (c.cloth && f > 0.03 ? loosT : tight).push(a, b, d); }
		if (tight.length) { const { g2 } = bufGeo(pc, tight, true), m = new THREE.SkinnedMesh(g2, mm('g' + pi)); m.name = 'garment'; m.frustumCulled = false; body.add(m); m.bind(c.skeleton, new THREE.Matrix4()); }
		if (loosT.length) {
			const { g2, sel } = bufGeo(pc, loosT, false), n = sel.length, free = new Float32Array(n); sel.forEach((v, i) => { free[i] = pc.free[v]; });
			const probe = new THREE.SkinnedMesh(g2, new THREE.MeshBasicMaterial()); probe.visible = false; body.add(probe); probe.bind(c.skeleton, new THREE.Matrix4()); probes.push(probe);
			const visGeo = c.own(new THREE.BufferGeometry()); for (const k of ['position', 'normal', 'color', 'uv']) visGeo.setAttribute(k, g2.getAttribute(k).clone()); visGeo.setIndex(g2.getIndex()!.clone());
			const pos = visGeo.getAttribute('position') as T.BufferAttribute; pos.setUsage(THREE.DynamicDrawUsage);
			const mesh = new THREE.Mesh(visGeo, mm('g' + pi)); mesh.name = 'garment-cloth'; mesh.frustumCulled = false; body.add(mesh);
			const ix = g2.getIndex()!.array as ArrayLike<number>, seen = new Set<number>(), ed: number[] = [];
			for (let t = 0; t < ix.length; t += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const u = ix[t + a], v = ix[t + b], k = Math.min(u, v) * n + Math.max(u, v); if (!seen.has(k)) { seen.add(k); ed.push(u, v); } }
			const rest = Float32Array.from(pos.array as Float32Array), len = new Float32Array(ed.length / 2);
			for (let e = 0; e < len.length; e++) { const u = ed[e * 2], v = ed[e * 2 + 1]; len[e] = Math.hypot(rest[u * 3] - rest[v * 3], rest[u * 3 + 1] - rest[v * 3 + 1], rest[u * 3 + 2] - rest[v * 3 + 2]); }
			loose.push({ mesh, probe, n, free, P: Float32Array.from(rest), Q: Float32Array.from(rest), Tg: Float32Array.from(rest), rest, edges: Uint32Array.from(ed), len, pos });
		}
	});
	if (!loose.length) return { tick: () => {}, dispose: () => {} };
	(globalThis as { __garm?: unknown }).__garm = loose;

	// ---- the simulation
	const caps = CAPS.map(([a, b, r]) => ({ a: c.bones.find((x) => x.name === `CC_Base_${a}`), b: c.bones.find((x) => x.name === `CC_Base_${b}`), r })).filter((x) => x.a && x.b) as { a: T.Bone; b: T.Bone; r: number }[];
	const A = new THREE.Vector3(), B = new THREE.Vector3(), V = new THREE.Vector3(), prevOrigin = new THREE.Vector3(), origin = new THREE.Vector3(), inv = new THREE.Quaternion(), delta = new THREE.Vector3();
	const capPts = caps.map(() => ({ a: new THREE.Vector3(), b: new THREE.Vector3() })); let have = false, clock = 0;
	const tick = (dt: number) => {
		if (!(dt > 0)) return; dt = Math.min(dt, 1 / 20); body.updateWorldMatrix(true, false);
		caps.forEach((cp, i) => { cp.a.getWorldPosition(A); cp.b.getWorldPosition(B); capPts[i].a.copy(body.worldToLocal(A)); capPts[i].b.copy(body.worldToLocal(B)); });
		body.getWorldPosition(origin); delta.set(0, 0, 0);
		if (have) { delta.copy(origin).sub(prevOrigin); body.getWorldQuaternion(inv).invert(); delta.applyQuaternion(inv).divideScalar(body.getWorldScale(V).y || 1); } prevOrigin.copy(origin); have = true;
		if (delta.lengthSq() > 4) delta.set(0, 0, 0);            // a jump (teleport): do not whip the cloth
		const grav = 9.8 / (body.getWorldScale(V).y || 1), steps = 2, h = dt / steps; clock += dt;
		for (const L of loose) {
			const { n, free, P, Q, Tg, edges, len, pos } = L;
			for (let i = 0; i < n; i++) { V.set(L.rest[i * 3], L.rest[i * 3 + 1], L.rest[i * 3 + 2]); L.probe.applyBoneTransform(i, V); Tg[i * 3] = V.x; Tg[i * 3 + 1] = V.y; Tg[i * 3 + 2] = V.z; }
			for (let i = 0; i < n * 3; i += 3) { P[i] -= delta.x; P[i + 1] -= delta.y; P[i + 2] -= delta.z; Q[i] -= delta.x; Q[i + 1] -= delta.y; Q[i + 2] -= delta.z; }
			for (let s = 0; s < steps; s++) {
				for (let i = 0; i < n; i++) {
					const f = free[i], k = i * 3, pull = 0.16 + 0.6 * (1 - f) * (1 - f), damp = 0.962;
					for (let q = 0; q < 3; q++) { const p = P[k + q], v = (p - Q[k + q]) * damp; Q[k + q] = p; P[k + q] = p + v + (q === 1 ? -grav * h * h * f : 0); P[k + q] += (Tg[k + q] - P[k + q]) * pull; }
				}
				for (let it = 0; it < 2; it++) for (let e = 0; e < len.length; e++) {
					const u = edges[e * 2] * 3, v = edges[e * 2 + 1] * 3, fu = free[edges[e * 2]], fv = free[edges[e * 2 + 1]], w = fu + fv; if (w < 1e-4) continue;
					const dx = P[v] - P[u], dy = P[v + 1] - P[u + 1], dz = P[v + 2] - P[u + 2], d = Math.hypot(dx, dy, dz) || 1e-6, k = ((d - len[e]) / d) * 0.5, au = fu / w * 2, av = fv / w * 2;
					P[u] += dx * k * au; P[u + 1] += dy * k * au; P[u + 2] += dz * k * au; P[v] -= dx * k * av; P[v + 1] -= dy * k * av; P[v + 2] -= dz * k * av;
				}
				for (let i = 0; i < n; i++) {
					const k = i * 3, f = free[i]; if (f < 0.03) continue;
					for (let ci = 0; ci < capPts.length; ci++) {
						const a = capPts[ci].a, b = capPts[ci].b, abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z, apx = P[k] - a.x, apy = P[k + 1] - a.y, apz = P[k + 2] - a.z;
						const t = Math.min(1, Math.max(0, (apx * abx + apy * aby + apz * abz) / (abx * abx + aby * aby + abz * abz || 1))), cx = a.x + abx * t, cy = a.y + aby * t, cz = a.z + abz * t;
						const dx = P[k] - cx, dy = P[k + 1] - cy, dz = P[k + 2] - cz, d = Math.hypot(dx, dy, dz), rr = caps[ci].r * 0.8 + 0.004;
						if (d < rr && d > 1e-6) { const s2 = rr / d; P[k] = cx + dx * s2; P[k + 1] = cy + dy * s2; P[k + 2] = cz + dz * s2; }
					}
					const ox = P[k] - Tg[k], oy = P[k + 1] - Tg[k + 1], oz = P[k + 2] - Tg[k + 2], od = Math.hypot(ox, oy, oz), mx = 0.008 + 0.03 * f;
					if (od > mx) { const s2 = mx / od; P[k] = Tg[k] + ox * s2; P[k + 1] = Tg[k + 1] + oy * s2; P[k + 2] = Tg[k + 2] + oz * s2; }
				}
			}
			(pos.array as Float32Array).set(P); pos.needsUpdate = true; L.mesh.geometry.computeVertexNormals();
		}
		void clock;
	};
	return { tick, dispose: () => { probes.forEach((p) => p.removeFromParent()); loose.forEach((l) => l.mesh.removeFromParent()); } };
}
