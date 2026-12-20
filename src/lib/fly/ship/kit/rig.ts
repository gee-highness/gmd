// src/lib/fly/ship/kit/rig.ts
// One skeleton per ship. Every part is welded to exactly one bone (weight 1), so a ship stays a few draw calls while
// every hinge, ram and nozzle really moves. All geometry is authored in model space; bones are created at model-space
// pivots with no rotation, so model space IS the bind space and a mechanism only has to rotate or slide its own bone.
import type * as T from 'three';
import { bakeAO } from './ao';
export type Three = typeof import('three');
export type V3 = [number, number, number];
export type Slot = 'paint' | 'metal' | 'chrome' | 'glass' | 'glow' | 'lamp' | 'plume';

interface Part { slot: Slot; geo: T.BufferGeometry; bone: number; color: number }
interface Strut { a: T.Bone; aAt: T.Vector3; b: T.Bone; bAt: T.Vector3; barrel: T.Bone; rod: T.Bone; dir: T.Vector3; name: string; len: number; reach: number }

export class Rig {
	readonly bones: T.Bone[] = [];
	private pivots: T.Vector3[] = [];
	private parts: Part[] = [];
	private struts: Strut[] = [];
	readonly root: T.Bone;
	constructor(readonly THREE: Three) { this.root = this.make('root', null, [0, 0, 0]); }

	private make(name: string, parent: T.Bone | null, at: V3): T.Bone {
		const b = new this.THREE.Bone(); b.name = name; const p = new this.THREE.Vector3(...at);
		this.bones.push(b); this.pivots.push(p);
		if (parent) { b.position.copy(p).sub(this.pivotOf(parent)); parent.add(b); }
		return b;
	}
	/** A new bone whose pivot sits at `at` (model space), moving with `parent`. */
	/** Where exhaust leaves the ship (kit/mech engines and lift pods, and the belly lift jets): collected while building, turned into anchors by primitives.buildShip. */
	readonly nozzles: { bone: T.Bone; at: V3; r: number; kind: 'main' | 'lift' }[] = [];
	bone(name: string, at: V3, parent: T.Bone = this.root): T.Bone { return this.make(name, parent, at); }
	pivotOf(b: T.Bone): T.Vector3 { return this.pivots[this.bones.indexOf(b)]; }

	/** Weld a model-space geometry to a bone. The geometry is consumed. */
	add(slot: Slot, geo: T.BufferGeometry, bone: T.Bone = this.root, color = 0xffffff) { this.parts.push({ slot, geo, bone: this.bones.indexOf(bone), color }); }

	/** Lowest point of the solid parts welded so far (exhaust plumes are light, not structure). */
	lowest(): number {
		let low = 0;
		for (const p of this.parts) { if (p.slot === 'plume') continue; p.geo.computeBoundingBox(); low = Math.min(low, p.geo.boundingBox!.min.y); }
		return low;
	}
	/** Lowest solid point within `reach` of (x, z), or Infinity where nothing is overhead. */
	lowestUnder(x: number, z: number, reach: number): number {
		let low = Infinity; const v = new this.THREE.Vector3();
		for (const p of this.parts) { if (p.slot === 'plume' || p.slot === 'glass') continue; const at = p.geo.getAttribute('position'); for (let i = 0; i < at.count; i++) { v.fromBufferAttribute(at, i); if (v.y < low && Math.abs(v.x - x) < reach && Math.abs(v.z - z) < reach) low = v.y; } }
		return low;
	}
	/** A telescoping ram from a point on bone `a` to a point on bone `b`: barrel stays on `a`, rod on `b`, and each always aims at the other. */
	ram(name: string, a: T.Bone, aAt: V3, b: T.Bone, bAt: V3, r: number, reach = 0.72) {
		const { THREE } = this, va = new THREE.Vector3(...aAt), vb = new THREE.Vector3(...bAt), dir = vb.clone().sub(va), len = dir.length();
		if (len < 1e-5) return;
		dir.normalize();
		const barrel = this.bone(`${name}.barrel`, aAt, a), rod = this.bone(`${name}.rod`, bAt, b);
		const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
		const piece = (slot: Slot, radius: number, length: number, from: T.Vector3, sign: number, bone: T.Bone, color: number) => {
			const g = new THREE.CylinderGeometry(radius, radius, length, 10); g.translate(0, (sign * length) / 2, 0); g.applyQuaternion(q); g.translate(from.x, from.y, from.z); this.add(slot, g, bone, color);
		};
		piece('metal', r, len * reach, va, 1, barrel, 0x3a414c);
		piece('chrome', r * 0.55, len * reach, vb, -1, rod, 0xdfe6ee);
		for (const [p, bone] of [[va, barrel], [vb, rod]] as const) { const g = new THREE.SphereGeometry(r * 1.35, 8, 6); g.translate(p.x, p.y, p.z); this.add('metal', g, bone, 0x2a2f37); }
		this.struts.push({ a, aAt: va.clone().sub(this.pivotOf(a)), b, bAt: vb.clone().sub(this.pivotOf(b)), barrel, rod, dir: dir.clone(), name, len, reach });
	}

	/** Matrix of a bone in the rig's own space (independent of where the ship is in the world). */
	private local(b: T.Bone, out: T.Matrix4): T.Matrix4 {
		out.identity();
		for (let o: T.Object3D | null = b; o && (o as T.Bone).isBone; o = o.parent) { o.updateMatrix(); out.premultiply(o.matrix); }
		return out;
	}
	/** Re-aim every ram after bones have moved. Call once per pose change. */
	solveRams() {
		const { THREE } = this, m = new THREE.Matrix4(), pa = new THREE.Vector3(), pb = new THREE.Vector3(), d = new THREE.Vector3(), q = new THREE.Quaternion(), pq = new THREE.Quaternion(), s = new THREE.Vector3(), t = new THREE.Vector3();
		for (const st of this.struts) {
			pa.copy(st.aAt).applyMatrix4(this.local(st.a, m)); pb.copy(st.bAt).applyMatrix4(this.local(st.b, m)); d.copy(pb).sub(pa).normalize();
			q.setFromUnitVectors(st.dir, d);
			for (const [bone, parent] of [[st.barrel, st.a], [st.rod, st.b]] as const) { this.local(parent, m).decompose(t, pq, s); bone.quaternion.copy(pq).invert().multiply(q); }
		}
	}
	/** Current pin-to-pin length of every ram (used to check that no rod ever leaves its barrel or bottoms out). */
	ramLengths(): number[] {
		const m = new this.THREE.Matrix4();
		return this.struts.map((st) => st.aAt.clone().applyMatrix4(this.local(st.a, m)).distanceTo(st.bAt.clone().applyMatrix4(this.local(st.b, m))));
	}

	/** For each ram, its current length against what its barrel and rod allow: 0 = bottomed out, 1 = rod about to leave the barrel. */
	ramStrokes(): { name: string; stroke: number }[] { return this.ramLengths().map((l, i) => { const st = this.struts[i]; return { name: st.name, stroke: (l / st.len - st.reach) / st.reach }; }); }
	/** Merge the welded parts into one SkinnedMesh per material slot, all sharing this skeleton. */
	build(materials: Record<Slot, T.Material>): T.Group {
		const { THREE } = this, group = new THREE.Group();
		group.add(this.root); group.updateMatrixWorld(true);
		const skeleton = new THREE.Skeleton(this.bones);
		const bySlot = new Map<Slot, Part[]>();
		for (const p of this.parts) { let l = bySlot.get(p.slot); if (!l) bySlot.set(p.slot, (l = [])); l.push(p); }
		const c = new THREE.Color();
		for (const [slot, list] of bySlot) {
			const flat = list.map((p) => { const g = p.geo.index ? p.geo.toNonIndexed() : p.geo; if (g !== p.geo) p.geo.dispose(); if (!g.attributes.normal) g.computeVertexNormals(); return g; });
			const total = flat.reduce((n, g) => n + g.attributes.position.count, 0);
			const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), uv = new Float32Array(total * 2), col = new Float32Array(total * 3), si = new Uint16Array(total * 4), sw = new Float32Array(total * 4);
			let at = 0;
			flat.forEach((g, i) => {
				const n = g.attributes.position.count, part = list[i]; c.set(part.color);
				pos.set((g.attributes.position.array as Float32Array).subarray(0, n * 3), at * 3); nor.set((g.attributes.normal.array as Float32Array).subarray(0, n * 3), at * 3);
				for (let v = at; v < at + n; v++) {
					col[v * 3] = c.r; col[v * 3 + 1] = c.g; col[v * 3 + 2] = c.b; si[v * 4] = part.bone; sw[v * 4] = 1;
					// box-mapped UVs, 2.5 m per texture tile, so panel grain keeps one scale on every ship
					const ax = Math.abs(nor[v * 3]), ay = Math.abs(nor[v * 3 + 1]), az = Math.abs(nor[v * 3 + 2]), x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
					uv[v * 2] = (ay >= ax && ay >= az ? x : ax >= az ? z : x) / 2.5; uv[v * 2 + 1] = (ay >= ax && ay >= az ? z : y) / 2.5;
				}
				at += n; g.dispose();
			});
			const geo = new THREE.BufferGeometry();
			geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
			geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
			const mesh = new THREE.SkinnedMesh(geo, materials[slot]); mesh.name = slot; mesh.frustumCulled = false;
			group.add(mesh); mesh.updateMatrixWorld(true); mesh.bind(skeleton);
		}
		// crevices and gaps receive less light: baked into the vertex colours of everything solid
		const solid = (group.children as T.SkinnedMesh[]).filter((m) => m.name === 'paint' || m.name === 'metal' || m.name === 'chrome');
		bakeAO(solid.map((m) => ({ pos: m.geometry.getAttribute('position').array as Float32Array, nor: m.geometry.getAttribute('normal').array as Float32Array }))).forEach((ao, i) => {
			const col = solid[i]!.geometry.getAttribute('color').array as Float32Array;
			for (let v = 0; v < ao.length; v++) { col[v * 3]! *= ao[v]!; col[v * 3 + 1]! *= ao[v]!; col[v * 3 + 2]! *= ao[v]!; }
		});
		this.parts = [];
		return group;
	}
}
