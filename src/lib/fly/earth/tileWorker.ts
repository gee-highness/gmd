// src/lib/fly/earth/tileWorker.ts - builds tile geometry off the main thread (docs/fly/33). Receives {n, h}, answers {n, g} with the
// arrays handed over (not copied). The manager falls back to building on the main thread where workers do not exist.
import { buildTileGeometry } from './tileMesh';
import { setSphereDatum } from './geo';

interface Port { onmessage: ((e: { data: { n: number; h: Parameters<typeof buildTileGeometry>[0]; datum?: number | null; kind?: string } }) => void) | null; postMessage(m: unknown, t?: ArrayBuffer[]): void }
const port = self as unknown as Port;
port.onmessage = (e) => {
	if (e.data.kind === 'datum') { setSphereDatum(e.data.datum ?? null); return; }
	const { n, h } = e.data;
	try {
		const g = buildTileGeometry(h);
		port.postMessage({ n, g }, [g.positions.buffer, g.normals.buffer, g.colors.buffer, g.uvs.buffer, g.indices.buffer] as ArrayBuffer[]);
	} catch (err) { port.postMessage({ n, err: String(err) }); }
};
