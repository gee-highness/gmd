// src/lib/fly/earth/procWorker.ts - makes the Earth's ground tiles (heights and the picture) off the main thread (docs/fly/33 §3.6).
// Same pure functions as the main thread uses (procWorld.ts), after being given the same Blue Marble picture, so what is drawn and what the
// ship lands on agree. Answers {n, heights, bitmap}; the arrays and the ImageBitmap are handed over, not copied.
import { setEarthMap } from '../worlds/earthMap';
import { procTile } from './procWorld';
import type { TileId } from './geo';

type In = { kind: 'init'; rgba: Uint8Array; width: number; height: number } | { kind: 'tile'; n: number; id: TileId };
interface Port { onmessage: ((e: { data: In }) => void) | null; postMessage(m: unknown, t?: Transferable[]): void }
const port = self as unknown as Port;
port.onmessage = async (e) => {
	const m = e.data;
	if (m.kind === 'init') { try { setEarthMap(m.rgba, m.width, m.height); } catch { /* tiles are then made from the made-up map: still valid */ } return; }
	try {
		const { tile, rgba } = procTile(m.id), heights = new Float32Array(tile.heights);
		const bitmap = await createImageBitmap(new ImageData(new Uint8ClampedArray(rgba), 256, 256));
		port.postMessage({ n: m.n, heights, bitmap }, [heights.buffer, bitmap]);
	} catch (err) { port.postMessage({ n: m.n, err: String(err) }); }
};
