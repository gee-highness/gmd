// src/lib/fly/npc/boot.ts - the one boot every character wears (art/build_boot.py), read from the private pack.
import { PACK_URL } from './pack';
import type { Build } from './look';

/** Height of the boot's slanted top edge at depth z (metres, rest pose): high at the back, low at the front. Same plane as art/build_boot.py. */
export const bootRim = (z: number) => Math.min(0.362, Math.max(0.245, 0.318 - 0.72 * (z + 0.012)));

export interface BootData { bones: string[]; main: [number, number]; trim: [number, number]; glow: [number, number]; pos: Float32Array; nrm: Float32Array; si: Uint8Array; sw: Uint8Array; kind: Uint8Array; idx: Uint32Array; uv: Float32Array }
interface Meta { version: number; verts: number; indices: number; bones: string[]; ranges: { main: [number, number]; trim: [number, number]; glow: [number, number] }; off: Record<'pos' | 'nrm' | 'si' | 'sw' | 'kind' | 'idx' | 'uv', number> }

export function parseBoot(m: Meta, bin: ArrayBuffer): BootData {
	if (m.version !== 1) throw new Error(`unknown boot version ${m.version}`);
	const n = m.verts, o = m.off;
	return { bones: m.bones, main: m.ranges.main, trim: m.ranges.trim, glow: m.ranges.glow, pos: new Float32Array(bin, o.pos, n * 3), nrm: new Float32Array(bin, o.nrm, n * 3), si: new Uint8Array(bin, o.si, n * 4), sw: new Uint8Array(bin, o.sw, n * 4), kind: new Uint8Array(bin, o.kind, n), idx: new Uint32Array(bin, o.idx, m.indices), uv: new Float32Array(bin, o.uv, n * 2) };
}

const cache = new Map<string, Promise<BootData | null>>();
export function loadBoot(build: Build, base = PACK_URL): Promise<BootData | null> {
	const key = `${base}boot-${build}`; let p = cache.get(key);
	if (!p) {
		p = (async () => {
			try { const [m, b] = await Promise.all([fetch(`${key}.json`), fetch(`${key}.bin`)]); return m.ok && b.ok ? parseBoot(await m.json(), await b.arrayBuffer()) : null; } catch { return null; }
		})();
		cache.set(key, p); void p.then((r) => { if (!r) cache.delete(key); });
	}
	return p;
}
