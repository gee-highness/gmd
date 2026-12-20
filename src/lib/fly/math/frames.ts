// Double-precision quaternion, floating origin and a frame graph (body-fixed → ship-local and so on). Vector helpers live in worlds/frames.
import { type V3, add, cross, scale, sub, norm } from '../worlds/frames';

export type Quat = [number, number, number, number]; // x y z w
export const IDENTITY: Quat = [0, 0, 0, 1];
export const fromAxisAngle = (axis: V3, angle: number): Quat => { const n = norm(axis) || 1, s = Math.sin(angle / 2) / n; return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(angle / 2)]; };
export const mulQ = (a: Quat, b: Quat): Quat => [
	a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
	a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
export const conj = (q: Quat): Quat => [-q[0], -q[1], -q[2], q[3]];
export function rotate(q: Quat, v: V3): V3 { const u: V3 = [q[0], q[1], q[2]], t = scale(cross(u, v), 2); return add(add(v, scale(t, q[3])), cross(u, t)); }

/** A frame placed in its parent: where its origin is and how it is turned. */
export interface Frame { parent: string | null; pos: V3; rot: Quat }
export function createFrameGraph() {
	const frames = new Map<string, Frame>();
	const toRoot = (id: string, p: V3): V3 => { for (let f = frames.get(id); f; f = f.parent ? frames.get(f.parent) : undefined) p = add(rotate(f.rot, p), f.pos); return p; };
	const fromRoot = (id: string, p: V3): V3 => { const chain: Frame[] = []; for (let f = frames.get(id); f; f = f.parent ? frames.get(f.parent) : undefined) chain.push(f); for (const f of chain.reverse()) p = rotate(conj(f.rot), sub(p, f.pos)); return p; };
	return {
		set(id: string, f: Frame): void { for (let p = f.parent; p; p = frames.get(p)?.parent ?? null) if (p === id) throw new Error('frame cycle'); frames.set(id, f); },
		/** Express a point given in frame `from` in frame `to`. */
		convert(p: V3, from: string, to: string): V3 { return fromRoot(to, toRoot(from, p)); },
	};
}

/** Floating origin: keeps render coordinates small by shifting the origin whenever the camera wanders past `limit` metres. */
export function createOrigin(limit = 4096) {
	let origin: V3 = [0, 0, 0];
	return {
		get origin(): V3 { return origin; },
		local(world: V3): V3 { return sub(world, origin); },
		/** Returns the shift applied (to move already-placed objects by), or null when nothing moved. */
		follow(world: V3): V3 | null { if (norm(sub(world, origin)) <= limit) return null; const d = sub(world, origin); origin = [...world] as V3; return d; },
	};
}
