// src/lib/fly/earth/procClient.ts - the main-thread side of procWorker.ts. `procTileOff(id)` resolves with the tile made in a worker, or
// null when there is no worker (tests, old browsers, a failure): the caller then makes it on the main thread, one tile a frame, as before.
import { earthMapSource } from '../worlds/earthMap';
import type { TileId } from './geo';
import type { HeightTile } from './terrarium';

export interface OffTile { height: HeightTile; image: ImageBitmap }
let worker: Worker | null | undefined; let n = 0, mapSent = false;
const waiting = new Map<number, (t: OffTile | null) => void>(), ids = new Map<number, TileId>();
function spawn(): Worker | null {
	if (worker !== undefined) return worker;
	worker = null;
	try {
		if (typeof Worker === 'undefined' || typeof window === 'undefined') return null;
		const w = new Worker(new URL('./procWorker.ts', import.meta.url), { type: 'module' });
		w.onmessage = (e: MessageEvent<{ n: number; heights?: Float32Array; bitmap?: ImageBitmap; err?: string }>) => {
			const r = waiting.get(e.data.n), id = ids.get(e.data.n); waiting.delete(e.data.n); ids.delete(e.data.n);
			if (!r || !id) { e.data.bitmap?.close(); return; }
			r(e.data.heights && e.data.bitmap ? { height: { id, size: 256, heights: e.data.heights }, image: e.data.bitmap } : null);
		};
		w.onerror = () => { worker = null; for (const r of waiting.values()) r(null); waiting.clear(); ids.clear(); try { w.terminate(); } catch { /* gone */ } };
		worker = w;
	} catch { worker = null; }
	return worker;
}
export function procTileOff(id: TileId): Promise<OffTile | null> {
	const w = spawn(); if (!w) return Promise.resolve(null);
	if (!mapSent) { const src = earthMapSource(); if (src) { try { w.postMessage({ kind: 'init', rgba: new Uint8Array(src.rgba), width: src.width, height: src.height }); mapSent = true; } catch { /* the worker then uses the made-up map */ } } }
	return new Promise((resolve) => { const k = ++n; waiting.set(k, resolve); ids.set(k, id); w.postMessage({ kind: 'tile', n: k, id }); });
}
