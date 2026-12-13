// src/lib/fly/npc/avatar.ts
// Loads an NPC's VRoid body (public/fly/people/<body>.glb) and tints skin / hair / clothes by material name, the same rule Shesha uses.
import type * as T from 'three';
type Three = typeof import('three');
export async function loadNpc(THREE: Three, n: { body: string; skin: string; hair: string; clothes: string }, base = '/fly/people/'): Promise<T.Group | null> {
	try {
		const [{ GLTFLoader }, { clone }] = await Promise.all([import('three/examples/jsm/loaders/GLTFLoader.js'), import('three/examples/jsm/utils/SkeletonUtils.js')]);
		const gltf = await new GLTFLoader().loadAsync(`${base}${n.body}.glb`), root = clone(gltf.scene) as T.Group;
		const tint = { skin: new THREE.Color(n.skin).multiplyScalar(1.9), hair: new THREE.Color(n.hair).multiplyScalar(2.2), clothes: new THREE.Color(1, 1, 1).lerp(new THREE.Color(n.clothes).multiplyScalar(1.4), 0.55) };
		root.traverse((o) => { const m = o as T.Mesh; if (!m.isMesh) return; const mats = (Array.isArray(m.material) ? m.material : [m.material]) as T.MeshStandardMaterial[];
			m.material = (Array.isArray(m.material) ? mats.map(tintOf) : tintOf(mats[0])) as T.Material | T.Material[]; });
		function tintOf(mt: T.MeshStandardMaterial) { const nm = mt.name.toUpperCase(), c = nm.includes('_SKIN') || nm.includes('_FACE') ? tint.skin : nm.includes('_HAIR') ? tint.hair : nm.includes('_CLOTH') ? tint.clothes : null; const k = mt.clone(); if (c && 'color' in k) k.color.copy(c); return k; }
		return root;
	} catch { return null; }
}
