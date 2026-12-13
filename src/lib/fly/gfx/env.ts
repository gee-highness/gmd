// src/lib/fly/gfx/env.ts
// One call that makes a scene look physically lit: filmic (ACES) tone mapping, an image-based-lighting environment so metals
// have something to reflect, and soft shadows-ready renderer settings. Dispose the returned handle with the scene.
import type * as T from 'three';
export interface EnvHandle { dispose(): void }
export async function setupLook(THREE: typeof T, renderer: T.WebGLRenderer, scene: T.Scene, o: { intensity?: number; exposure?: number } = {}): Promise<EnvHandle> {
	renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = o.exposure ?? 1.05; renderer.outputColorSpace = THREE.SRGBColorSpace;
	try {
		const { RoomEnvironment } = await import('three/examples/jsm/environments/RoomEnvironment.js');
		const pm = new THREE.PMREMGenerator(renderer), rt = pm.fromScene(new RoomEnvironment(), 0.04); scene.environment = rt.texture; (scene as T.Scene & { environmentIntensity?: number }).environmentIntensity = o.intensity ?? 0.6; pm.dispose();
		return { dispose() { rt.dispose(); scene.environment = null; } };
	} catch { return { dispose() {} }; }
}
