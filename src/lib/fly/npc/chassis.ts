// src/lib/fly/npc/chassis.ts - the plated cyborg shell and joint hardware built in Blender (art/export_chassis.py), read from the private pack.
// It is the body itself, not an attachment: the plates sit just off the suit surface, and moving the body sliders moves them with it.
import { PACK_URL } from './pack';
import type { Cyber } from './cyber/catalog';

export const REGION_IDS = ['neck', 'chest', 'waist', 'armL', 'armR', 'legL', 'legR'] as const;
export interface Chassis { bones: string[]; ranges: Record<string, [number, number]>; pos: Float32Array; nrm: Float32Array; si: Uint8Array; sw: Uint8Array; kind: Uint8Array; idx: Uint32Array; near: Map<Float32Array, Uint32Array>; /** texture coordinates (styles only) */ uv?: Float32Array }
interface Meta { version: number; verts: number; indices: number; bones: string[]; ranges: Record<string, [number, number]>; off: Record<'pos' | 'nrm' | 'si' | 'sw' | 'kind' | 'idx' | 'uv', number> }

export function parseChassis(m: Meta, bin: ArrayBuffer): Chassis {
	if (m.version !== 1) throw new Error(`unknown chassis version ${m.version}`);
	const n = m.verts, o = m.off;
	return { bones: m.bones, ranges: m.ranges, pos: new Float32Array(bin, o.pos, n * 3), nrm: new Float32Array(bin, o.nrm, n * 3), si: new Uint8Array(bin, o.si, n * 4), sw: new Uint8Array(bin, o.sw, n * 4), kind: new Uint8Array(bin, o.kind, n), idx: new Uint32Array(bin, o.idx, m.indices), near: new Map(), uv: o.uv === undefined ? undefined : new Float32Array(bin, o.uv, n * 2) };
}

const cache = new Map<string, Promise<Chassis | null>>();
export function loadChassis(base = PACK_URL, style = 'classic'): Promise<Chassis | null> {
	const name = style === 'classic' ? 'chassis' : `chassis-${style}`, ck = `${base}|${name}`;
	let p = cache.get(ck);
	if (!p) {
		p = (async () => {
			try {
				const [m, b] = await Promise.all([fetch(`${base}${name}.json`), fetch(`${base}${name}.bin`)]);
				if (m.ok && b.ok) return parseChassis(await m.json(), await b.arrayBuffer());
				return style === 'classic' ? null : loadChassis(base, 'classic'); // a style that has not been built yet wears the classic plates
			} catch { return null; }
		})();
		cache.set(ck, p);
		void p.then((r) => { if (!r) cache.delete(ck); });
	}
	return p;
}

/** For every chassis vertex, the closest vertex of the (unshaped) body surface; the body's shape change at that vertex is what moves the plate. */
export function nearestBody(ch: Chassis, body: Float32Array): Uint32Array {
	let out = ch.near.get(body); if (out) return out;
	const CELL = 0.03, grid = new Map<number, number[]>(), key = (x: number, y: number, z: number) => ((x + 512) * 1024 + (y + 512)) * 1024 + (z + 512);
	for (let i = 0; i < body.length / 3; i++) { const k = key(Math.floor(body[i * 3] / CELL), Math.floor(body[i * 3 + 1] / CELL), Math.floor(body[i * 3 + 2] / CELL)); (grid.get(k) ?? grid.set(k, []).get(k)!).push(i); }
	out = new Uint32Array(ch.pos.length / 3);
	for (let v = 0; v < out.length; v++) {
		const x = ch.pos[v * 3], y = ch.pos[v * 3 + 1], z = ch.pos[v * 3 + 2], cx = Math.floor(x / CELL), cy = Math.floor(y / CELL), cz = Math.floor(z / CELL);
		let best = -1, bd = Infinity;
		for (let r = 1; r < 12 && best < 0; r++) { // widen the search until something is found, then one more ring for the true nearest
			for (let a = cx - r; a <= cx + r; a++) for (let b = cy - r; b <= cy + r; b++) for (let c = cz - r; c <= cz + r; c++) {
				if (Math.max(Math.abs(a - cx), Math.abs(b - cy), Math.abs(c - cz)) !== r) continue;
				for (const i of grid.get(key(a, b, c)) ?? []) { const d = (body[i * 3] - x) ** 2 + (body[i * 3 + 1] - y) ** 2 + (body[i * 3 + 2] - z) ** 2; if (d < bd) { bd = d; best = i; } }
			}
		}
		out[v] = Math.max(0, best);
	}
	ch.near.set(body, out); return out;
}

/** Chassis positions moved with the body shape: each vertex takes the move of its nearest body vertex. */
export function shapedChassis(ch: Chassis, body: Float32Array, shaped: Float32Array): Float32Array {
	const near = nearestBody(ch, body), out = new Float32Array(ch.pos);
	if (shaped === body) return out;
	for (let v = 0; v < near.length; v++) { const i = near[v] * 3; out[v * 3] += shaped[i] - body[i]; out[v * 3 + 1] += shaped[i + 1] - body[i + 1]; out[v * 3 + 2] += shaped[i + 2] - body[i + 2]; }
	return out;
}

/** The triangles of every part that is not flesh. */
export function machineIndices(ch: Chassis, organic: Cyber['organic']): Uint32Array {
	const keep = REGION_IDS.filter((r) => !organic.includes(r)), parts = keep.map((r) => ch.idx.subarray(ch.ranges[r][0], ch.ranges[r][0] + ch.ranges[r][1])), out = new Uint32Array(parts.reduce((n, p) => n + p.length, 0));
	let at = 0; for (const p of parts) { out.set(p, at); at += p.length; }
	return out;
}
