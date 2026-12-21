// src/lib/fly/npc/character.ts
// Builds a posed, clothed, rigged person from the character pack and a Look. Used for the player and every NPC.
import type * as T from 'three';
import type { Look } from './look';
import { applyShape, recomputeNormals } from './shape';
import { CUTS, beardArea, clothAt, hairline, limbOf, panelCuts } from './outfit';
import { slice, type Surface } from './slice';
import { PACK_URL, loadPack, type PackBody, type PackPart } from './pack';
import { createMover, type Mover } from './anim';
import { buildHair, type HairRig } from './hair';
import { buildCyber, type CyberRig } from './cyber/build';
import { drawable } from './cyber/approval';
import { loadChassis, machineIndices, shapedChassis, type Chassis } from './chassis';
import { bootRim, loadBoot, type BootData } from './boot';
import { buildGarments, dressed } from './garments';
import { statsOf, blankOrganic, type Build as CyberBuild } from './cyber/catalog';

type Three = typeof import('three');
export interface Character { group: T.Group; /** standing: breathing, sway, a look round */ tick: (seconds: number) => void; /** walking or standing on a floor */ move: Mover['update']; /** the cyborg body's numbers (null in other outfits) */ cyber: CyberBuild | null; /** tell the hardware what the body is doing: jets firing, working hard, in the air */ drive: (d: { jet?: number; effort?: number; air?: boolean }) => void; dispose: () => void }

const CAPS = ['none', 'buzz', 'short'];
const MODEL_HEIGHT = 1.7;

interface Textures { head: T.Texture; headN: T.Texture; hands: T.Texture; hair: T.Texture; brow: T.Texture; lash: T.Texture; eye: HTMLImageElement; mean: Record<string, number[]> }
const texCache = new Map<string, Promise<Textures | null>>();
function loadTextures(THREE: Three, base: string): Promise<Textures | null> {
	let p = texCache.get(base);
	if (!p) {
		const dir = `${base}tex/`, loader = new THREE.TextureLoader();
		const tex = async (f: string, srgb = true) => { const t = await loader.loadAsync(dir + f); t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 4; return t; };
		p = (async () => {
			try {
				const [head, headN, hands, hair, brow, lash, eye, mean] = await Promise.all([
					tex('head.jpg'), tex('head-n.jpg', false), tex('hands.jpg'), tex('hair.png'), tex('brow.png'), tex('lash.png'),
					new THREE.ImageLoader().loadAsync(`${dir}eye.jpg`), fetch(`${dir}mean.json`).then((r) => r.json()),
				]);
				return { head, headN, hands, hair, brow, lash, eye, mean };
			} catch { return null; }
		})();
		texCache.set(base, p);
		void p.then((r) => { if (!r) texCache.delete(base); });
	}
	return p;
}

/** The PBR maps of a plate finish (albedo, normal, and one occlusion/roughness/metal map), tiled; made by art/make_pbr.py. */
export interface Finish { albedo: T.Texture; normal: T.Texture; orm: T.Texture }
const finCache = new Map<string, Promise<Finish | null>>();
function loadFinish(THREE: Three, base: string, name: string): Promise<Finish | null> {
	const k = `${base}|${name}`; let p = finCache.get(k);
	if (!p) {
		const loader = new THREE.TextureLoader(), tex = async (kind: string, srgb: boolean) => { const t = await loader.loadAsync(`${base}tex/pbr/${name}-${kind}.png`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8; return t; };
		p = Promise.all([tex('albedo', true), tex('normal', false), tex('orm', false)]).then(([albedo, normal, orm]) => ({ albedo, normal, orm })).catch(() => null);
		finCache.set(k, p); void p.then((r) => { if (!r) finCache.delete(k); });
	}
	return p;
}

/** Iris tinted, white of the eye left alone. */
function eyeTexture(THREE: Three, img: HTMLImageElement, colour: string): T.Texture {
	const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
	const g = c.getContext('2d')!; g.drawImage(img, 0, 0);
	const d = g.getImageData(0, 0, c.width, c.height), a = d.data, t = [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16) / 255);
	for (let i = 0; i < a.length; i += 4) {
		const v = Math.max(a[i], a[i + 1], a[i + 2]) / 255, f = Math.min(1, Math.max(0, (0.78 - v) / 0.23));
		for (let k = 0; k < 3; k++) a[i + k] *= 1 + (t[k] * 1.6 - 1) * f;
	}
	g.putImageData(d, 0, 0);
	const tx = new THREE.CanvasTexture(c); tx.flipY = false; tx.colorSpace = THREE.SRGBColorSpace; return tx;
}

/** Material colour that makes a texture with the given average come out as `target`. */
function tintFor(THREE: Three, target: string, mean: number[] | undefined): T.Color {
	const c = new THREE.Color(target);
	if (mean) { const m = new THREE.Color().setRGB(mean[0], mean[1], mean[2], THREE.SRGBColorSpace); c.r /= Math.max(0.04, m.r); c.g /= Math.max(0.04, m.g); c.b /= Math.max(0.04, m.b); }
	return c;
}

export interface Built { pack: PackBody; textures: Textures; /** the Blender-built plated shell (cyborg bodies; female pack only) */ chassis?: Chassis | null; /** the PBR maps for the plates */ finish?: Finish | null; /** the boot and its PBR maps */ boot?: BootData | null; bootFinish?: Finish | null; /** the skin's PBR maps (pores, creases, blotches), shared by every bit of flesh */ skinMaps?: Finish | null; /** the maps of the fabric the garments are made of */ fabricMaps?: Finish | null }
export async function loadCharacterAssets(THREE: Three, look: Look, base = PACK_URL): Promise<Built | null> {
	const [pack, textures, chassis, finish, boot, bootFinish, skinMaps, fabricMaps] = await Promise.all([loadPack(look.build, base), loadTextures(THREE, base), look.outfit === 'cyborg' && look.build === 'female' ? loadChassis(base, look.cyber.style) : Promise.resolve(null), look.outfit === 'cyborg' ? loadFinish(THREE, base, look.cyber.metal) : Promise.resolve(null), loadBoot(look.build, base), loadFinish(THREE, base, look.boot.material), loadFinish(THREE, base, 'skin'), dressed(look.garments) ? loadFinish(THREE, base, look.garments.fabric) : Promise.resolve(null)]);
	return pack && textures ? { pack, textures, chassis, finish, boot, bootFinish, skinMaps, fabricMaps } : null;
}

export interface BuildOpts { /** 0…1: share of the full strand count (the player and the customiser use 1) */ hairDetail?: number; /** the design review: draw every part, approved or not */ showAll?: boolean }
export async function createCharacter(THREE: Three, look: Look, base = PACK_URL, opts?: BuildOpts): Promise<Character | null> {
	const assets = await loadCharacterAssets(THREE, look, base);
	return assets ? buildCharacter(THREE, look, assets, opts) : null;
}

export function buildCharacter(THREE: Three, look: Look, { pack, textures, chassis, finish, boot, bootFinish, skinMaps, fabricMaps }: Built, opts: BuildOpts = {}): Character {
	const group = new THREE.Group(), body = new THREE.Group();
	body.scale.setScalar(look.height / MODEL_HEIGHT); body.position.y = pack.ground * body.scale.y; group.add(body);
	const owned: { dispose: () => void }[] = [], own = <X extends { dispose: () => void }>(x: X) => { owned.push(x); return x; };

	// skeleton, from world matrices
	const world = pack.bones.map((b) => new THREE.Matrix4().fromArray(b.world));
	const bones = pack.bones.map((b) => { const o = new THREE.Bone(); o.name = b.name; return o; });
	const holder = new THREE.Group(); body.add(holder);
	pack.bones.forEach((b, i) => {
		const local = b.parent >= 0 ? new THREE.Matrix4().copy(world[b.parent]).invert().multiply(world[i]) : world[i];
		local.decompose(bones[i].position, bones[i].quaternion, bones[i].scale);
		(b.parent >= 0 ? bones[b.parent] : holder).add(bones[i]);
	});
	const skeleton = own(new THREE.Skeleton(bones, world.map((m) => new THREE.Matrix4().copy(m).invert())));
	const bone = (n: string) => bones.find((b) => b.name === `CC_Base_${n}`);

	const shaped = new Map<string, Float32Array>();
	const positions = (id: string) => { let p = shaped.get(id); if (!p) { p = id === 'hands' ? pack.parts.get(id)!.pos : applyShape(pack.parts.get(id)!.pos, look.shape); /* the body sliders only ever stretched the hands */ shaped.set(id, p); } return p; };

	const moved = Object.values(look.shape).some((v) => v), SHADED = ['suit', 'head', 'hands'];
	const normals = (id: string) => { const part = pack.parts.get(id)!; return moved && SHADED.includes(id) ? recomputeNormals(positions(id), part.idx) : part.nrm; };
	const skinned = (part: PackPart, pos: Float32Array, mat: T.Material, name: string, idx: ArrayLike<number> = part.idx, extra?: Record<string, T.BufferAttribute>, nrmOf?: (p: PackPart) => Float32Array) => {
		const g = own(new THREE.BufferGeometry()), w = new Float32Array(part.sw.length);
		for (let i = 0; i < w.length; i++) w[i] = part.sw[i] / 255;
		g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrmOf?.(part) ?? part.nrm, 3)); g.setAttribute('uv', new THREE.BufferAttribute(part.uv, 2));
		g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(part.si), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4));
		for (const [k, v] of Object.entries(extra ?? {})) g.setAttribute(k, v);
		g.setIndex(new THREE.BufferAttribute(new Uint16Array(idx), 1));
		const m = new THREE.SkinnedMesh(g, own(mat)); m.name = name; m.frustumCulled = false; body.add(m); m.bind(skeleton, new THREE.Matrix4()); return m;
	};
	const std = (p: T.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(p);
	const add = (id: string, mat: T.Material) => { const part = pack.parts.get(id); if (part) skinned(part, positions(id), mat, id, undefined, undefined, () => normals(id)); };

	const casual = look.outfit === 'casual', cyborg = look.outfit === 'cyborg', worn = cyborg ? (opts.showAll ? blankOrganic(look.cyber) : drawable(look.cyber)) : null, plated = cyborg && !!chassis, bothArmsFlesh = cyborg && look.cyber.organic.includes('armL') && look.cyber.organic.includes('armR');
	// one skin for all flesh (body and hands): the same maps, the same shine, the colour of the Look
	const mkSkin = (repeat: number, doubleSided: boolean) => {
		if (!skinMaps) return std({ vertexColors: repeat === 1, color: repeat === 1 ? 0xffffff : look.skin, roughness: 0.5, metalness: 0, side: doubleSided ? THREE.DoubleSide : THREE.FrontSide });
		const tx = (t: T.Texture) => { if (repeat === 1) return t; const c = own(t.clone()); c.repeat.set(repeat, repeat); c.needsUpdate = true; return c; };
		return new THREE.MeshPhysicalMaterial({ vertexColors: repeat === 1, color: repeat === 1 ? 0xffffff : new THREE.Color(look.skin).multiplyScalar(0.68 / 0.93), map: tx(skinMaps.albedo), normalMap: tx(skinMaps.normal), normalScale: new THREE.Vector2(0.9, 0.9), aoMap: tx(skinMaps.orm), roughnessMap: tx(skinMaps.orm), metalnessMap: tx(skinMaps.orm), roughness: 1, metalness: 1, sheen: 0.12, sheenRoughness: 0.55, sheenColor: new THREE.Color(look.skin).lerp(new THREE.Color('#ffffff'), 0.35), envMapIntensity: 0.8, side: doubleSided ? THREE.DoubleSide : THREE.FrontSide });
	};
	add('head', std({ map: textures.head, normalMap: textures.headN, color: tintFor(THREE, look.skin, textures.mean.head), roughness: 0.5 }));
	add('hands', cyborg && !bothArmsFlesh ? std({ color: 0x1b1d22, roughness: 0.34, metalness: 0.75 }) : !casual && look.suit.gloved ? std({ color: look.suit.gloves, roughness: 0.7 }) : mkSkin(3, false));
	add('eyes', std({ map: own(eyeTexture(THREE, textures.eye, look.eyes)), roughness: 0.2 }));
	add('lashes', std({ map: textures.lash, color: 0x140d0a, alphaTest: 0.4, side: THREE.DoubleSide }));
	add('brows', std({ map: textures.brow, color: tintFor(THREE, look.hair, textures.mean.brows), alphaTest: 0.35, side: THREE.DoubleSide }));

	// the clothed body: the surface the sliders shape, cut along the zone edges, then coloured and thickened
	{
		const part = pack.parts.get('suit')!;
		const surf: Surface = { pos: Array.from(positions('suit')), nrm: Array.from(normals('suit')), rest: Array.from(part.pos), idx: Array.from(part.idx), bones: [] };
		for (let i = 0; i < part.pos.length / 3; i++) surf.bones.push([0, 1, 2, 3].map((c) => [part.si[i * 4 + c], part.sw[i * 4 + c] / 255] as [number, number]).filter(([, w]) => w > 0));
		const extra = cyborg && !plated ? panelCuts() : { y: [], x: [] };
			for (const y of [...CUTS.y, ...extra.y]) slice(surf, 1, y);
		for (const x of [...CUTS.x, ...extra.x]) { slice(surf, 0, x); slice(surf, 0, -x); }
		const limbs = surf.bones.map((w) => limbOf(pack.bones[w.reduce((m, x) => (x[1] > m[1] ? x : m), w[0])[0]].name));
		// one colour per triangle (crisp edges); one thickness per vertex (no cracks)
		const n = surf.pos.length / 3, push = new Float32Array(n), faces: string[] = [], hide = new Uint8Array(surf.idx.length / 3); // hide: the foot, which the boot replaces
		for (let t = 0; t < surf.idx.length; t += 3) {
			const tri = [surf.idx[t], surf.idx[t + 1], surf.idx[t + 2]], c = [0, 1, 2].map((k) => (surf.rest[tri[0] * 3 + k] + surf.rest[tri[1] * 3 + k] + surf.rest[tri[2] * 3 + k]) / 3);
			const limb = limbs[tri.find((i) => limbs[i] === 'arm') ?? tri[0]], cloth = clothAt(look, c[0], c[1], c[2], limb, plated, !!boot);
			faces.push(cloth.colour); if (boot && c[1] < 0.19 && limb === 'leg') hide[t / 3] = 1;
			for (const i of tri) push[i] = Math.max(push[i], cloth.push);
		}
		const count = surf.idx.length, pos = new Float32Array(count * 3), nrm = new Float32Array(count * 3), col = new Float32Array(count * 3), si = new Uint16Array(count * 4), sw = new Float32Array(count * 4), colour = new THREE.Color();
		for (let k = 0; k < count; k++) {
			const i = surf.idx[k];
			colour.set(faces[(k / 3) | 0]).toArray(col, k * 3);
			for (let c = 0; c < 3; c++) { pos[k * 3 + c] = surf.pos[i * 3 + c] + surf.nrm[i * 3 + c] * push[i]; nrm[k * 3 + c] = surf.nrm[i * 3 + c]; if (hide[(k / 3) | 0] && k % 3) pos[k * 3 + c] = pos[(k - (k % 3)) * 3 + c]; }
			const sum = surf.bones[i].reduce((a, x) => a + x[1], 0) || 1;
			surf.bones[i].forEach(([b, w], c) => { si[k * 4 + c] = b; sw[k * 4 + c] = w / sum; });
		}
		// flesh and everything else are two meshes: the flesh has the skin's own maps (pores, creases, blotches, a soft sheen), the rest keeps its material
		const flesh = new Uint8Array(count / 3), uv = new Float32Array(count * 2);
		for (let t = 0; t < count / 3; t++) flesh[t] = faces[t] === look.skin ? 1 : 0;
		for (let k = 0; k < count; k++) { const i = surf.idx[k], ax = Math.abs(nrm[k * 3]) > Math.abs(nrm[k * 3 + 1]) && Math.abs(nrm[k * 3]) > Math.abs(nrm[k * 3 + 2]) ? 0 : Math.abs(nrm[k * 3 + 1]) > Math.abs(nrm[k * 3 + 2]) ? 1 : 2, R = surf.rest; uv[k * 2] = (ax === 0 ? R[i * 3 + 2] : R[i * 3]) / 0.25; uv[k * 2 + 1] = (ax === 1 ? R[i * 3 + 2] : R[i * 3 + 1]) / 0.25; }
		const skinTint = new THREE.Color(look.skin).multiplyScalar(0.68 / 0.93);
		const partGeo = (want: number) => {
			const tris: number[] = []; for (let t = 0; t < count / 3; t++) if (flesh[t] === want) tris.push(t);
			if (!tris.length) return null;
			const n3 = tris.length * 3, P = new Float32Array(n3 * 3), Nn = new Float32Array(n3 * 3), C = new Float32Array(n3 * 3), U = new Float32Array(n3 * 2), SI = new Uint16Array(n3 * 4), SW = new Float32Array(n3 * 4);
			tris.forEach((t, j) => { for (let c = 0; c < 3; c++) { const from = t * 3 + c, to = j * 3 + c; P.set(pos.subarray(from * 3, from * 3 + 3), to * 3); Nn.set(nrm.subarray(from * 3, from * 3 + 3), to * 3); if (want) { C[to * 3] = skinTint.r; C[to * 3 + 1] = skinTint.g; C[to * 3 + 2] = skinTint.b; } else C.set(col.subarray(from * 3, from * 3 + 3), to * 3); U.set(uv.subarray(from * 2, from * 2 + 2), to * 2); SI.set(si.subarray(from * 4, from * 4 + 4), to * 4); SW.set(sw.subarray(from * 4, from * 4 + 4), to * 4); } });
			const g = own(new THREE.BufferGeometry());
			g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Nn, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
			g.setAttribute('skinIndex', new THREE.BufferAttribute(SI, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(SW, 4)); return g;
		};
		const fleshMat = mkSkin(1, true);
		for (const [name, want, mat] of [['suit', 0, std({ vertexColors: true, roughness: casual ? 0.85 : cyborg ? 0.38 : 0.55, metalness: casual ? 0 : cyborg ? 0.45 : 0.12, side: THREE.DoubleSide })], ['flesh', 1, fleshMat]] as const) {
			const g = partGeo(want); if (!g) { mat.dispose(); continue; }
			const m = new THREE.SkinnedMesh(g, own(mat)); m.name = name; m.frustumCulled = false; body.add(m); m.bind(skeleton, new THREE.Matrix4());
		}
	}

	if (plated && chassis) { // the plated shell and joint hardware from Blender, moved with the body sliders
		const base = pack.parts.get('suit')!.pos, idx = machineIndices(chassis, look.cyber.organic), pos = shapedChassis(chassis, base, positions('suit')), n = pos.length / 3;
		const map = chassis.bones.map((nm) => Math.max(0, bones.findIndex((b) => b.name === nm))), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), col = new Float32Array(n * 3), c = new THREE.Color();
		const tone = [look.cyber.plate, '#12161b', new THREE.Color(look.cyber.plate).lerp(new THREE.Color('#aab3bd'), 0.55).getStyle(), '#b98b4a', look.cyber.light];
		for (let i = 0; i < n; i++) { for (let k = 0; k < 4; k++) { si[i * 4 + k] = map[chassis.si[i * 4 + k]]; sw[i * 4 + k] = chassis.sw[i * 4 + k] / 255; } c.set(tone[chassis.kind[i]] as string).toArray(col, i * 3); }
		const g = own(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(chassis.nrm, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
		g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); if (boot) { const keep: number[] = []; for (let t = 0; t < idx.length; t += 3) if ((pos[idx[t] * 3 + 1] + pos[idx[t + 1] * 3 + 1] + pos[idx[t + 2] * 3 + 1]) / 3 > bootRim((pos[idx[t] * 3 + 2] + pos[idx[t + 1] * 3 + 2] + pos[idx[t + 2] * 3 + 2]) / 3) + 0.012) keep.push(idx[t], idx[t + 1], idx[t + 2]); g.setIndex(new THREE.BufferAttribute(new Uint32Array(keep), 1)); } // the plates stop where the boot begins
		else g.setIndex(new THREE.BufferAttribute(idx, 1));
		if (chassis.uv) g.setAttribute('uv', new THREE.BufferAttribute(chassis.uv, 2));
		const pbr = finish && chassis.uv ? { map: finish.albedo, normalMap: finish.normal, normalScale: new THREE.Vector2(1, 1), aoMap: finish.orm, roughnessMap: finish.orm, metalnessMap: finish.orm, envMapIntensity: 1.6 } : {};
		const m = new THREE.SkinnedMesh(g, own(std(finish && chassis.uv ? { vertexColors: true, roughness: 1, metalness: 1, ...pbr } : { vertexColors: true, roughness: 0.3, metalness: 0.75 }))); m.name = 'chassis'; m.frustumCulled = false; body.add(m); m.bind(skeleton, new THREE.Matrix4());
	}

	if (boot) { // the one boot everybody wears: PBR upper, flared rubber sole, metal trim, straps and a light strip
		const n = boot.pos.length / 3, map = boot.bones.map((nm) => Math.max(0, bones.findIndex((b) => b.name === nm))), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), col = new Float32Array(n * 3), c = new THREE.Color();
		const tone = [look.boot.colour, new THREE.Color(look.boot.trim).lerp(new THREE.Color('#aab3bd'), 0.6).getStyle(), '#15171b', look.boot.trim, look.cyber.light];
		for (let i = 0; i < n; i++) { for (let k = 0; k < 4; k++) { si[i * 4 + k] = map[boot.si[i * 4 + k]]; sw[i * 4 + k] = boot.sw[i * 4 + k] / 255; } c.set(tone[boot.kind[i]] as string).toArray(col, i * 3); }
		const part = (r: [number, number]) => { const g = own(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(boot.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(boot.nrm, 3)); g.setAttribute('uv', new THREE.BufferAttribute(boot.uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); g.setIndex(new THREE.BufferAttribute(boot.idx.subarray(r[0], r[0] + r[1]), 1)); return g; };
		const pbr = bootFinish ? { map: bootFinish.albedo, normalMap: bootFinish.normal, normalScale: new THREE.Vector2(1, 1), aoMap: bootFinish.orm, roughnessMap: bootFinish.orm, metalnessMap: bootFinish.orm, envMapIntensity: 1.4 } : {};
		for (const [name, r, mat] of [['boot', boot.main, std(bootFinish ? { vertexColors: true, roughness: 1, metalness: 1, ...pbr } : { vertexColors: true, roughness: 0.55, metalness: 0.1 })], ['boot-trim', boot.trim, std({ vertexColors: true, roughness: 0.3, metalness: 0.9, envMapIntensity: 1.6 })], ['boot-glow', boot.glow, new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })]] as const) {
			if (!r[1]) continue; const m = new THREE.SkinnedMesh(part(r), own(mat)); m.name = name; m.frustumCulled = false; body.add(m); m.bind(skeleton, new THREE.Matrix4());
		}
	}

	const clothes = buildGarments({ THREE, look, body, skeleton, bones, own, pos: positions('suit'), nrm: normals('suit'), idx: pack.parts.get('suit')!.idx, si: pack.parts.get('suit')!.si, sw: pack.parts.get('suit')!.sw, boneNames: pack.bones.map((b) => b.name), fabric: fabricMaps ?? null, cloth: false, extra: plated ? 0.02 : cyborg ? 0.012 : 0 });

	// hair: hidden under a closed helmet, where only the cut styles show
	const helmet = casual || cyborg ? 'none' : look.suit.helmet;
	let hairRig: HairRig | null = null;
	const style = helmet !== 'none' && !CAPS.includes(look.hairStyle) ? 'short' : look.hairStyle;
	const cap = (inside: (x: number, y: number, z: number) => number, off: number, name: string) => {
		const part = pack.parts.get('head')!, pos = new Float32Array(positions('head')), idx: number[] = [], keep = (i: number) => inside(part.pos[i * 3], part.pos[i * 3 + 1], part.pos[i * 3 + 2]) > 0;
		for (let i = 0; i < pos.length; i++) pos[i] += part.nrm[i] * off;
		for (let t = 0; t < part.idx.length; t += 3) if (keep(part.idx[t]) && keep(part.idx[t + 1]) && keep(part.idx[t + 2])) idx.push(part.idx[t], part.idx[t + 1], part.idx[t + 2]);
		skinned(part, pos, std({ color: look.hair, roughness: 0.9, side: THREE.DoubleSide }), name, idx);
	};
	if (style === 'buzz') cap(hairline, 0.0025, 'hair');
	else if (style === 'short') cap(hairline, 0.009, 'hair');
	else if (style !== 'none') { hairRig = buildHair(THREE, { style, colour: look.hair, head: positions('head'), headNrm: normals('head'), torso: positions('suit'), torsoNrm: normals('suit'), headBone: bone('Head')!, body, detail: opts.hairDetail ?? 0.4, seed: Math.round(look.height * 1000) + style.length * 97 }); }
	if (look.beard !== 'none') cap(beardArea, look.beard === 'stubble' ? 0.0009 : 0.006, 'beard');

	group.updateMatrixWorld(true);
	let rig: CyberRig | null = null;
	if (cyborg && worn) rig = buildCyber({ THREE, c: worn, body, bone, suit: positions('suit'), head: positions('head') });
	else if (!casual) gear(THREE, look, pack, positions, body, bone, std, own);
	pose(THREE, group, bone);

	const mover = createMover(THREE, group, 1 + (Math.round(look.height * 100) % 7));
	let last = Number.NaN, lx = 0, lz = 0, seen = false, walk = 0, jet = 0, effort = 0, air = false;
	const hardware = (dt: number, t: number, x: number, z: number, run: boolean) => {
		const moved = seen && dt > 0 ? Math.hypot(x - lx, z - lz) / dt : 0; lx = x; lz = z; seen = true; walk += (Math.min(1, moved / 1.4) - walk) * Math.min(1, dt * 8);
		hairRig?.tick(dt, t); clothes?.tick(dt);
		rig?.tick({ t, dt, walk, run, air, jet, effort: Math.max(effort, walk * (run ? 1 : 0.4)) });
	};
	return {
		group, cyber: worn ? statsOf(worn) : null,
		tick: (s) => { const dt = Number.isFinite(last) ? Math.min(0.1, Math.max(0, s - last)) : 0; last = s; mover.update(dt, s, 0, 0, 0, false); hardware(dt, s, 0, 0, false); },
		move: (dt, t, x, z, facing, run) => { mover.update(dt, t, x, z, facing, run); hardware(dt, t, x, z, run); },
		drive: (d) => { if (d.jet !== undefined) jet = d.jet; if (d.effort !== undefined) effort = d.effort; if (d.air !== undefined) air = d.air; },
		dispose: () => { group.removeFromParent(); rig?.dispose(); hairRig?.dispose(); clothes?.dispose(); owned.forEach((o) => o.dispose()); },
	};
}

/** Arms down from the authored spread pose. */
function pose(THREE: Three, group: T.Group, bone: (n: string) => T.Bone | undefined) {
	for (const s of ['L', 'R']) {
		for (const [from, to, spread] of [['Upperarm', 'Forearm', 0.17], ['Forearm', 'Hand', 0.12]] as const) {
			const a = bone(`${s}_${from}`), b = bone(`${s}_${to}`);
			if (!a || !b?.parent) continue;
			group.updateMatrixWorld(true);
			const pa = a.getWorldPosition(new THREE.Vector3()), dir = b.getWorldPosition(new THREE.Vector3()).sub(pa).normalize();
			const want = new THREE.Vector3(Math.sign(dir.x) * spread, -1, 0.03).normalize();
			const turn = new THREE.Quaternion().setFromUnitVectors(dir, want), parent = a.parent!.getWorldQuaternion(new THREE.Quaternion()), own = a.getWorldQuaternion(new THREE.Quaternion());
			a.quaternion.copy(parent.invert().multiply(turn).multiply(own));
		}
	}
	group.updateMatrixWorld(true);
}

/** Helmet, backpack and chest unit: rigid parts sized from the shaped body, so they fit any build. */
function gear(THREE: Three, look: Look, pack: PackBody, positions: (id: string) => Float32Array, body: T.Group, bone: (n: string) => T.Bone | undefined,
	std: (p: T.MeshStandardMaterialParameters) => T.MeshStandardMaterial, own: <X extends { dispose: () => void }>(x: X) => X) {
	const s = look.suit, pad = 0.007 + s.bulk * 0.018;
	const mats = { base: own(std({ color: s.base, roughness: 0.45, metalness: 0.2 })), panel: own(std({ color: s.panel, roughness: 0.45, metalness: 0.2 })), accent: own(std({ color: s.accent, roughness: 0.3, metalness: 0.5 })),
		glass: own(std({ color: s.visor, transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0.4, side: THREE.DoubleSide, depthWrite: false })), lamp: own(std({ color: 0xffffff, emissive: 0xbfe8ff, emissiveIntensity: 1.6 })) };
	const mesh = (to: T.Bone | undefined, geo: T.BufferGeometry, mat: T.Material, x: number, y: number, z: number) => {
		const m = new THREE.Mesh(own(geo), mat); m.position.set(x, y, z); body.add(m); body.updateMatrixWorld(true); to?.attach(m); return m;
	};
	const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);

	// how far the body reaches front and back between chest and shoulders
	const torso = positions('suit');
	let front = 0.08, back = -0.08;
	for (let i = 0; i < torso.length; i += 3) if (Math.abs(torso[i]) < 0.12 && torso[i + 1] > 1.2 && torso[i + 1] < 1.4) { front = Math.max(front, torso[i + 2]); back = Math.min(back, torso[i + 2]); }
	const chest = bone('Spine02');
	if (s.pack !== 'none') {
		const [w, h, d] = s.pack === 'slim' ? [0.2, 0.28, 0.07] : s.pack === 'survey' ? [0.27, 0.38, 0.14] : [0.25, 0.34, 0.11], z = back - pad - d / 2 + 0.012;
		mesh(chest, box(w, h, d), mats.base, 0, 1.27, z);
		mesh(chest, box(w * 0.7, h * 0.16, d * 1.06), mats.panel, 0, 1.33, z);
		if (s.pack === 'jet') for (const x of [-1, 1]) mesh(chest, new THREE.CylinderGeometry(0.03, 0.045, 0.16, 12), mats.accent, x * (w / 2 + 0.02), 1.19, z);
		if (s.pack === 'survey') { mesh(chest, new THREE.CylinderGeometry(0.006, 0.006, 0.18, 6), mats.accent, w / 2 + 0.03, 1.4, z); mesh(chest, new THREE.SphereGeometry(0.012, 8, 8), mats.lamp, w / 2 + 0.03, 1.49, z); }
	}
	if (s.chest !== 'none') {
		const z = front + pad;
		if (s.chest === 'armour') { mesh(chest, box(0.24, 0.17, 0.035), mats.panel, 0, 1.33, z); mesh(chest, box(0.16, 0.05, 0.045), mats.accent, 0, 1.22, z - 0.012); }
		else { const cw = s.chest === 'console' ? 0.13 : 0.07, ch = s.chest === 'console' ? 0.08 : 0.045; mesh(chest, box(cw, ch, 0.016), mats.base, 0, 1.3, z - 0.004); mesh(chest, box(cw * 0.86, ch * 0.7, 0.018), mats.accent, 0, 1.3, z - 0.003); }
		if (s.chest === 'console') for (let i = 0; i < 3; i++) mesh(chest, box(0.016, 0.006, 0.004), mats.lamp, -0.028 + i * 0.028, 1.315, z + 0.008);
	}
	if (s.helmet === 'none') return;

	// the helmet encloses the shaped head (and cut hair) with room to spare
	const headPos = positions('head'), min = new THREE.Vector3(9, 9, 9), max = new THREE.Vector3(-9, -9, -9), v = new THREE.Vector3();
	for (let i = 0; i < headPos.length; i += 3) if (headPos[i + 1] > 1.54) { v.fromArray(headPos, i); min.min(v); max.max(v); }
	const c = min.clone().add(max).multiplyScalar(0.5), r = Math.max(max.x - min.x, max.y - min.y, max.z - min.z) * 0.5 + 0.045;
	const head = bone('Head'), sphere = (a: number, b: number, from = 0, to = Math.PI) => new THREE.SphereGeometry(r, 40, 28, a, b, from, to);
	mesh(bone('NeckTwist01') ?? head, new THREE.TorusGeometry(r * 0.72, 0.018, 10, 32), mats.accent, 0, 1.495, c.z - 0.012).rotateX(Math.PI / 2);
	if (s.helmet === 'bubble') mesh(head, sphere(0, Math.PI * 2, 0, Math.PI * 0.82), mats.glass, c.x, c.y, c.z);
	else {
		// solid shell with a window in front (in three's sphere, +z is at phi = PI / 2)
		const open = s.helmet === 'visor' ? 1.0 : 0.85;
		const shell = own(std({ color: s.base, roughness: 0.35, metalness: 0.25, side: THREE.DoubleSide }));
		mesh(head, sphere(Math.PI / 2 + open, Math.PI * 2 - open * 2, 0, Math.PI * 0.82), shell, c.x, c.y, c.z);
		mesh(head, sphere(Math.PI / 2 - open, open * 2, 0, Math.PI * 0.27), shell, c.x, c.y, c.z);
		mesh(head, sphere(Math.PI / 2 - open, open * 2, Math.PI * 0.72, Math.PI * 0.1), shell, c.x, c.y, c.z);
		mesh(head, sphere(Math.PI / 2 - open, open * 2, Math.PI * 0.27, Math.PI * 0.45), mats.glass, c.x, c.y, c.z);
		if (s.helmet === 'hardshell') for (const x of [-1, 1]) mesh(head, new THREE.CylinderGeometry(0.02, 0.02, 0.03, 12), mats.lamp, c.x + x * r * 0.72, c.y + r * 0.62, c.z + r * 0.45).rotateX(Math.PI / 2);
	}
}
