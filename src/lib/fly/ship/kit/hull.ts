// src/lib/fly/ship/kit/hull.ts
// Plated skins. A surface is a function (s,t) -> point; it is covered in separate raised plates with real gaps, bevelled
// walls, greebled machinery bays and light strips, so detail is geometry that catches light, not a painted-on picture.
import type * as T from 'three';
import type { Rig, Slot, V3, Three } from './rig';

export interface Tile { /** colour of the plate */ color: number; slot?: Slot; /** open machinery bay instead of a plate */ mech?: boolean; /** no plate at all */ skip?: boolean }
export type Surf = (s: number, t: number) => T.Vector3;
export interface SkinOpts { ns: number; nt: number; thick: number; paint: (s: number, t: number) => Tile; /** flip the outward direction */ flip?: boolean; bone?: T.Bone; seed?: number; under?: number; /** flat facets instead of a curved skin */ flat?: boolean }

export function rand(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** Collects loose triangles, then welds them to the rig as one geometry per slot + colour. */
export class Batch {
	private bins = new Map<string, { slot: Slot; color: number; bone?: T.Bone; pos: number[]; nor: number[] }>();
	constructor(private THREE: Three) {}
	tri(slot: Slot, color: number, bone: T.Bone | undefined, p: T.Vector3[], n: T.Vector3[]) {
		const key = `${slot}:${color}:${bone?.name ?? ''}`; let b = this.bins.get(key);
		if (!b) this.bins.set(key, (b = { slot, color, bone, pos: [], nor: [] }));
		for (let i = 0; i < 3; i++) { b.pos.push(p[i].x, p[i].y, p[i].z); b.nor.push(n[i].x, n[i].y, n[i].z); }
	}
	/** A quad a-b-c-d; winding is fixed up to agree with the normals. */
	quad(slot: Slot, color: number, bone: T.Bone | undefined, p: T.Vector3[], n: T.Vector3[] | null = null) {
		const face = p[1].clone().sub(p[0]).cross(p[3].clone().sub(p[0])); if (face.lengthSq() < 1e-14) face.copy(p[2]).sub(p[1]).cross(p[3].clone().sub(p[1]));
		face.normalize(); const nn = n ?? [face, face, face, face];
		const order = face.dot(nn[0]) >= 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
		for (let i = 0; i < 6; i += 3) { const [a, b, c] = order.slice(i, i + 3); this.tri(slot, color, bone, [p[a], p[b], p[c]], [nn[a], nn[b], nn[c]]); }
	}
	flush(rig: Rig) {
		for (const b of this.bins.values()) {
			const g = new this.THREE.BufferGeometry(); g.setAttribute('position', new this.THREE.Float32BufferAttribute(b.pos, 3)); g.setAttribute('normal', new this.THREE.Float32BufferAttribute(b.nor, 3));
			rig.add(b.slot, g, b.bone ?? rig.root, b.color);
		}
		this.bins.clear();
	}
}

export function skin(THREE: Three, batch: Batch, surf: Surf, o: SkinOpts) {
	const { ns, nt, thick } = o, rnd = rand(o.seed ?? 7), sign = o.flip ? -1 : 1, E = 1e-3;
	const normal = (s: number, t: number) => {
		const s0 = Math.max(0, s - E), s1 = Math.min(1, s + E), t0 = Math.max(0, t - E), t1 = Math.min(1, t + E);
		const n = surf(s1, t).sub(surf(s0, t)).cross(surf(s, t1).sub(surf(s, t0))); return n.lengthSq() > 1e-18 ? n.normalize().multiplyScalar(sign) : new THREE.Vector3(0, sign, 0);
	};
	const at = (s: number, t: number, h: number) => surf(s, t).addScaledVector(normal(s, t), h);
	// dark under-skin seen through the panel lines
	const us = ns * 2, ut = nt * 2;
	for (let i = 0; i < us; i++) for (let j = 0; j < ut; j++) {
		const c = [[i / us, j / ut], [(i + 1) / us, j / ut], [(i + 1) / us, (j + 1) / ut], [i / us, (j + 1) / ut]] as const;
		batch.quad('metal', o.under ?? 0x1a1e25, o.bone, c.map(([s, t]) => surf(s, t)), o.flat ? null : c.map(([s, t]) => normal(s, t)));
	}
	const plate = (s0: number, s1: number, t0: number, t1: number, h: number, tile: Tile) => {
		const gs = (s1 - s0) * 0.035, gt = (t1 - t0) * 0.035, a = s0 + gs * 0.5, b = s1 - gs * 0.5, c = t0 + gt * 0.5, d = t1 - gt * 0.5;
		const ia = a + gs, ib = b - gs, ic = c + gt, id = d - gt, slot = tile.slot ?? 'paint', lift = thick * h;
		const N = o.flat ? 1 : 2;
		for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
			const q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([u, w]) => [ia + ((ib - ia) * u) / N, ic + ((id - ic) * w) / N] as const);
			batch.quad(slot, tile.color, o.bone, q.map(([s, t]) => at(s, t, lift)), q.map(([s, t]) => normal(s, t)));
		}
		// bevel down to the under-skin
		const top = [[ia, ic], [ib, ic], [ib, id], [ia, id]] as const, bot = [[a, c], [b, c], [b, d], [a, d]] as const;
		for (let k = 0; k < 4; k++) {
			const l = (k + 1) % 4, p = [at(top[k][0], top[k][1], lift), at(top[l][0], top[l][1], lift), at(bot[l][0], bot[l][1], lift * 0.15), at(bot[k][0], bot[k][1], lift * 0.15)];
			const out = p[0].clone().add(p[1]).sub(at((ia + ib) / 2, (ic + id) / 2, lift).multiplyScalar(2)).normalize().add(normal(top[k][0], top[k][1])).normalize();
			batch.quad(slot, tile.color, o.bone, p, [out, out, out, out]);
		}
	};
	/** a small oriented box sitting on the surface */
	const block = (s: number, t: number, ds: number, dt: number, h: number, color: number, slot: Slot, base = 0) => {
		const n = normal(s, t), ring = [[s - ds, t - dt], [s + ds, t - dt], [s + ds, t + dt], [s - ds, t + dt]].map(([u, w]) => surf(Math.min(1, Math.max(0, u)), Math.min(1, Math.max(0, w))));
		const lo = ring.map((p) => p.clone().addScaledVector(n, base)), hi = ring.map((p) => p.clone().addScaledVector(n, base + h)), mid = hi[0].clone().add(hi[2]).multiplyScalar(0.5);
		batch.quad(slot, color, o.bone, hi, [n, n, n, n]);
		for (let k = 0; k < 4; k++) { const l = (k + 1) % 4, out = hi[k].clone().add(hi[l]).multiplyScalar(0.5).sub(mid).normalize(); batch.quad(slot, color, o.bone, [lo[k], lo[l], hi[l], hi[k]], [out, out, out, out]); }
	};
	const machinery = (s0: number, s1: number, t0: number, t1: number) => {
		const ds = s1 - s0, dt = t1 - t0, kind = rnd();
		if (kind < 0.4) { for (let i = 0; i < 6; i++) block(s0 + ds * (0.1 + i * 0.16), (t0 + t1) / 2, ds * 0.045, dt * 0.4, thick * 0.75, i % 2 ? 0x4b5462 : 0x2b313b, 'metal'); }
		else if (kind < 0.7) { for (let i = 0; i < 3; i++) block((s0 + s1) / 2, t0 + dt * (0.22 + i * 0.28), ds * 0.46, dt * 0.055, thick * 0.55, i === 1 ? 0xb98a3a : 0x8d96a4, 'chrome'); block(s0 + ds * 0.3, (t0 + t1) / 2, ds * 0.07, dt * 0.42, thick * 0.9, 0x3a414c, 'metal'); }
		else { for (let i = 0; i < 9; i++) block(s0 + ds * (0.12 + rnd() * 0.76), t0 + dt * (0.12 + rnd() * 0.76), ds * (0.04 + rnd() * 0.1), dt * (0.04 + rnd() * 0.1), thick * (0.3 + rnd() * 0.8), rnd() > 0.8 ? 0x8d96a4 : 0x353c47, 'metal'); }
	};
	const detail = (s0: number, s1: number, t0: number, t1: number, h: number, color: number) => {
		const s = s0 + (s1 - s0) * (0.25 + rnd() * 0.5), t = t0 + (t1 - t0) * (0.25 + rnd() * 0.5), ds = s1 - s0, dt = t1 - t0, k = rnd(), base = thick * h;
		if (k < 0.34) { block(s, t, ds * 0.13, dt * 0.13, thick * 0.3, color, 'paint', base); block(s, t, ds * 0.07, dt * 0.07, thick * 0.45, 0x2b313b, 'metal', base); }
		else if (k < 0.62) for (let i = 0; i < 4; i++) block(s0 + ds * (0.3 + i * 0.12), t, ds * 0.025, dt * 0.2, thick * 0.12, 0x14171c, 'metal', base);
		else if (k < 0.8) for (let i = -1; i <= 1; i += 2) for (let j = -1; j <= 1; j += 2) block(s + i * ds * 0.16, t + j * dt * 0.16, ds * 0.016, dt * 0.016, thick * 0.18, 0x9aa3b0, 'chrome', base);
		else block(s, t, ds * 0.22, dt * 0.018, thick * 0.1, rnd() > 0.5 ? 0xc8322b : 0x20262f, 'paint', base);
	};
	// plate layout: each cell may be split in two either way, at two heights, so seams never form a plain grid
	for (let i = 0; i < ns; i++) for (let j = 0; j < nt; j++) {
		const s0 = i / ns, s1 = (i + 1) / ns, t0 = j / nt, t1 = (j + 1) / nt, r = rnd(), cut = 0.3 + rnd() * 0.4;
		const cells: [number, number, number, number][] = r < 0.28 ? [[s0, s0 + (s1 - s0) * cut, t0, t1], [s0 + (s1 - s0) * cut, s1, t0, t1]] : r < 0.46 ? [[s0, s1, t0, t0 + (t1 - t0) * cut], [s0, s1, t0 + (t1 - t0) * cut, t1]] : [[s0, s1, t0, t1]];
		for (const [a, b, c, d] of cells) {
			const tile = o.paint((a + b) / 2, (c + d) / 2);
			if (tile.skip) continue;
			if (tile.mech) { machinery(a, b, c, d); continue; }
			const h = rnd() < 0.18 ? 1.7 : 1; plate(a, b, c, d, h, tile);
			if ((tile.slot ?? 'paint') === 'paint' && rnd() < 0.34) detail(a, b, c, d, h, tile.color);
		}
	}
}

/** [z, half width, half height, centre height] */
export type Station = [number, number, number, number?];
/** right-hand half of a cross-section, top to bottom, in units of (half width, half height) */
export type Profile = [number, number][];
export const PROFILES = {
	round: [[0, 1], [0.38, 0.93], [0.71, 0.73], [0.93, 0.42], [1, 0], [0.93, -0.4], [0.7, -0.68], [0.36, -0.82], [0, -0.86]] as Profile,
	sleek: [[0, 1], [0.22, 0.9], [0.5, 0.5], [0.82, 0.24], [1, 0.02], [0.9, -0.24], [0.6, -0.46], [0.3, -0.58], [0, -0.6]] as Profile,
	facet: [[0, 1], [0.3, 0.82], [1, 0.04], [0.74, -0.34], [0, -0.5]] as Profile,
	slab: [[0, 1], [0.72, 1], [1, 0.66], [1, -0.6], [0.74, -0.94], [0, -0.94]] as Profile,
};

const catmull = (a: number, b: number, c: number, d: number, u: number) => 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u * u * u);
export interface Hull { surf(side: number): Surf; /** hull section at z: half width, half height, centre */ at(z: number): { w: number; h: number; y: number }; /** a point on the skin at z, fraction t round the profile */ point(z: number, t: number, side: number, lift?: number): V3; z0: number; z1: number }

export function hull(THREE: Three, stations: Station[], profile: Profile, x = 0, smooth = true): Hull {
	const st = stations.map(([z, w, h, y = 0]) => [z, w, h, y] as const), z0 = st[0][0], z1 = st[st.length - 1][0];
	const at = (z: number) => {
		let i = 0; while (i < st.length - 2 && z > st[i + 1][0]) i++;
		const u = Math.min(1, Math.max(0, (z - st[i][0]) / (st[i + 1][0] - st[i][0]))), p = (k: 1 | 2 | 3) => {
			const b = st[i][k], c = st[i + 1][k]; if (!smooth) return b + (c - b) * u;
			const v = catmull(st[Math.max(0, i - 1)][k], b, c, st[Math.min(st.length - 1, i + 2)][k], u); return k === 3 ? v : Math.max(Math.min(b, c) * 0.9, v);
		};
		return { w: p(1), h: p(2), y: p(3) };
	};
	const prof = (t: number): [number, number] => {
		const n = profile.length - 1, f = Math.min(n - 1e-6, Math.max(0, t * n)), i = Math.floor(f), u = f - i;
		const g = (k: number): [number, number] => { if (k < 0) return [-profile[1][0], profile[1][1]]; if (k > n) return [-profile[n - 1][0], profile[n - 1][1]]; return profile[k]; };
		if (!smooth) return [profile[i][0] + (profile[i + 1][0] - profile[i][0]) * u, profile[i][1] + (profile[i + 1][1] - profile[i][1]) * u];
		return [Math.max(0, catmull(g(i - 1)[0], g(i)[0], g(i + 1)[0], g(i + 2)[0], u)), catmull(g(i - 1)[1], g(i)[1], g(i + 1)[1], g(i + 2)[1], u)];
	};
	const surf = (side: number): Surf => (s, t) => { const z = z0 + (z1 - z0) * s, a = at(z), [px, py] = prof(t); return new THREE.Vector3(x + side * px * a.w, a.y + py * a.h, z); };
	return { surf, at, z0, z1, point: (z, t, side, lift = 0) => { const a = at(z), [px, py] = prof(t); return [x + side * (px * a.w + px * lift), a.y + py * a.h + py * lift, z]; } };
}

/** Plate both halves of a hull and close its two ends. */
export function plateHull(THREE: Three, batch: Batch, h: Hull, o: { ns: number; nt: number; thick: number; paint: (s: number, t: number, side: number) => Tile; seed?: number; flat?: boolean; bone?: T.Bone; under?: number }) {
	for (const side of [1, -1]) {
		const surf = h.surf(side);
		skin(THREE, batch, surf, { ...o, flip: side < 0, seed: (o.seed ?? 3) + (side > 0 ? 0 : 0), paint: (s, t) => o.paint(s, t, side) });
		for (const s of [0, 1]) {
			const c = surf(s, 0).add(surf(s, 1)).multiplyScalar(0.5); c.x = surf(s, 0).x; const n = new THREE.Vector3(0, 0, s ? 1 : -1);
			for (let j = 0; j < 16; j++) batch.quad('metal', 0x2b313b, o.bone, [c, surf(s, j / 16), surf(s, (j + 1) / 16), c], [n, n, n, n]);
		}
	}
}

/** A thick wing or fin from four corners (root lead, tip lead, tip trail, root trail), plated on both faces. */
export function wing(THREE: Three, batch: Batch, corners: [V3, V3, V3, V3], thick: number, o: { ns: number; nt: number; paint: (s: number, t: number) => Tile; seed?: number; bone?: T.Bone; up?: V3 }) {
	const [rl, tl, tt, rt] = corners.map((p) => new THREE.Vector3(...p)), up = new THREE.Vector3(...(o.up ?? [0, 1, 0]));
	const across = tl.clone().sub(rl), chord = rt.clone().sub(rl), nrm = across.clone().cross(chord).normalize(); if (nrm.dot(up) < 0) nrm.negate();
	const face = (dir: number): Surf => (s, t) => {
		const lead = rl.clone().lerp(tl, s), trail = rt.clone().lerp(tt, s), p = lead.lerp(trail, t);
		return p.addScaledVector(nrm, dir * thick * (1 - s * 0.65) * (0.18 + 0.82 * Math.sin(Math.PI * Math.min(0.96, Math.max(0.04, t)))) * 0.5);
	};
	for (const dir of [1, -1]) {
		const surf = face(dir), probe = surf(0.5, 0.501).sub(surf(0.5, 0.499)), cross = surf(0.501, 0.5).sub(surf(0.499, 0.5)).cross(probe);
		skin(THREE, batch, surf, { ns: o.ns, nt: o.nt, thick: thick * 0.09, paint: o.paint, seed: (o.seed ?? 11) + dir, flip: cross.dot(nrm) * dir < 0, bone: o.bone });
	}
	// edges
	const a = face(1), b = face(-1);
	for (const edge of [(u: number) => [u, 0], (u: number) => [u, 1], (u: number) => [1, u], (u: number) => [0, u]]) for (let i = 0; i < 8; i++) {
		const [s0, t0] = edge(i / 8), [s1, t1] = edge((i + 1) / 8);
		batch.quad('chrome', 0x9aa3b0, o.bone, [a(s0, t0), a(s1, t1), b(s1, t1), b(s0, t0)]);
	}
}
