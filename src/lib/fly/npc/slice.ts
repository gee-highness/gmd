// src/lib/fly/npc/slice.ts
// Cuts a skinned surface along flat planes, so every colour zone of a suit ends on a straight, clean edge.
export interface Surface { pos: number[]; nrm: number[]; rest: number[]; bones: [number, number][][]; idx: number[] }

/** Splits every triangle crossed by the plane `rest[axis] = at`. Shared edges get one shared vertex, so no cracks. */
export function slice(s: Surface, axis: 0 | 1 | 2, at: number): void {
	const made = new Map<string, number>(), out: number[] = [];
	const d = (i: number) => { const v = s.rest[i * 3 + axis] - at; return Math.abs(v) < 1e-5 ? 0 : v; };
	const cut = (a: number, b: number) => {
		const [i, j] = a < b ? [a, b] : [b, a], key = `${i}_${j}`;
		let v = made.get(key);
		if (v !== undefined) return v;
		const t = d(i) / (d(i) - d(j));
		v = s.rest.length / 3; made.set(key, v);
		for (const arr of [s.pos, s.nrm, s.rest]) for (let c = 0; c < 3; c++) arr.push(arr[i * 3 + c] + (arr[j * 3 + c] - arr[i * 3 + c]) * t);
		const mix = new Map<number, number>();
		for (const [b0, w] of s.bones[i]) mix.set(b0, (mix.get(b0) ?? 0) + w * (1 - t));
		for (const [b0, w] of s.bones[j]) mix.set(b0, (mix.get(b0) ?? 0) + w * t);
		s.bones.push([...mix].sort((p, q) => q[1] - p[1]).slice(0, 4));
		return v;
	};
	for (let t = 0; t < s.idx.length; t += 3) {
		const tri = [s.idx[t], s.idx[t + 1], s.idx[t + 2]], side = tri.map(d);
		if (!(side.some((x) => x > 0) && side.some((x) => x < 0))) { out.push(...tri); continue; }
		const above: number[] = [], below: number[] = [];
		for (let e = 0; e < 3; e++) {
			const a = tri[e], b = tri[(e + 1) % 3], da = side[e], db = side[(e + 1) % 3];
			if (da >= 0) above.push(a);
			if (da <= 0) below.push(a);
			if (da * db < 0) { const v = cut(a, b); above.push(v); below.push(v); }
		}
		for (const poly of [above, below]) for (let k = 1; k + 1 < poly.length; k++) out.push(poly[0], poly[k], poly[k + 1]);
	}
	s.idx = out;
}
