// src/lib/fly/ship/models.ts
// One entry for "the 3D model of ship X": the real built model where one exists (only the Kestrel today), primitives otherwise.
// The returned group has the nose on +Z and is scaled so its length is `length` metres.
import type * as T from 'three';
import { buildShip, disposeShip, shipLength } from './primitives';
import { rosterById } from '../ships/roster';
type Three = typeof import('three');
export interface ShipModel { root: T.Group; real: boolean; length: number; /** distance from the model origin down to its lowest point (gear down), metres: stand the model this far above the ground */ foot: number; /** fold the landing gear (Kestrel only) */ setGear(e: number): void; dispose(): void }
export async function loadShipModel(THREE: Three, id: string, length?: number): Promise<ShipModel> {
	const L0 = rosterById(id) ? shipLength(rosterById(id)!) : 12;
	if (id === 'kestrel') {
		const { buildKestrel } = await import('./kestrel'); const k = buildKestrel({ glass: 'simple', detail: 48, textures: true });
		const wrap = new THREE.Group(); k.root.rotation.y = -Math.PI / 2; wrap.add(k.root); // the Kestrel is modelled nose along +X
		const size = new THREE.Box3().setFromObject(wrap).getSize(new THREE.Vector3()); const k2 = (length ?? L0) / Math.max(0.001, size.z); wrap.scale.setScalar(k2); k.setGear(1); wrap.updateMatrixWorld(true); const foot = -new THREE.Box3().setFromObject(wrap).min.y; k.setGear(0);
		return { root: wrap, foot, real: true, length: length ?? L0, setGear: (e) => k.setGear(e), dispose: () => k.dispose() };
	}
	const g = buildShip(THREE, id); const k2 = (length ?? L0) / L0; g.scale.setScalar(k2); g.updateMatrixWorld(true); const foot = -new THREE.Box3().setFromObject(g).min.y;
	return { root: g, foot, real: false, length: length ?? L0, setGear: () => {}, dispose: () => disposeShip(g) };
}
