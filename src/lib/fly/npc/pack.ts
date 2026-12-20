// src/lib/fly/npc/pack.ts
// Reads the character pack written by scripts/fly-people-build.mjs. The pack is private and optional: without it the game
// keeps using the older VRoid people.
import type { Build } from './look';

export interface PackPart { pos: Float32Array; nrm: Float32Array; uv: Float32Array; si: Uint8Array; sw: Uint8Array; idx: Uint16Array }
export interface PackBone { name: string; parent: number; world: number[] }
export interface PackBody { ground: number; bones: PackBone[]; parts: Map<string, PackPart> }
interface Manifest { version: number; ground: number; bones: PackBone[]; parts: { id: string; verts: number; indices: number; pos: number; nrm: number; uv: number; si: number; sw: number; idx: number }[] }

export function parsePack(manifest: Manifest, bin: ArrayBuffer): PackBody {
	if (manifest.version !== 1) throw new Error(`unknown character pack version ${manifest.version}`);
	const parts = new Map<string, PackPart>();
	for (const p of manifest.parts) {
		parts.set(p.id, {
			pos: new Float32Array(bin, p.pos, p.verts * 3), nrm: new Float32Array(bin, p.nrm, p.verts * 3), uv: new Float32Array(bin, p.uv, p.verts * 2),
			si: new Uint8Array(bin, p.si, p.verts * 4), sw: new Uint8Array(bin, p.sw, p.verts * 4), idx: new Uint16Array(bin, p.idx, p.indices),
		});
	}
	return { ground: manifest.ground, bones: manifest.bones, parts };
}

export const PACK_URL = '/fly/people/private/';
const cache = new Map<string, Promise<PackBody | null>>();
export function loadPack(build: Build, base = PACK_URL): Promise<PackBody | null> {
	const key = base + build;
	let p = cache.get(key);
	if (!p) {
		p = (async () => {
			try {
				const [m, b] = await Promise.all([fetch(`${key}.json`), fetch(`${key}.bin`)]);
				if (!m.ok || !b.ok) return null;
				return parsePack(await m.json(), await b.arrayBuffer());
			} catch { return null; }
		})();
		cache.set(key, p);
		void p.then((r) => { if (!r) cache.delete(key); });
	}
	return p;
}
