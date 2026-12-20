// src/lib/fly/npc/shape.ts
// Body and face sliders. Each one moves the vertices inside a soft region of the rest pose. The suit is the body surface itself,
// so whatever the sliders do, the suit (and everything measured from it) follows. Regions come from Anatomy Studio.
import type { Shape, ShapeKey } from './look';

type Axis = 'x' | 'y' | 'z';
// centre and radius in model metres: x sideways, y up, z forward. `pair` mirrors the region to both sides.
interface Region { c: [number, number, number]; r: [number, number, number]; pair?: boolean }
const R = (c: [number, number, number], r: [number, number, number], pair?: boolean): Region => ({ c, r, pair });
interface Morph { region: Region; kind: 'scale' | 'shift'; amount: number; axes: Axis[]; side?: 1 | -1 }
const M = (region: Region, kind: Morph['kind'], amount: number, axes: Axis[]): Morph => ({ region, kind, amount, axes });

export const MORPHS = {
	shoulders: M(R([0, 1.45, 0], [0.3, 0.05, 9]), 'scale', 0.12, ['x']),
	chest: M(R([0.095, 1.31, 0.08], [0.065, 0.065, 0.08], true), 'scale', 0.3, ['x', 'y', 'z']),
	waist: M(R([0, 1.08, 0], [0.24, 0.06, 0.2]), 'scale', 0.2, ['x', 'z']),
	belly: M(R([0, 1.03, 0.09], [0.1, 0.08, 0.08]), 'scale', 0.35, ['x', 'y', 'z']),
	hips: M(R([0, 0.95, 0], [0.3, 0.12, 0.22]), 'scale', 0.13, ['x', 'z']),
	glutes: M(R([0.1, 0.9, -0.12], [0.13, 0.12, 0.13], true), 'scale', 0.2, ['x', 'y', 'z']),
	thighs: M(R([0.12, 0.62, 0], [0.1, 0.17, 0.1], true), 'scale', 0.18, ['x', 'z']),
	calves: M(R([0.11, 0.3, 0], [0.07, 0.14, 0.07], true), 'scale', 0.22, ['x', 'z']),
	arms: M(R([0.34, 1.33, 0], [0.14, 0.14, 0.14], true), 'scale', 0.25, ['x', 'y', 'z']),
	neck: M(R([0, 1.52, 0], [0.07, 0.035, 0.07]), 'scale', 0.18, ['x', 'z']),
	head: M(R([0, 1.66, 0], [0.14, 0.14, 0.14]), 'scale', 0.12, ['x', 'y', 'z']),
	jaw: M(R([0, 1.575, 0.045], [0.09, 0.022, 0.08]), 'scale', 0.14, ['x']),
	chin: M(R([0, 1.562, 0.085], [0.022, 0.015, 0.03]), 'shift', 0.008, ['z']),
	noseSize: M(R([0, 1.618, 0.095], [0.015, 0.018, 0.025]), 'scale', 0.22, ['x', 'y', 'z']),
	noseWidth: M(R([0, 1.618, 0.095], [0.015, 0.018, 0.025]), 'scale', 0.3, ['x']),
	lips: M(R([0, 1.59, 0.085], [0.022, 0.01, 0.025]), 'scale', 0.3, ['y', 'z']),
	cheeks: M(R([0.045, 1.615, 0.065], [0.022, 0.018, 0.035], true), 'shift', 0.006, ['x']),
} as Record<ShapeKey, Morph>;

// Anatomy Studio regions, kept in its own frame (x right, y back, z up) and turned into model space here.
const SR: Record<string, [number, number, number, number, number, number, number]> = {
	bust: [0.105, -0.09, 1.30, 0.06, 0.09, 0.075, 1], bustlow: [0.105, -0.10, 1.25, 0.06, 0.09, 0.05, 1], bustup: [0.105, -0.08, 1.36, 0.06, 0.09, 0.05, 1], glutes: [0.10, 0.14, 0.90, 0.13, 0.13, 0.12, 1],
	chest: [0.085, -0.09, 1.33, 0.06, 0.08, 0.05, 1], facewide: [0, -0.04, 1.585, 0.11, 0.09, 0.042, 0], facefull: [0.047, -0.048, 1.572, 0.028, 0.045, 0.028, 1], cheekfull: [0.038, -0.068, 1.592, 0.018, 0.028, 0.018, 1],
	forehead: [0, -0.068, 1.678, 0.05, 0.035, 0.022, 0], eye: [0.030, -0.062, 1.630, 0.014, 0.022, 0.009, 1], eyeout: [0.047, -0.058, 1.631, 0.010, 0.022, 0.008, 1], mouth: [0, -0.078, 1.570, 0.03, 0.028, 0.012, 0],
	corner: [0.025, -0.070, 1.570, 0.008, 0.022, 0.007, 1], upperlip: [0, -0.087, 1.5755, 0.017, 0.012, 0.0055, 0], lowerlip: [0, -0.084, 1.5635, 0.019, 0.012, 0.0060, 0], notip: [0, -0.097, 1.598, 0.008, 0.011, 0.008, 0],
	alar: [0.013, -0.088, 1.596, 0.007, 0.011, 0.008, 1], bridge: [0, -0.088, 1.628, 0.008, 0.012, 0.013, 0], lowerface: [0, -0.04, 1.545, 0.09, 0.08, 0.026, 0], browr: [0, -0.084, 1.650, 0.045, 0.02, 0.010, 0],
	lid: [0.030, -0.074, 1.642, 0.016, 0.012, 0.006, 1], ribs: [0, 0, 1.2, 0.2, 0.15, 0.08, 0],
};
const ST = (region: string, kind: 'scale' | 'shift', amount: number, axes: string, side?: 1 | -1): Morph => {
	const [cx, cy, cz, rx, ry, rz, sym] = SR[region];
	return { region: R([cx, cz, -cy], [rx, rz, ry], !!sym), kind, amount, axes: [...axes].map((a) => (a === 'y' ? 'z' : a === 'z' ? 'y' : 'x')) as Axis[], side };
};
Object.assign(MORPHS, {
	bust_size: ST('bust', 'scale', 0.5, 'xyz'), bust_width: ST('bust', 'scale', 0.4, 'x'), bust_height2: ST('bust', 'scale', 0.35, 'z'), bust_depth: ST('bust', 'scale', 0.6, 'y'),
	bust_lift: ST('bust', 'shift', 0.05, 'z'), bust_spread: ST('bust', 'shift', 0.04, 'x'), bust_fwd: ST('bust', 'shift', 0.04, 'y'), bust_sag: ST('bustlow', 'shift', 0.05, 'z'),
	bust_upper: ST('bustup', 'scale', 0.6, 'xyz'), bust_lower: ST('bustlow', 'scale', 0.6, 'xyz'), bustL: ST('bust', 'scale', 0.5, 'xyz', 1), bustR: ST('bust', 'scale', 0.5, 'xyz', -1),
	pecs: ST('chest', 'shift', 0.022, 'y'), ribs: ST('ribs', 'scale', 0.15, 'xy'), glute_lift: ST('glutes', 'shift', 0.03, 'z'),
	face_width: ST('facewide', 'scale', 0.16, 'x'), face_full: ST('facefull', 'shift', 0.006, 'x'), cheek_full: ST('cheekfull', 'shift', -0.005, 'y'), forehead: ST('forehead', 'shift', -0.005, 'y'), lower_face: ST('lowerface', 'scale', 0.12, 'x'),
	brow_ridge: ST('browr', 'shift', 0.004, 'y'), eye_size: ST('eye', 'scale', 0.18, 'z'), eye_tilt: ST('eyeout', 'shift', 0.004, 'z'), eye_depth: ST('eye', 'shift', 0.003, 'y'), eye_gap: ST('eye', 'shift', 0.004, 'x'), lid_fold: ST('lid', 'shift', 0.003, 'z'),
	nose_tip: ST('notip', 'shift', 0.006, 'y'), nose_alar: ST('alar', 'scale', 0.3, 'x'), nose_bridge: ST('bridge', 'shift', 0.004, 'y'),
	mouth_width: ST('mouth', 'scale', 0.16, 'x'), smile: ST('corner', 'shift', 0.0055, 'z'), lip_up: ST('upperlip', 'shift', 0.006, 'y'), lip_low: ST('lowerlip', 'shift', 0.006, 'y'), lip_rise: ST('upperlip', 'shift', 0.004, 'z'),
});

// body sliders were too faint to see at full travel (owner, 19 Dec 2026: "not affecting the body"), so the body ones travel further
for (const k of ['shoulders', 'chest', 'waist', 'belly', 'hips', 'glutes', 'thighs', 'calves', 'arms', 'neck', 'bust_size', 'bust_width', 'bust_height2', 'bust_depth', 'bust_lift', 'bust_spread', 'bust_fwd', 'bust_sag', 'bust_upper', 'bust_lower', 'bustL', 'bustR', 'pecs', 'ribs', 'glute_lift'] as ShapeKey[]) MORPHS[k].amount *= 1.7;

const falloff = (d: number, r: number) => Math.max(0, (Math.exp(-0.5 * (d / r) * (d / r)) - 0.044) / 0.956);

/** Smooth normals for moved vertices (the stored ones belong to the unshaped body, so shaping would not change the shading). Vertices at the same place share one. */
export function recomputeNormals(pos: Float32Array, idx: ArrayLike<number>): Float32Array {
	const out = new Float32Array(pos.length), sums = new Map<string, [number, number, number]>(), key = (i: number) => `${Math.round(pos[i * 3] * 2e4)},${Math.round(pos[i * 3 + 1] * 2e4)},${Math.round(pos[i * 3 + 2] * 2e4)}`;
	for (let t = 0; t < idx.length; t += 3) {
		const a = idx[t], b = idx[t + 1], c = idx[t + 2];
		const ux = pos[b * 3] - pos[a * 3], uy = pos[b * 3 + 1] - pos[a * 3 + 1], uz = pos[b * 3 + 2] - pos[a * 3 + 2], vx = pos[c * 3] - pos[a * 3], vy = pos[c * 3 + 1] - pos[a * 3 + 1], vz = pos[c * 3 + 2] - pos[a * 3 + 2];
		const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; // area weighted
		for (const i of [a, b, c]) { const k = key(i); let s = sums.get(k); if (!s) { s = [0, 0, 0]; sums.set(k, s); } s[0] += nx; s[1] += ny; s[2] += nz; }
	}
	for (let i = 0; i < pos.length / 3; i++) { const s = sums.get(key(i)); if (!s) continue; const l = Math.hypot(s[0], s[1], s[2]) || 1; out[i * 3] = s[0] / l; out[i * 3 + 1] = s[1] / l; out[i * 3 + 2] = s[2] / l; }
	return out;
}

/** Returns a new position array; `base` is never changed. */
export function applyShape(base: Float32Array, shape: Shape): Float32Array {
	const out = new Float32Array(base);
	for (const key of Object.keys(MORPHS) as ShapeKey[]) {
		const t = shape[key];
		if (!t) continue;
		const { region, kind, amount, axes, side: only } = MORPHS[key], [cx0, cy, cz] = region.c, [rx, ry, rz] = region.r;
		for (const side of region.pair ? [1, -1] : [0]) {
			if (only && side !== only) continue;
			const cx = side ? side * cx0 : cx0;
			for (let i = 0; i < base.length; i += 3) {
				const x = base[i], y = base[i + 1], z = base[i + 2], w = falloff(x - cx, rx) * falloff(y - cy, ry) * falloff(z - cz, rz);
				if (w < 0.002) continue;
				const f = t * amount * w;
				for (const a of axes) {
					if (a === 'x') out[i] += kind === 'scale' ? (x - cx) * f : (side || 1) * f;
					else if (a === 'y') out[i + 1] += kind === 'scale' ? (y - cy) * f : f;
					else out[i + 2] += kind === 'scale' ? (z - cz) * f : f;
				}
			}
		}
	}
	return out;
}
