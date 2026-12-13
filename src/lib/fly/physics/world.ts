// src/lib/fly/physics/world.ts
// Rapier (WASM) rigid-body world, headless-capable (works in node and in the browser). Zero gravity: the game applies its own forces.
// Local, ship-centred coordinates only (floating origin), so f32 precision is millimetres.
import type { Q, V3 } from './rigidbody';
type Rapier = typeof import('@dimforge/rapier3d-compat');
let lib: Promise<Rapier> | null = null;
export const loadRapier = (): Promise<Rapier> => (lib ??= import('@dimforge/rapier3d-compat').then(async (m) => { const R = (m as unknown as { default?: Rapier }).default ?? (m as unknown as Rapier); await (R as unknown as { init: () => Promise<void> }).init(); return R; }));

export type Shape = { kind: 'box'; h: V3 } | { kind: 'ball'; r: number } | { kind: 'cylinderZ'; r: number; halfLen: number };
export interface StaticPart { shape: Shape; pos: V3; q?: Q }
export interface BodyOpts { pos: V3; vel?: V3; w?: V3; q?: Q; mass: number; shape: Shape; restitution?: number; friction?: number }
export interface Snapshot { pos: V3; vel: V3; w: V3; q: Q }

export class PhysicsWorld {
	private world; private bodies = new Map<string, import('@dimforge/rapier3d-compat').RigidBody>();
	private constructor(private R: Rapier) { this.world = new R.World({ x: 0, y: 0, z: 0 }); this.world.timestep = 1 / 60; }
	static async create() { return new PhysicsWorld(await loadRapier()); }
	private collider(s: Shape) {
		const R = this.R; if (s.kind === 'box') return R.ColliderDesc.cuboid(s.h[0], s.h[1], s.h[2]); if (s.kind === 'ball') return R.ColliderDesc.ball(s.r);
		return R.ColliderDesc.cylinder(s.halfLen, s.r).setRotation({ x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 }); // Rapier cylinders run along Y; rotate to Z
	}
	/** A fixed structure made of several parts. */
	addStatic(id: string, parts: StaticPart[], restitution = 0.3, friction = 0.4) {
		const rb = this.world.createRigidBody(this.R.RigidBodyDesc.fixed()); this.bodies.set(id, rb);
		for (const p of parts) { const d = this.collider(p.shape).setTranslation(p.pos[0], p.pos[1], p.pos[2]).setRestitution(restitution).setFriction(friction); if (p.q && p.shape.kind !== 'cylinderZ') d.setRotation({ x: p.q[0], y: p.q[1], z: p.q[2], w: p.q[3] }); this.world.createCollider(d, rb); }
	}
	addDynamic(id: string, o: BodyOpts) {
		const d = this.R.RigidBodyDesc.dynamic().setTranslation(o.pos[0], o.pos[1], o.pos[2]).setLinvel(...(o.vel ?? [0, 0, 0])).setAngvel({ x: (o.w ?? [0, 0, 0])[0], y: (o.w ?? [0, 0, 0])[1], z: (o.w ?? [0, 0, 0])[2] }).setCcdEnabled(true).setCanSleep(false);
		if (o.q) d.setRotation({ x: o.q[0], y: o.q[1], z: o.q[2], w: o.q[3] }); const rb = this.world.createRigidBody(d); this.bodies.set(id, rb);
		this.world.createCollider(this.collider(o.shape).setMass(o.mass).setRestitution(o.restitution ?? 0.3).setFriction(o.friction ?? 0.4), rb);
	}
	/** Move/rotate a fixed structure (e.g. a station tracking its orbit). */
	setPose(id: string, pos: V3, q: Q) { const b = this.bodies.get(id); if (!b) return; b.setTranslation({ x: pos[0], y: pos[1], z: pos[2] }, true); b.setRotation({ x: q[0], y: q[1], z: q[2], w: q[3] }, true); }
	remove(id: string) { const b = this.bodies.get(id); if (b) { this.world.removeRigidBody(b); this.bodies.delete(id); } }
	/** Overwrite a dynamic body's state (the game owns thrust/gravity and re-syncs each frame). */
	set(id: string, s: Partial<Snapshot>) { const b = this.bodies.get(id); if (!b) return; if (s.pos) b.setTranslation({ x: s.pos[0], y: s.pos[1], z: s.pos[2] }, true); if (s.vel) b.setLinvel({ x: s.vel[0], y: s.vel[1], z: s.vel[2] }, true); if (s.w) b.setAngvel({ x: s.w[0], y: s.w[1], z: s.w[2] }, true); if (s.q) b.setRotation({ x: s.q[0], y: s.q[1], z: s.q[2], w: s.q[3] }, true); }
	applyForce(id: string, f: V3, torque?: V3) { const b = this.bodies.get(id); if (!b) return; b.addForce({ x: f[0], y: f[1], z: f[2] }, true); if (torque) b.addTorque({ x: torque[0], y: torque[1], z: torque[2] }, true); }
	get(id: string): Snapshot { const b = this.bodies.get(id)!; const t = b.translation(), v = b.linvel(), w = b.angvel(), q = b.rotation(); return { pos: [t.x, t.y, t.z], vel: [v.x, v.y, v.z], w: [w.x, w.y, w.z], q: [q.x, q.y, q.z, q.w] }; }
	/** Advance by dt seconds in fixed sub-steps; returns the largest velocity change of the body `watch` (impact speed estimate). */
	step(dt: number, watch?: string, maxStep = 1 / 60): number {
		const n = Math.max(1, Math.ceil(dt / maxStep)), h = dt / n; this.world.timestep = h; let worst = 0;
		for (let i = 0; i < n; i++) { const before = watch ? this.get(watch).vel : [0, 0, 0]; this.world.step(); if (watch) { const a = this.get(watch).vel; worst = Math.max(worst, Math.hypot(a[0] - before[0], a[1] - before[1], a[2] - before[2])); } }
		return worst;
	}
	dispose() { this.world.free(); this.bodies.clear(); }
}
