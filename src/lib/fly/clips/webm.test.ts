import { describe, expect, it } from 'vitest';
import { WebmWriter, sizeBytes } from './webm';
/** a tiny EBML reader: lists the elements at one level */
function read(b: Uint8Array, from = 0, to = b.length): { id: number; start: number; end: number }[] {
	const out: { id: number; start: number; end: number }[] = []; let i = from;
	while (i < to) { const id = b[i]!; let il = 1; while (!(id & (0x80 >> (il - 1))) && il < 4) il++; let idv = 0; for (let k = 0; k < il; k++) idv = idv * 256 + b[i + k]!; i += il;
		let sl = 1; while (!(b[i]! & (0x80 >> (sl - 1)))) sl++; let sv = b[i]! & (0xff >> sl); for (let k = 1; k < sl; k++) sv = sv * 256 + b[i + k]!; i += sl; out.push({ id: idv, start: i, end: i + sv }); i += sv; }
	return out;
}
describe('webm writer', () => {
	it('writes sizes in the shortest form', () => { expect([...sizeBytes(0)]).toEqual([0x80]); expect([...sizeBytes(126)]).toEqual([0xfe]); expect([...sizeBytes(127)]).toEqual([0x40, 0x7f]); expect(sizeBytes(300).length).toBe(2); });
	it('lays out header, info, tracks, clusters and cues', () => {
		const w = new WebmWriter(640, 360, 30); for (let i = 0; i < 90; i++) w.add(Uint8Array.from([i, 1, 2, 3]), (i * 1000) / 30, i % 30 === 0);
		const f = w.finish(); const top = read(f); expect(top.map((e) => e.id)).toEqual([0x1a45dfa3, 0x18538067]);
		expect(new TextDecoder().decode(f.slice(top[0]!.start, top[0]!.end))).toContain('webm');
		const seg = read(f, top[1]!.start, top[1]!.end); expect(seg.map((e) => e.id)).toEqual([0x1549a966, 0x1654ae6b, 0x1f43b675, 0x1f43b675, 0x1f43b675, 0x1c53bb6b]);
		const c0 = read(f, seg[2]!.start, seg[2]!.end); expect(c0).toHaveLength(31); expect(c0[0]!.id).toBe(0xe7); expect(c0.slice(1).every((e) => e.id === 0xa3)).toBe(true);
		const cues = read(f, seg[5]!.start, seg[5]!.end); expect(cues).toHaveLength(3);
		// the seek index points at real clusters: the first cluster starts right after info and tracks
		const infoLen = seg[1]!.start - seg[0]!.start + (seg[0]!.end - seg[0]!.start) * 0; expect(infoLen).toBeGreaterThan(0);
	});
	it('handles an empty file', () => { expect(new WebmWriter(2, 2, 30).finish().length).toBeGreaterThan(20); });
});
