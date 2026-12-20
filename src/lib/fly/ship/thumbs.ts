// src/lib/fly/ship/thumbs.ts - a picture of any ship, drawn once from the real model: for the ship selector screens (Vault fleet list, first-ship choice,
// wrist). One shared offscreen renderer draws them one at a time (a ship per idle moment, never several at once), keeps each picture in memory for the session,
// and gives its graphics context back a few seconds after the queue is empty. No network: the models are the game's own.
type Three = typeof import('three');
const W = 360, H = 220;
const pictures = new Map<string, Promise<string | null>>();
let chain: Promise<unknown> = Promise.resolve();
let shared: { THREE: Three; renderer: import('three').WebGLRenderer; scene: import('three').Scene; camera: import('three').PerspectiveCamera } | null = null, idle = 0;

const idleSlot = () => new Promise<void>((r) => { const ric = (window as unknown as { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => void }).requestIdleCallback; if (ric) ric(() => r(), { timeout: 400 }); else window.setTimeout(r, 30); });

async function rig() {
	if (shared) return shared;
	const THREE = await import('three');
	const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
	renderer.setSize(W, H, false); renderer.setPixelRatio(1); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15; renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.setClearColor(0x000000, 0);
	const scene = new THREE.Scene();
	scene.add(new THREE.HemisphereLight(0xcfe3ff, 0x2a2438, 1.5));
	const key = new THREE.DirectionalLight(0xfff1dc, 3.2); key.position.set(-2, 3, 4); scene.add(key);
	const rim = new THREE.DirectionalLight(0x6fb8ff, 1.6); rim.position.set(3, 1, -3); scene.add(rim);
	const camera = new THREE.PerspectiveCamera(32, W / H, 0.1, 5000);
	shared = { THREE, renderer, scene, camera };
	return shared;
}

async function draw(id: string): Promise<string | null> {
	try {
		const { THREE, renderer, scene, camera } = await rig();
		const { loadShipModel } = await import('./models');
		const model = await loadShipModel(THREE, id, 16);
		scene.add(model.root); model.root.updateMatrixWorld(true);
		const box = new THREE.Box3().setFromObject(model.root), size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3()), r = Math.max(0.5, size.length() / 2);
		const dist = r / Math.sin((camera.fov * Math.PI) / 360) * 0.98; /* the whole ship just fits */
		camera.position.set(c.x + dist * 0.62, c.y + dist * 0.38, c.z + dist * 0.68); camera.lookAt(c); camera.updateProjectionMatrix();
		renderer.render(scene, camera);
		const url = renderer.domElement.toDataURL('image/png');
		scene.remove(model.root); model.dispose();
		return url;
	} catch { return null; }
}

/** The picture of a ship as a data URL (null if it could not be drawn). Asked for many times, drawn once. */
export function shipThumb(id: string): Promise<string | null> {
	if (typeof window === 'undefined') return Promise.resolve(null);
	let p = pictures.get(id);
	if (!p) {
		p = chain.then(idleSlot).then(() => draw(id)).then((u) => { window.clearTimeout(idle); idle = window.setTimeout(() => { if (shared) { shared.renderer.dispose(); shared.renderer.forceContextLoss(); shared = null; } }, 4000); return u; });
		chain = p.catch(() => null); pictures.set(id, p);
	}
	return p;
}
