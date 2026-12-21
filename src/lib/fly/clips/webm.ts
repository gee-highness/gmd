// src/lib/fly/clips/webm.ts - a small WebM writer: takes encoded video frames (VP8/VP9/AV1 from the browser's VideoEncoder) with exact
// timestamps and lays them out as a file any player or editor opens (with a duration and a seek index). Runs in the browser, no libraries.
const enc = new TextEncoder();
const cat = (parts: Uint8Array[]): Uint8Array => { let n = 0; for (const p of parts) n += p.length; const o = new Uint8Array(n); let i = 0; for (const p of parts) { o.set(p, i); i += p.length; } return o; };
const idBytes = (id: number): Uint8Array => { const b: number[] = []; for (let v = id; v > 0; v = Math.floor(v / 256)) b.unshift(v & 255); return Uint8Array.from(b); };
/** EBML variable-length size: the shortest form that holds n. */
export function sizeBytes(n: number): Uint8Array {
	for (let len = 1; len <= 8; len++) { if (n < 2 ** (7 * len) - 1) { const b = new Uint8Array(len); let v = n; for (let i = len - 1; i >= 0; i--) { b[i] = v % 256; v = Math.floor(v / 256); } b[0]! |= 1 << (8 - len); return b; } }
	throw new Error('size too large');
}
const el = (id: number, body: Uint8Array): Uint8Array => cat([idBytes(id), sizeBytes(body.length), body]);
const uint = (id: number, n: number): Uint8Array => { const b: number[] = []; let v = n; do { b.unshift(v % 256); v = Math.floor(v / 256); } while (v > 0); return el(id, Uint8Array.from(b)); };
const str = (id: number, s: string): Uint8Array => el(id, enc.encode(s));
const f64 = (id: number, x: number): Uint8Array => { const b = new Uint8Array(8); new DataView(b.buffer).setFloat64(0, x); return el(id, b); };

export type WebmCodec = 'V_VP8' | 'V_VP9' | 'V_AV1';
interface Frame { data: Uint8Array; ms: number; key: boolean }
export class WebmWriter {
	private frames: Frame[] = [];
	constructor(private w: number, private h: number, private fps: number, private codec: WebmCodec = 'V_VP9') {}
	add(data: Uint8Array, ms: number, key: boolean): void { this.frames.push({ data, ms: Math.round(ms), key }); }
	get count(): number { return this.frames.length; }
	/** The finished file. */
	finish(): Uint8Array {
		const last = this.frames.length ? this.frames[this.frames.length - 1]!.ms : 0, dur = last + 1000 / this.fps;
		const header = el(0x1a45dfa3, cat([uint(0x4286, 1), uint(0x42f7, 1), uint(0x42f2, 4), uint(0x42f3, 8), str(0x4282, 'webm'), uint(0x4287, 4), uint(0x4285, 2)]));
		const info = el(0x1549a966, cat([uint(0x2ad7b1, 1_000_000), str(0x4d80, '2185'), str(0x5741, '2185'), f64(0x4489, dur)]));
		const tracks = el(0x1654ae6b, el(0xae, cat([uint(0xd7, 1), uint(0x73c5, 1), uint(0x83, 1), uint(0x9c, 0), str(0x86, this.codec), uint(0x23e383, Math.round(1e9 / this.fps)), el(0xe0, cat([uint(0xb0, this.w), uint(0xba, this.h)]))])));
		// clusters start at each key frame so the seek index can point at them
		const clusters: { start: number; body: Uint8Array; ms: number }[] = []; let cur: Frame[] = [];
		const flush = () => { if (!cur.length) return; const t0 = cur[0]!.ms; const blocks = cur.map((f) => { const b = new Uint8Array(4 + f.data.length); b[0] = 0x81; new DataView(b.buffer).setInt16(1, f.ms - t0); b[3] = f.key ? 0x80 : 0; b.set(f.data, 4); return el(0xa3, b); }); clusters.push({ start: 0, body: el(0x1f43b675, cat([uint(0xe7, t0), ...blocks])), ms: t0 }); cur = []; };
		for (const f of this.frames) { if (f.key && cur.length) flush(); cur.push(f); } flush();
		let offset = info.length + tracks.length; const cues: Uint8Array[] = [];
		for (const c of clusters) { c.start = offset; offset += c.body.length; cues.push(el(0xbb, cat([uint(0xb3, c.ms), el(0xb7, cat([uint(0xf7, 1), uint(0xf1, c.start)]))]))); }
		const seg = cat([info, tracks, ...clusters.map((c) => c.body), el(0x1c53bb6b, cat(cues))]);
		return cat([header, idBytes(0x18538067), sizeBytes(seg.length), seg]);
	}
}
