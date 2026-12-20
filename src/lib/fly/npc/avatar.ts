// src/lib/fly/npc/avatar.ts
// Loads an NPC's VRoid body (public/fly/people/<body>.glb) and tints skin / hair / clothes by material name, the same rule Shesha uses.
import type * as T from 'three';
import { sharedTextures } from '../gfx/pbr';
import { createCharacter } from './character';
import { npcLook } from './look';
type Three = typeof import('three');
export async function loadNpc(THREE: Three, n: { id?: string; body: string; skin: string; hair: string; clothes: string }, base = '/fly/people/'): Promise<T.Group | null> {
	const person = await createCharacter(THREE, npcLook(n), `${base}private/`).catch(() => null);
	if (person) return person.group;
	try {
		const [{ GLTFLoader }, { clone }] = await Promise.all([import('three/examples/jsm/loaders/GLTFLoader.js'), import('three/examples/jsm/utils/SkeletonUtils.js')]);
		const gltf = await new GLTFLoader().loadAsync(`${base}${n.body}.glb`), root = clone(gltf.scene) as T.Group;
		const tint = { skin: new THREE.Color(n.skin).multiplyScalar(1.9), hair: new THREE.Color(n.hair).multiplyScalar(2.2), clothes: new THREE.Color(1, 1, 1).lerp(new THREE.Color(n.clothes).multiplyScalar(1.4), 0.55) };
		root.traverse((o) => { const m = o as T.Mesh; if (!m.isMesh) return; const mats = (Array.isArray(m.material) ? m.material : [m.material]) as T.MeshStandardMaterial[];
			m.material = (Array.isArray(m.material) ? mats.map(tintOf) : tintOf(mats[0])) as T.Material | T.Material[]; });
		function tintOf(mt: T.MeshStandardMaterial) { const nm = mt.name.toUpperCase(), c = nm.includes('_SKIN') || nm.includes('_FACE') ? tint.skin : nm.includes('_HAIR') ? tint.hair : nm.includes('_CLOTH') ? tint.clothes : null; const k = mt.clone(); if (c && 'color' in k) k.color.copy(c);
			// material detail: cloth gets a fine weave normal, hair a sheen, skin a soft satin (no maps are replaced, only added)
			if (nm.includes('_CLOTH')) { const f = sharedTextures(THREE, 'plaster', { size: 128, repeat: 10 }); k.normalMap = f.normalMap; k.normalScale.set(0.5, 0.5); k.roughness = 0.88; } else if (nm.includes('_HAIR')) k.roughness = 0.42; else if (nm.includes('_SKIN') || nm.includes('_FACE')) k.roughness = 0.62; return k; }
		return root;
	} catch { return null; }
}
