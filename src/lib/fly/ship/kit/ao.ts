// Baked ambient occlusion: crevices, gaps between plates, the underside of pipes and the roots of wings receive less sky, so
// the geometry reads as deep instead of flat. Done once when a ship is built (a voxel grid and a few short rays per point),
// stored in the vertex colours: nothing extra to draw.

export interface Triangles { /** non-indexed xyz */ pos: Float32Array; nor: Float32Array }

const GRID = 128, STEPS = 4, DARKEST = 0.38, STRENGTH = 0.75;
/** 14 directions spread evenly over a sphere (golden spiral). */
const DIRS = Array.from({ length: 14 }, (_, i) => { const y = 1 - (2 * (i + 0.5)) / 14, r = Math.sqrt(1 - y * y), a = i * 2.399963; return [Math.cos(a) * r, y, Math.sin(a) * r] as const; });

/** A light factor per vertex (1 = open to the sky) for every part, all parts occluding each other. */
export function bakeAO(parts: Triangles[]): Float32Array[] {
	const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
	for (const p of parts) for (let i = 0; i < p.pos.length; i++) { const k = i % 3, v = p.pos[i]!; if (v < lo[k]!) lo[k] = v; if (v > hi[k]!) hi[k] = v; }
	const span = Math.max(hi[0]! - lo[0]!, hi[1]! - lo[1]!, hi[2]! - lo[2]!);
	if (!(span > 0)) return parts.map((p) => new Float32Array(p.pos.length / 3).fill(1));
	const cell = span / GRID, nx = Math.ceil((hi[0]! - lo[0]!) / cell) + 1, ny = Math.ceil((hi[1]! - lo[1]!) / cell) + 1, nz = Math.ceil((hi[2]! - lo[2]!) / cell) + 1;
	const grid = new Uint8Array(nx * ny * nz);
	const index = (x: number, y: number, z: number) => {
		const i = Math.floor((x - lo[0]!) / cell), j = Math.floor((y - lo[1]!) / cell), k = Math.floor((z - lo[2]!) / cell);
		return i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz ? -1 : i + nx * (j + ny * k);
	};
	for (const { pos } of parts) for (let t = 0; t < pos.length; t += 9) {
		const ax = pos[t]!, ay = pos[t + 1]!, az = pos[t + 2]!, ux = pos[t + 3]! - ax, uy = pos[t + 4]! - ay, uz = pos[t + 5]! - az, vx = pos[t + 6]! - ax, vy = pos[t + 7]! - ay, vz = pos[t + 8]! - az;
		const n = Math.min(64, Math.max(1, Math.ceil(Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz)) / cell)));
		for (let i = 0; i <= n; i++) for (let j = 0; i + j <= n; j++) { const a = i / n, b = j / n, c = index(ax + ux * a + vx * b, ay + uy * a + vy * b, az + uz * a + vz * b); if (c >= 0) grid[c] = 1; }
	}
	const seen = new Map<number, number>();
	const light = (x: number, y: number, z: number, n0: number, n1: number, n2: number) => {
		// one answer per small cell and rough facing: neighbouring vertices share it
		const key = ((((Math.round((x - lo[0]!) / cell) * 1031 + Math.round((y - lo[1]!) / cell)) * 1031 + Math.round((z - lo[2]!) / cell)) * 3 + Math.round(n0) + 1) * 3 + Math.round(n1) + 1) * 3 + Math.round(n2) + 1;
		let v = seen.get(key);
		if (v !== undefined) return v;
		// lift off the surface far enough that a point never shades itself
		const ox = x + n0 * cell * 1.8, oy = y + n1 * cell * 1.8, oz = z + n2 * cell * 1.8;
		let hit = 0, all = 0;
		for (const [dx, dy, dz] of DIRS) {
			const facing = dx * n0 + dy * n1 + dz * n2;
			if (facing < 0.3) continue;
			all += facing;
			for (let s = 1; s <= STEPS; s++) { const c = index(ox + dx * cell * s * 1.2, oy + dy * cell * s * 1.2, oz + dz * cell * s * 1.2); if (c >= 0 && grid[c]) { hit += facing * (1 - (s - 1) / (STEPS + 1)); break; } }
		}
		v = all > 0 ? Math.max(DARKEST, 1 - STRENGTH * (hit / all)) : 1;
		seen.set(key, v);
		return v;
	};
	return parts.map(({ pos, nor }) => {
		const out = new Float32Array(pos.length / 3);
		for (let i = 0; i < out.length; i++) out[i] = light(pos[i * 3]!, pos[i * 3 + 1]!, pos[i * 3 + 2]!, nor[i * 3]!, nor[i * 3 + 1]!, nor[i * 3 + 2]!);
		return out;
	});
}
