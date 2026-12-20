// src/lib/fly/ship/models.ts
// One entry for "the 3D model of ship X": the real built model where one exists (only the Kestrel today), primitives otherwise.
// The returned group has the nose on +Z and is scaled so its length is `length` metres.
import type * as T from 'three';
import { buildShip, disposeShip, shipLength } from './primitives';
import { rosterById } from '../ships/roster';
import type { Mechanics, ShipControls } from './kit/mech';
import { cabinGlow } from './cabinGlow';
import { buildCockpit, cockpitScale, showShell } from './cockpit';
import { PILOT_EYE } from '../camera';
type Three = typeof import('three');
import { podTargets } from './pods';
export interface ShipNozzle { anchor: T.Object3D; r: number; /** a pod is vectored: it lifts in hover and drives in cruise */ kind: 'main' | 'lift' | 'pod' }
export interface ShipModel { /** where exhaust leaves: main drives and lift engines, each an empty riding its gimbal or pod (streams along its -Z) */ nozzles: ShipNozzle[]; /** the pilot's eye in this model (nose +Z), metres */ eye: [number, number, number]; /** show the seat view instead of the outside of the ship */ setFirstPerson: (on: boolean, exposure?: number) => void; root: T.Group; real: boolean; length: number; /** distance from the model origin down to its lowest point (gear down), metres: stand the model this far above the ground */ foot: number; /** snap the landing gear (0 up, 1 down) */ setGear(e: number): void; /** drive the mechanisms for one frame; each slews at its real rate */ update(dt: number, c: Partial<ShipControls>): void; dispose(): void }
export async function loadShipModel(THREE: Three, id: string, length?: number): Promise<ShipModel> {
	const L0 = rosterById(id) ? shipLength(rosterById(id)!) : 12;
	if (id === 'kestrel') {
		let gearAt = 0;
		const { buildKestrel } = await import('./kestrel'); const k = buildKestrel({ glass: 'simple', detail: 48, textures: true });
		const wrap = new THREE.Group(); k.root.rotation.y = -Math.PI / 2; wrap.add(k.root); // the Kestrel is modelled nose along +X
		const size = new THREE.Box3().setFromObject(wrap).getSize(new THREE.Vector3()); const k2 = (length ?? L0) / Math.max(0.001, size.z); wrap.scale.setScalar(k2); k.setGear(1); wrap.updateMatrixWorld(true); const eye: [number, number, number] = [-PILOT_EYE.z * k2, PILOT_EYE.y * k2, PILOT_EYE.x * k2]; const foot = -new THREE.Box3().setFromObject(wrap).min.y; k.setGear(0);
		const glow = cabinGlow(k.root);
		return { eye, nozzles: (k.root.userData.nozzles ?? []) as ShipNozzle[], setFirstPerson: (on, exposure) => { k.setFirstPerson(on); glow(on, exposure); }, root: wrap, foot, real: true, length: length ?? L0, setGear: (e) => { gearAt = e; k.setGear(e); }, update: (dt, c) => { if (c.gear !== undefined) { gearAt += Math.sign(c.gear - gearAt) * Math.min(Math.abs(c.gear - gearAt), dt * 0.8); k.setGear(gearAt); } k.setControls(c); /* the two pods tilt and power as they did over the Earth: exhaust down to hover, swung aft to drive, split for yaw and roll */ const tilt = c.vtol ?? 0, p = Math.max(c.throttle ?? 0, c.lift ?? 0); k.setPods(podTargets({ hoverN: Math.cos(tilt) * p * 1e5, mainN: Math.sin(tilt) * p * 1e5, yaw: c.yaw ?? 0, roll: c.roll ?? 0 }, 1e5)); k.update(dt); }, dispose: () => k.dispose() };
	}
	const g = buildShip(THREE, id), mech = g.userData.mech as Mechanics; const k2 = (length ?? L0) / L0; g.scale.setScalar(k2); g.updateMatrixWorld(true); const foot = -new THREE.Box3().setFromObject(g).min.y;
	const root = new THREE.Group(); root.add(g); const [ex, ey, ez] = g.userData.eye as [number, number, number], look = g.userData.look as { hull: number; accent: number };
	const eye: [number, number, number] = [ex * k2, ey * k2, ez * k2];
	/* The inside of the ship is always there, in real metres, sized to fit the glass over the pilot: from outside you look into it through the canopy,
	   and from the seat it is the same room (with the window frames and the nose added, since the hull is hidden then). */
	const glaze = (g.userData.glazing as { w: number; h: number; len: number }[] | undefined)?.[0], size = g.userData.size as number;
	const cabin = buildCockpit(THREE, { size, hull: look.hull, accent: look.accent, crew: rosterById(id)?.crew });
	if (glaze) cabin.scale.setScalar(cockpitScale(size, { w: glaze.w * k2, h: glaze.h * k2, len: glaze.len * k2 }));
	cabin.position.set(...eye); root.add(cabin); showShell(cabin, false); cabin.visible = !!glaze; /* a ship with no canopy keeps its old look: the room appears only from the seat */
	const flames = g.getObjectByName('plume'); if (flames) flames.visible = false; /* the old flat flame cones: the flight scene draws the plumes at the nozzles now */
	const setFirstPerson = (on: boolean) => { g.visible = !on; cabin.visible = on || !!glaze; showShell(cabin, on); };
	return { eye, nozzles: (g.userData.nozzles ?? []) as ShipNozzle[], setFirstPerson, root, foot, real: false, length: length ?? L0, setGear: (e) => mech.set({ gear: e }), update: (dt, c) => mech.update(dt, c), dispose: () => { disposeShip(g); disposeShip(cabin); } };
}
