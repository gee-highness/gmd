// src/lib/fly/hud/orbitGlobe.ts
// The numbers and lines behind the little holographic globe: the orbit you are on, seen from a fixed tilt. Positions are from
// the world's centre in axes that do not turn with it, z along its pole.
type V3 = [number, number, number];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const scale = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k], add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

export interface OrbitView {
	/** points along the path, metres from the centre */ path: V3[];
	/** lowest and highest height above the mean radius, m (highest is null when you are leaving for good) */ low: number; high: number | null;
	/** true when the path never dips to the ground */ clear: boolean;
}
export function orbitView(pos: V3, vel: V3, mu: number, radius: number, n = 72): OrbitView {
	const r = len(pos), h = cross(pos, vel), H = len(h);
	const e = add(scale(cross(vel, h), 1 / mu), scale(pos, -1 / r)), ecc = len(e), p = (H * H) / mu;
	if (H < 1e-6 * r * Math.max(1, len(vel))) return { path: [pos, scale(pos, radius / r)], low: -radius, high: r - radius, clear: false }; // straight up or down
	const P = ecc > 1e-6 ? scale(e, 1 / ecc) : scale(pos, 1 / r), Q = scale(cross(h, P), 1 / H);
	const low = p / (1 + ecc) - radius, high = ecc < 0.999 ? p / (1 - ecc) - radius : null;
	const limit = ecc < 0.999 ? Math.PI : Math.acos(-1 / Math.max(ecc, 1)) * 0.92;
	const path: V3[] = [];
	for (let i = 0; i <= n; i++) {
		const a = -limit + (2 * limit * i) / n, d = p / (1 + ecc * Math.cos(a));
		if (d > 0 && d < radius * 8) path.push(add(scale(P, d * Math.cos(a)), scale(Q, d * Math.sin(a))));
	}
	return { path, low, high, clear: low > 0 };
}

/** Flatten a point for the screen: turned and tipped toward the viewer; `front` is false behind the globe. */
export function project(v: V3, spin: number, tilt = 0.42): { x: number; y: number; front: boolean } {
	const c = Math.cos(spin), s = Math.sin(spin), x = v[0] * c - v[1] * s, y = v[0] * s + v[1] * c, z = v[2];
	const up = z * Math.cos(tilt) - y * Math.sin(tilt), depth = y * Math.cos(tilt) + z * Math.sin(tilt);
	return { x, y: -up, front: depth <= 0 };
}
