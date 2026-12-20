// Builds the game's character pack from the private Anatomy Studio models. Offline; reads the source folder, never writes to it.
//   node scripts/fly-people-build.mjs [sourceDir]
// Output: public/fly/people/private/ (git-ignored: these models stay on this machine).
// The body below the neck is exported as one smoothed, untextured "suit" surface, so no nude geometry or texture ever ships.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

globalThis.self = globalThis;
const here = path.dirname(fileURLToPath(import.meta.url));
const SRC = process.argv[2] ?? 'D:/Code/studio-data/anatomy';
const OUT = path.join(here, '..', 'public', 'fly', 'people', 'private');
mkdirSync(path.join(OUT, 'tex'), { recursive: true });

const HAIR = { Bang: 'hair-bang', Bun: 'hair-bun', Hair_Base: 'hair-long', Real_Hair: 'hair-loose' };

async function load(file) {
	const b = readFileSync(file);
	const gltf = await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '');
	return gltf.scene;
}

// The same two rest-pose fixes Anatomy Studio applies on load (viewer/app.js): the armature is Z-up, and the feet stand on tiptoe.
function fixRig(root) {
	root.updateMatrixWorld(true);
	const skins = [];
	root.traverse((o) => { if (o.isSkinnedMesh) skins.push(o); });
	const sk0 = skins[0].skeleton, top = sk0.bones.find((b) => !b.parent || !b.parent.isBone), arm = top.parent;
	const Rm = root.matrixWorld.clone(), Kw = Rm.clone().multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2)).multiply(Rm.clone().invert());
	const Pw = arm.parent ? arm.parent.matrixWorld.clone() : new THREE.Matrix4(), X = Pw.clone().invert().multiply(Kw).multiply(Pw);
	arm.updateMatrix(); arm.matrix.premultiply(X); arm.matrix.decompose(arm.position, arm.quaternion, arm.scale); arm.updateMatrixWorld(true);
	new Set(skins.map((m) => m.skeleton)).forEach((sk) => sk.calculateInverses());
	for (const m of skins) { m.removeFromParent(); root.add(m); m.position.set(0, 0, 0); m.quaternion.identity(); m.scale.set(1, 1, 1); m.updateMatrixWorld(true); m.bind(m.skeleton, new THREE.Matrix4()); }
	root.updateMatrixWorld(true);

	const bones = sk0.bones, named = (n) => bones.find((b) => b.name === n), world = (o) => o.getWorldPosition(new THREE.Vector3());
	const turn = (bone, angle) => {
		const r = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), angle), pq = bone.parent.getWorldQuaternion(new THREE.Quaternion()), wq = bone.getWorldQuaternion(new THREE.Quaternion());
		bone.quaternion.copy(pq.invert().multiply(r).multiply(wq)); bone.updateMatrixWorld(true);
	};
	const skin = skins.filter((m) => /Std_Skin/.test(m.material.name));
	const under = (y) => {
		const out = [], v = new THREE.Vector3();
		for (const m of skin) for (let i = 0, a = m.geometry.attributes.position; i < a.count; i++) { if (a.getY(i) > y) continue; m.getVertexPosition(i, v); out.push({ at: v.clone().applyMatrix4(m.matrixWorld), m, i }); }
		return out;
	};
	for (const s of ['L', 'R']) {
		const foot = named(`CC_Base_${s}_Foot`), toe = named(`CC_Base_${s}_ToeBase`);
		if (!foot || !toe) continue;
		const a = world(foot), t = world(toe), mine = under(a.y + 0.12).filter((p) => p.at.y < a.y && (p.at.x - a.x) ** 2 < 0.01);
		const heelSet = mine.filter((p) => p.at.z < a.z), ballSet = mine.filter((p) => Math.abs(p.at.z - t.z) < 0.02), v = new THREE.Vector3();
		const lowest = (set) => set.reduce((best, p) => { p.m.getVertexPosition(p.i, v); v.applyMatrix4(p.m.matrixWorld); return !best || v.y < best.y ? v.clone() : best; }, null);
		for (let it = 0; it < 6; it++) {
			const heel = lowest(heelSet), ball = lowest(ballSet);
			if (!heel || !ball || Math.abs(heel.y - ball.y) < 0.002) break;
			const angle = -Math.atan((heel.y - ball.y) / (ball.z - heel.z));
			turn(foot, angle); turn(toe, -angle);
		}
	}
	for (const m of skins) {
		const g = m.geometry, P = g.attributes.position, N = g.attributes.normal, J = g.attributes.skinIndex, W = g.attributes.skinWeight, sk = m.skeleton;
		const M = sk.bones.map((b, i) => new THREE.Matrix4().multiplyMatrices(b.matrixWorld, sk.boneInverses[i]).elements), e = new Float32Array(16), p = new THREE.Vector3(), n = new THREE.Vector3(), mat = new THREE.Matrix4();
		for (let i = 0; i < P.count; i++) {
			e.fill(0); let sum = 0;
			for (let c = 0; c < 4; c++) { const w = W.getComponent(i, c); if (!w) continue; const b = M[J.getComponent(i, c)]; sum += w; for (let k = 0; k < 16; k++) e[k] += b[k] * w; }
			if (!sum) continue;
			mat.fromArray(e.map((x) => x / sum));
			p.fromBufferAttribute(P, i).applyMatrix4(mat); P.setXYZ(i, p.x, p.y, p.z);
			n.fromBufferAttribute(N, i).transformDirection(mat); N.setXYZ(i, n.x, n.y, n.z);
		}
	}
	new Set(skins.map((m) => m.skeleton)).forEach((sk) => sk.calculateInverses());
	root.updateMatrixWorld(true);
	return { skins, skeleton: sk0 };
}

// Flattens one mesh (or several welded together) into plain arrays.
function collect(meshes) {
	const pos = [], nrm = [], uv = [], si = [], sw = [], idx = [];
	for (const m of meshes) {
		const g = m.geometry, a = g.attributes, base = pos.length / 3;
		for (let i = 0; i < a.position.count; i++) {
			pos.push(a.position.getX(i), a.position.getY(i), a.position.getZ(i));
			nrm.push(a.normal.getX(i), a.normal.getY(i), a.normal.getZ(i));
			uv.push(a.uv ? a.uv.getX(i) : 0, a.uv ? a.uv.getY(i) : 0);
			for (let c = 0; c < 4; c++) { si.push(a.skinIndex.getComponent(i, c)); sw.push(a.skinWeight.getComponent(i, c)); }
		}
		for (let i = 0; i < g.index.count; i++) idx.push(base + g.index.getX(i));
	}
	return { pos, nrm, uv, si, sw, idx };
}

// Removes anatomy from the body surface and rounds off the toes, before anything is written.
function smoothBody(part, boneNames, female) {
	const keys = new Map(), V = [], map = [];
	const n = part.pos.length / 3;
	for (let i = 0; i < n; i++) {
		const p = new THREE.Vector3().fromArray(part.pos, i * 3), k = `${Math.round(p.x * 4000)}_${Math.round(p.y * 4000)}_${Math.round(p.z * 4000)}`;
		let v = keys.get(k);
		if (v === undefined) {
			v = V.length; keys.set(k, v);
			let armW = 0;
			for (let c = 0; c < 4; c++) if (/Upperarm|Forearm|Hand|Thumb|Index|Mid|Ring|Pinky/.test(boneNames[part.si[i * 4 + c]])) armW += part.sw[i * 4 + c];
			V.push({ p, armW, refs: [] });
		}
		map[i] = v; V[v].refs.push(i);
	}
	const tris = [];
	for (let t = 0; t < part.idx.length; t += 3) tris.push([map[part.idx[t]], map[part.idx[t + 1]], map[part.idx[t + 2]]]);
	const near = V.map(() => new Set());
	for (const [a, b, c] of tris) { near[a].add(b).add(c); near[b].add(a).add(c); near[c].add(a).add(b); }
	const P = V.map((v) => v.p.clone()), t = new THREE.Vector3(), ss = (a, b, x) => THREE.MathUtils.smoothstep(x, a, b);
	const relax = (ids, iters, step) => {
		for (let it = 0; it < iters; it++) for (const i of ids) { if (!near[i].size) continue; t.set(0, 0, 0); for (const j of near[i]) t.add(P[j]); P[i].lerp(t.divideScalar(near[i].size), step); }
	};
	const all = V.map((_, i) => i);
	if (female) {
		// replace the tip of each breast with a quadratic surface fitted to the ring of skin around it
		const tips = [1, -1].map((side) => {
			const c = all.filter((i) => { const p = V[i].p; return p.x * side > 0.04 && p.x * side < 0.17 && p.y > 1.18 && p.y < 1.4 && p.z > 0.06 && V[i].armW < 0.3; });
			let tip = -1, most = 0;
			for (const i of c) { let m = 0; for (const j of c) if (V[i].p.distanceToSquared(V[j].p) < 64e-6) m++; if (m > most) { most = m; tip = i; } }
			return tip;
		}).filter((i) => i >= 0);
		const solve6 = (A, y) => {
			const M = A[0].map((_, i) => [...A[0].map((__, j) => A.reduce((s, r) => s + r[i] * r[j], i === j ? 1e-12 : 0)), A.reduce((s, r, k) => s + r[i] * y[k], 0)]);
			for (let i = 0; i < 6; i++) {
				let p = i; for (let k = i + 1; k < 6; k++) if (Math.abs(M[k][i]) > Math.abs(M[p][i])) p = k;
				[M[i], M[p]] = [M[p], M[i]];
				for (let k = 0; k < 6; k++) if (k !== i) { const f = M[k][i] / M[i][i]; for (let j = i; j < 7; j++) M[k][j] -= f * M[i][j]; }
			}
			return M.map((r, i) => r[6] / r[i]);
		};
		for (const tip of tips) {
			const c = P[tip].clone(), dist = P.map((p, i) => (V[i].armW < 0.3 ? p.distanceTo(c) : 9));
			const ring = P.filter((_, i) => dist[i] > 0.046 && dist[i] < 0.068);
			if (ring.length < 12) continue;
			const mid = ring.reduce((m, p) => m.add(p), new THREE.Vector3()).divideScalar(ring.length), out = c.clone().sub(mid).normalize();
			const e1 = new THREE.Vector3(0, 1, 0).cross(out).normalize(), e2 = out.clone().cross(e1);
			const local = (p) => { const d = p.clone().sub(c); return [d.dot(e1) * 20, d.dot(e2) * 20, d.dot(out)]; };
			const terms = (u, v) => [1, u, v, u * u, u * v, v * v];
			const pts = ring.map(local), k = solve6(pts.map((q) => terms(q[0], q[1])), pts.map((q) => q[2]));
			P.forEach((p, i) => { const w = 1 - ss(0.034, 0.054, dist[i]); if (!w) return; const [u, v, h] = local(p), fit = terms(u, v).reduce((s, x, j) => s + x * k[j], 0); p.addScaledVector(out, (fit - h) * w); });
		}
	}
	const groin = all.filter((i) => { const p = V[i].p; return V[i].armW < 0.3 && Math.abs(p.x) < 0.06 && p.y > 0.81 && p.y < 0.96 && p.z > -0.09; });
	relax(groin, 800, 1);
	relax(all.filter((i) => V[i].p.y < 0.075), 40, 0.6);
	// cloth spans the chest rather than following it: fill the hollows out to one rounded front
	{
		const front = all.filter((i) => V[i].armW < 0.3 && V[i].p.y > 1.14 && V[i].p.y < 1.46 && V[i].p.z > 0 && Math.abs(V[i].p.x) < 0.17);
		const peak = front.reduce((m, i) => Math.max(m, P[i].z), 0), was = front.map((i) => P[i].z);
		front.forEach((i, k) => {
			const p = P[i], tall = ss(1.14, 1.27, p.y) * (1 - ss(1.33, 1.46, p.y)), wide = 1 - 0.55 * ss(0.07, 0.17, Math.abs(p.x));
			p.z = Math.max(was[k], was[k] + (peak * 0.93 * wide - was[k]) * tall * 0.85);
		});
		relax(front, 12, 0.6);
	}
	// one light pass everywhere so the surface reads as fabric, not skin
	relax(all.filter((i) => V[i].p.y > 0.075 && V[i].armW < 0.6), 3, 0.5);
	const N = V.map(() => new THREE.Vector3()), ab = new THREE.Vector3(), ac = new THREE.Vector3();
	for (const [a, b, c] of tris) { ab.subVectors(P[b], P[a]); ac.subVectors(P[c], P[a]); ab.cross(ac); N[a].add(ab); N[b].add(ab); N[c].add(ab); }
	V.forEach((v, i) => { N[i].normalize(); for (const r of v.refs) { P[i].toArray(part.pos, r * 3); N[i].toArray(part.nrm, r * 3); } });
}

// Splits a part by a per-vertex test: a triangle goes to `yes` when all its corners pass.
function split(part, test) {
	const make = () => ({ pos: [], nrm: [], uv: [], si: [], sw: [], idx: [], seen: new Map() });
	const yes = make(), no = make();
	const add = (o, i) => {
		let k = o.seen.get(i);
		if (k !== undefined) return k;
		k = o.pos.length / 3; o.seen.set(i, k);
		o.pos.push(...part.pos.slice(i * 3, i * 3 + 3)); o.nrm.push(...part.nrm.slice(i * 3, i * 3 + 3)); o.uv.push(...part.uv.slice(i * 2, i * 2 + 2));
		o.si.push(...part.si.slice(i * 4, i * 4 + 4)); o.sw.push(...part.sw.slice(i * 4, i * 4 + 4));
		return k;
	};
	for (let t = 0; t < part.idx.length; t += 3) {
		const tri = part.idx.slice(t, t + 3), o = tri.every(test) ? yes : no;
		o.idx.push(...tri.map((i) => add(o, i)));
	}
	return [yes, no];
}

async function build(body) {
	const root = await load(path.join(SRC, 'viewer', 'model', `${body}.glb`));
	const { skins, skeleton } = fixRig(root);
	const boneNames = skeleton.bones.map((b) => b.name);
	const mat = (m) => m.material.name.replace(/\.\d+$/, '');
	const byMat = (re) => skins.filter((m) => m.skeleton.bones.length === boneNames.length && re.test(mat(m)));
	const box = new THREE.Box3();
	for (const m of skins) { m.computeBoundingBox(); box.union(m.boundingBox.clone().applyMatrix4(m.matrixWorld)); }

	const skinBody = collect(byMat(/^Std_Skin_(Body|Arm|Leg)$/));
	const armOnly = collect(byMat(/^Std_Skin_Arm$/));
	const isHand = (p) => (i) => { let h = 0; for (let c = 0; c < 4; c++) if (/Hand|Thumb|Index|Mid|Ring|Pinky/.test(boneNames[p.si[i * 4 + c]]) && !/Toe/.test(boneNames[p.si[i * 4 + c]])) h += p.sw[i * 4 + c]; return h > 0.55; };
	const [hands] = split(armOnly, isHand(armOnly));
	smoothBody(skinBody, boneNames, body === 'female');
	const [, suit] = split(skinBody, isHand(skinBody));

	const parts = [
		{ id: 'head', ...collect(byMat(/^Std_Skin_Head$/)) },
		{ id: 'hands', ...hands },
		{ id: 'suit', ...suit },
		{ id: 'eyes', ...collect(byMat(/^Std_Eye_[LR]$/)) },
		{ id: 'lashes', ...collect(byMat(/^Std_Eyelash$/)) },
		{ id: 'brows', ...collect(byMat(/Brow/)) },
		...Object.entries(HAIR).map(([name, id]) => ({ id, ...collect(skins.filter((m) => (m.name.startsWith(name) || m.parent?.name?.startsWith(name)) && /Hair|Scalp/.test(mat(m)))) })),
	].filter((p) => p.idx.length);

	const chunks = []; let at = 0;
	const push = (arr) => { const b = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength), pad = (4 - (b.length % 4)) % 4; chunks.push(b, Buffer.alloc(pad)); const o = at; at += b.length + pad; return o; };
	const manifest = {
		version: 1, ground: -box.min.y,
		bones: skeleton.bones.map((b) => ({ name: b.name, parent: skeleton.bones.indexOf(b.parent), world: b.matrixWorld.elements.map((x) => +x.toFixed(6)) })),
		parts: parts.map((p) => ({
			id: p.id, verts: p.pos.length / 3, indices: p.idx.length,
			pos: push(new Float32Array(p.pos)), nrm: push(new Float32Array(p.nrm)), uv: push(new Float32Array(p.uv)),
			si: push(new Uint8Array(p.si)), sw: push(new Uint8Array(p.sw.map((w) => Math.round(w * 255)))), idx: push(new Uint16Array(p.idx)),
		})),
	};
	writeFileSync(path.join(OUT, `${body}.json`), JSON.stringify(manifest));
	writeFileSync(path.join(OUT, `${body}.bin`), Buffer.concat(chunks));
	console.log(body, 'parts:', parts.map((p) => `${p.id}=${p.pos.length / 3}`).join(' '), `bin ${(at / 1024).toFixed(0)} KB`);
}

for (const body of ['female', 'male']) await build(body);
execFileSync('python', ['-I', path.join(here, 'fly-people-textures.py'), path.join(SRC, 'import_zip', 'textures'), path.join(OUT, 'tex')], { stdio: 'inherit' });
writeFileSync(path.join(OUT, 'index.json'), JSON.stringify({ bodies: ['female', 'male'] }));
