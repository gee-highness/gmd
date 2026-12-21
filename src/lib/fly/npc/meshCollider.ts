// src/lib/fly/npc/meshCollider.ts - keeps points outside a mesh by its real surface (nearest vertex and its normal), not by a stand-in ball or capsule.

export interface MeshCollider { /** moves the point at p[i..i+2] out to `margin` above the surface if it is under it and near it; true if it moved */ push: (p: Float32Array | number[], i: number) => boolean }

const CELL = 0.02, REACH = 0.045;

export function meshCollider(pos: ArrayLike<number>, nrm: ArrayLike<number>, margin: number, keep: (x: number, y: number, z: number) => boolean = () => true): MeshCollider {
	const grid = new Map<number, number[]>(), lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], key = (x: number, y: number, z: number) => ((x + 512) * 1024 + (y + 512)) * 1024 + (z + 512);
	for (let v = 0; v < pos.length / 3; v++) {
		const x = pos[v * 3]!, y = pos[v * 3 + 1]!, z = pos[v * 3 + 2]!; if (!keep(x, y, z)) continue;
		lo[0] = Math.min(lo[0]!, x); lo[1] = Math.min(lo[1]!, y); lo[2] = Math.min(lo[2]!, z); hi[0] = Math.max(hi[0]!, x); hi[1] = Math.max(hi[1]!, y); hi[2] = Math.max(hi[2]!, z);
		const k = key(Math.floor(x / CELL), Math.floor(y / CELL), Math.floor(z / CELL)); const c = grid.get(k); if (c) c.push(v); else grid.set(k, [v]);
	}
	return {
		push(p, i) {
			const x = p[i]!, y = p[i + 1]!, z = p[i + 2]!;
			if (x < lo[0]! - REACH || x > hi[0]! + REACH || y < lo[1]! - REACH || y > hi[1]! + REACH || z < lo[2]! - REACH || z > hi[2]! + REACH) return false; // farther than the reach from every vertex: nothing to find (most strand nodes)
			const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL), cz = Math.floor(z / CELL);
			let best = -1, bd = REACH * REACH;
			for (let r = 0; r <= 2; r++) {
				if (best >= 0 && bd <= (r - 1) * CELL * ((r - 1) * CELL)) break; // nothing further out can be nearer
				for (let a = cx - r; a <= cx + r; a++) for (let b = cy - r; b <= cy + r; b++) for (let c = cz - r; c <= cz + r; c += Math.abs(a - cx) === r || Math.abs(b - cy) === r || r === 0 ? 1 : 2 * r) { // only the shell of cells at distance r
					const cell = grid.get(key(a, b, c)); if (!cell) continue;
					for (const v of cell) { const d = (pos[v * 3]! - x) ** 2 + (pos[v * 3 + 1]! - y) ** 2 + (pos[v * 3 + 2]! - z) ** 2; if (d < bd) { bd = d; best = v; } }
				}
			}
			if (best < 0) return false;
			const nx = nrm[best * 3]!, ny = nrm[best * 3 + 1]!, nz = nrm[best * 3 + 2]!, out = (x - pos[best * 3]!) * nx + (y - pos[best * 3 + 1]!) * ny + (z - pos[best * 3 + 2]!) * nz;
			if (out >= margin) return false;
			p[i] = x + nx * (margin - out); p[i + 1] = y + ny * (margin - out); p[i + 2] = z + nz * (margin - out); return true;
		},
	};
}
