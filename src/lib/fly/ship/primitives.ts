// src/lib/fly/ship/primitives.ts
// Every roster ship except the Kestrel: a ship family (kit/families.ts) plus the modules its job needs, plated panel by
// panel and rigged to one skeleton so that gear, bays, nozzles, pods, radiators, turrets and arms move as real machines do.
// Nose +Z, up +Y, drive at -Z. All designs are original. `buildShip` is the only entry point the game uses. Metres.
import type * as T from 'three';
import { pbrMaterial, sharedTextures } from '../gfx/pbr';
import { rosterById, type RosterShip } from '../ships/roster';
import { Rig, type Slot } from './kit/rig';
import { Mechanics, mechKit, REST } from './kit/mech';
import { Batch } from './kit/hull';
import { FAMILIES, type Family } from './kit/families';
import { fitLegs, type Ctx } from './kit/parts';
import { mountModules } from './kit/modules';

type Three = typeof import('three');
export const SIZE_LENGTH = [4, 12, 26, 60, 220] as const;
export const shipLength = (s: RosterShip) => SIZE_LENGTH[s.size] * (s.id === 'whisper' ? 0.7 : s.id === 'streak' ? 1.2 : 1);

/** body = landing hull with a smooth skin; spine = open truss carrying modules; hulk = armoured or slab-sided hull; disc = passenger lifting disc */
export type Frame = 'body' | 'spine' | 'hulk' | 'disc' | 'yacht';
export type Module =
	| 'cockpit' | 'wings' | 'fins' | 'pods' | 'ring' | 'tanks' | 'cargo' | 'solar' | 'dish' | 'mast' | 'boom' | 'turret' | 'guns' | 'missiles' | 'bay'
	| 'drill' | 'claws' | 'arms' | 'hoses' | 'scoop' | 'furnace' | 'dome' | 'sail' | 'drones' | 'sensor' | 'cams' | 'cross' | 'nozzles' | 'beacons' | 'wheels' | 'lattice';
export interface Look { frame: Frame; hull: number; accent: number; drives: number; /** radiator area, 0..1 */ heat: number; /** hull half-width as a share of length */ beam: number; mods: Module[] }

const FAMILY: Record<Family, string[]> = {
	needle: ['kestrel', 'skiff', 'streak', 'chart', 'tracer', 'shrike'],
	nacelle: ['harrier', 'beacon', 'mercy', 'newshawk', 'ward', 'whisper'],
	stealth: ['veil', 'hush', 'anvil-wing', 'cutpurse', 'snare'],
	hauler: ['wayfarer', 'hauler-ps4', 'barge', 'hopper', 'miner', 'behemoth', 'scrapper', 'tug', 'smelter', 'forge', 'tanker', 'pump', 'hearth', 'wrench', 'gleaner', 'ember', 'pioneer', 'rover'],
	yacht: ['halcyon', 'envoy', 'lantern', 'prism', 'sail'],
	gunboat: ['gunboat', 'frigate'],
	capital: ['bulwark', 'meridian', 'ark', 'odyssey', 'orrery', 'hydro', 'compass'],
	twinhull: ['carrier', 'swarm'],
	liner: ['ferry', 'lab'],
	pod: ['pup', 'taxi'],
};
export const familyOf = (s: RosterShip): Family => (Object.keys(FAMILY) as Family[]).find((f) => FAMILY[f].includes(s.id)) ?? (s.size >= 3 ? 'capital' : 'needle');
const L_ = (frame: Frame, hull: number, accent: number, drives: number, heat: number, beam: number, ...mods: Module[]): Look => ({ frame, hull, accent, drives, heat, beam, mods });
const LOOKS: Record<string, Look> = {
	kestrel: L_('body', 0xb8c4d0, 0xff8a3a, 2, 0.2, 0.16, 'cockpit', 'wings', 'pods'),
	skiff: L_('body', 0xd9c9a0, 0x2f7d7a, 1, 0.2, 0.17, 'cockpit', 'wings'),
	shrike: L_('body', 0x6d7a88, 0xd9822b, 2, 0.45, 0.1, 'cockpit', 'wings', 'fins', 'guns', 'missiles'),
	harrier: L_('body', 0x596572, 0xc8322b, 3, 0.55, 0.11, 'cockpit', 'wings', 'fins', 'guns', 'missiles', 'turret'),
	snare: L_('spine', 0x7d7492, 0x7c5cff, 2, 0.6, 0.07, 'cockpit', 'boom', 'lattice', 'dish'),
	hearth: L_('hulk', 0x6f7d5e, 0xf2c230, 4, 0.4, 0.17, 'cockpit', 'bay', 'turret', 'pods'),
	'anvil-wing': L_('body', 0x4c555e, 0xe5484d, 3, 0.5, 0.13, 'cockpit', 'wings', 'bay', 'missiles'),
	frigate: L_('spine', 0x55626f, 0xd9822b, 3, 0.8, 0.09, 'tanks', 'turret', 'guns', 'missiles', 'dish', 'mast'),
	bulwark: L_('hulk', 0x47525d, 0xc8322b, 6, 1, 0.11, 'turret', 'guns', 'missiles', 'bay', 'mast', 'dish'),
	wayfarer: L_('spine', 0xbfa66e, 0x2e4668, 2, 0.5, 0.09, 'cockpit', 'cargo', 'tanks', 'dish'),
	'hauler-ps4': L_('hulk', 0x8d97a6, 0x5b4a78, 4, 0.5, 0.18, 'cockpit', 'cargo', 'tanks', 'bay'),
	meridian: L_('spine', 0xa2abb4, 0x2f7d7a, 5, 0.9, 0.08, 'tanks', 'cargo', 'ring', 'dish', 'mast'),
	lantern: L_('disc', 0xe6e0f0, 0xb98a2e, 3, 0.4, 0.3, 'ring', 'cockpit', 'dome'),
	whisper: L_('body', 0x8fa0ba, 0x66e0ff, 1, 0.5, 0.08, 'cockpit', 'dish', 'mast'),
	compass: L_('spine', 0xcf9f58, 0x2e4668, 1, 0.4, 0.1, 'cockpit', 'tanks', 'dish', 'boom', 'solar'),
	odyssey: L_('spine', 0xc8b68e, 0xc46b3c, 3, 0.75, 0.09, 'ring', 'tanks', 'sensor', 'dish', 'bay', 'solar'),
	prism: L_('disc', 0xd8e6f2, 0x66e0ff, 2, 0.3, 0.32, 'cockpit', 'dome'),
	miner: L_('hulk', 0xd0952f, 0x1c1d21, 2, 0.45, 0.17, 'cockpit', 'drill', 'tanks', 'arms'),
	behemoth: L_('hulk', 0xba7c24, 0x1c1d21, 4, 0.65, 0.18, 'cockpit', 'drill', 'tanks', 'bay', 'arms', 'mast'),
	scrapper: L_('hulk', 0x96683c, 0xf2c230, 2, 0.35, 0.19, 'cockpit', 'claws', 'cargo', 'arms'),
	orrery: L_('spine', 0xb4c3d4, 0x6c5ce7, 2, 0.45, 0.09, 'cockpit', 'sensor', 'dish', 'solar', 'lattice'),
	hydro: L_('spine', 0x86b381, 0xe9e7e2, 3, 0.45, 0.1, 'cockpit', 'ring', 'dome', 'tanks', 'solar'),
	mercy: L_('body', 0xf0f1f3, 0xc8322b, 2, 0.3, 0.17, 'cockpit', 'wings', 'cross', 'beacons', 'bay'),
	tanker: L_('spine', 0xc0c7d0, 0xf2c230, 3, 0.55, 0.09, 'cockpit', 'tanks', 'hoses'),
	pump: L_('spine', 0xd2c496, 0x2e4668, 1, 0.25, 0.14, 'cockpit', 'tanks', 'hoses'),
	wrench: L_('hulk', 0xdc9c3c, 0x2e4668, 2, 0.3, 0.17, 'cockpit', 'arms', 'mast', 'beacons'),
	newshawk: L_('body', 0xd45454, 0xf5f5f5, 1, 0.25, 0.13, 'cockpit', 'wings', 'cams', 'dish'),
	streak: L_('body', 0xff7a3a, 0xf5f5f5, 2, 0.35, 0.07, 'cockpit', 'wings', 'fins'),
	pup: L_('body', 0x808890, 0xf2c230, 1, 0.2, 0.15, 'cockpit', 'fins', 'guns'),
	rover: L_('hulk', 0xc4a36c, 0x2e4668, 0, 0.1, 0.24, 'cockpit', 'wheels', 'mast', 'solar'),
	hush: L_('body', 0x343a43, 0x5b4a78, 2, 0.35, 0.16, 'cockpit', 'wings', 'bay'),
	veil: L_('body', 0x20262f, 0x7c5cff, 1, 0.6, 0.1, 'cockpit', 'wings', 'dish'),
	cutpurse: L_('hulk', 0x6e3636, 0xf2c230, 3, 0.45, 0.13, 'cockpit', 'wings', 'turret', 'claws'),
	tracer: L_('body', 0x7e622a, 0xe5484d, 2, 0.4, 0.09, 'cockpit', 'fins', 'sensor', 'turret'),
	ember: L_('hulk', 0xc4422a, 0xf2c230, 3, 0.45, 0.15, 'cockpit', 'nozzles', 'tanks', 'hoses', 'beacons'),
	beacon: L_('body', 0xe8992e, 0xf5f5f5, 2, 0.3, 0.17, 'cockpit', 'wings', 'sensor', 'beacons', 'cross'),
	ward: L_('body', 0x35537f, 0xf5f5f5, 2, 0.35, 0.1, 'cockpit', 'wings', 'fins', 'turret', 'cams', 'beacons'),
	taxi: L_('body', 0xeac82c, 0x1c1d21, 1, 0.15, 0.17, 'cockpit', 'pods', 'beacons'),
	tug: L_('hulk', 0xbe7426, 0x1c1d21, 4, 0.55, 0.2, 'cockpit', 'arms', 'claws', 'beacons'),
	smelter: L_('spine', 0x86563a, 0xff7a3a, 3, 0.95, 0.1, 'cockpit', 'furnace', 'tanks', 'hoses', 'claws'),
	gleaner: L_('spine', 0x64a2b2, 0xe9e7e2, 3, 0.8, 0.09, 'cockpit', 'scoop', 'tanks', 'hoses'),
	forge: L_('hulk', 0xa89a3c, 0x1c1d21, 3, 0.55, 0.14, 'cockpit', 'arms', 'bay', 'drill', 'lattice'),
	swarm: L_('disc', 0x647e64, 0xf2c230, 3, 0.5, 0.3, 'bay', 'dish', 'drones'),
	lab: L_('spine', 0xd8e2ec, 0x2f7d7a, 2, 0.45, 0.1, 'cockpit', 'ring', 'sensor', 'dish', 'solar', 'dome'),
	chart: L_('body', 0x8fb596, 0x2e4668, 2, 0.35, 0.13, 'cockpit', 'wings', 'sensor', 'dish', 'boom'),
	sail: L_('spine', 0xf0e4bc, 0xb98a2e, 1, 0.15, 0.08, 'cockpit', 'sail', 'tanks'),
	ark: L_('spine', 0x93a1b1, 0xc46b3c, 6, 1, 0.08, 'ring', 'tanks', 'cargo', 'dome', 'dish', 'mast'),
	pioneer: L_('hulk', 0x9c8658, 0x2e4668, 3, 0.45, 0.14, 'cockpit', 'cargo', 'dome', 'arms', 'solar'),
	carrier: L_('hulk', 0x505b6a, 0xf2c230, 5, 1, 0.14, 'bay', 'turret', 'missiles', 'mast', 'dish', 'drones'),
	gunboat: L_('hulk', 0x625454, 0xe5484d, 3, 0.65, 0.11, 'cockpit', 'turret', 'guns', 'missiles'),
	halcyon: L_('yacht', 0xf4f1ea, 0xd4a94f, 0, 0, 0.105),
	envoy: L_('disc', 0xf0e6c8, 0x2e4668, 2, 0.3, 0.26, 'cockpit', 'ring', 'dome'),
	ferry: L_('hulk', 0xc4d0dc, 0x2f7d7a, 3, 0.45, 0.15, 'cockpit', 'ring', 'solar'),
	barge: L_('spine', 0x776750, 0xf2c230, 3, 0.45, 0.11, 'cockpit', 'cargo', 'tanks'),
	hopper: L_('hulk', 0xaab2bc, 0xff8a3a, 1, 0.1, 0.24, 'cockpit', 'cargo'),
};
export const lookOf = (s: RosterShip): Look => LOOKS[s.id] ?? L_(s.size >= 3 ? 'spine' : 'body', 0xaab2bc, 0xff8a3a, 1 + s.size, 0.3, 0.12, 'cockpit');

export const materials = (THREE: Three): Record<Slot, T.Material> => {
	const panel = sharedTextures(THREE, 'hullPanel', { size: 1024 }), grime = sharedTextures(THREE, 'hullPanel', { size: 512, tint: 0xffffff }); // white base: only the dirt, streaks and grooves tint the paint
	const paint = new THREE.MeshPhysicalMaterial({ vertexColors: true, metalness: 0.38, roughness: 0.75, map: grime.map, roughnessMap: panel.roughnessMap, normalMap: panel.normalMap, clearcoat: 0.8, clearcoatRoughness: 0.18, side: THREE.DoubleSide });
	paint.normalScale.setScalar(0.35);
	const metal = pbrMaterial(THREE, 'darkMetal', { size: 512, params: { vertexColors: true, side: THREE.DoubleSide } }).material; metal.map = null; metal.metalness = 0.82; metal.roughness = 0.9;
	const lit = () => new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, side: THREE.DoubleSide });
	return {
		paint, metal, chrome: new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: 0.24, side: THREE.DoubleSide }),
		glass: new THREE.MeshPhysicalMaterial({ vertexColors: true, metalness: 0.85, roughness: 0.04, clearcoat: 1, transparent: true, opacity: 0.5, side: THREE.DoubleSide }), /* the old tinted glass, a little lighter so the cabin shows */
		glow: lit(), lamp: lit(),
		plume: new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
	};
};

/** Four lift jets under the belly: what holds the ship up on a vertical take-off. Each sits just below whatever hull is over it. */
function liftJets(c: Ctx, W: number) {
	const { THREE, rig, mech, L } = c, r = Math.max(0.07, L * 0.022), reach = Math.max(r * 2.5, L * 0.06);
	const feet = c.mods.has('wheels') ? [] : c.gear.flatMap((g) => g.spots.map(([x, z]) => ({ x: Math.abs(x), z, clear: r + 3.4 * g.r })));
	const spots = [-1, 1].flatMap((sx) => [-1, 1].map((sz) => { let x = W * 0.55; const z = sz * L * 0.22; /* never stand a jet over its own landing foot: move it inboard, or outboard if there is no room */
		for (const f of feet) if (Math.abs(z - f.z) < f.clear && Math.abs(x - f.x) < f.clear) x = f.x - f.clear > r ? f.x - f.clear : f.x + f.clear;
		return [sx * x, z]; }));
	const found = spots.map(([x, z]) => rig.lowestUnder(x, z, reach)), known = found.filter(Number.isFinite), deepest = known.length ? Math.min(...known) : 0;
	spots.forEach(([x, z], i) => {
		const y = Number.isFinite(found[i]) ? found[i] : deepest;
		rig.add('metal', new THREE.CylinderGeometry(r * 1.15, r * 1.3, r * 0.9, 16).translate(x, y + r * 0.2, z), rig.root, 0x3a414c);
		rig.add('chrome', new THREE.TorusGeometry(r, r * 0.16, 6, 20).rotateX(Math.PI / 2).translate(x, y - r * 0.28, z), rig.root, 0xc7cfda);
		rig.add('glow', new THREE.CircleGeometry(r * 0.82, 16).rotateX(Math.PI / 2).translate(x, y - r * 0.27, z), rig.root, 0xff9a3a);
		const flame = rig.bone(`lift.plume.${i}`, [x, y - r * 0.3, z]);
		rig.nozzles.push({ bone: rig.root, at: [x, y - r * 0.4, z], r: r * 0.8, kind: 'lift' });
		rig.add('plume', new THREE.ConeGeometry(r * 0.85, r * 7, 14, 1, true).rotateX(Math.PI).translate(x, y - r * 3.8, z), flame, 0xffb45a);
		mech.on((s, t) => { const k = s.lift; if (k > 0.01) flame.scale.set(0.7 + 0.3 * k, k * (1 + Math.sin(t * 51 + i) * 0.06), 0.7 + 0.3 * k); else flame.scale.setScalar(0.001); });
	});
}

/** Build a ship, length-normalised to `shipLength`. One SkinnedMesh per material, all on one skeleton; `userData.mech` drives it. */
export function buildShip(THREE: Three, id: string): T.Group {
	const s = rosterById(id); if (!s) { const g = new THREE.Group(); g.name = `ship:${id}`; return g; }
	const L = shipLength(s), look = lookOf(s), rig = new Rig(THREE), mech = new Mechanics(rig), kit = mechKit(mech), batch = new Batch(THREE);
	const seed = [...id].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) | 0, 7) >>> 0;
	const c: Ctx = { THREE, rig, mech, kit, batch, L, size: s.size, seed, base: look.hull, accent: look.accent, ns: 16 + s.size * 5, nt: 5 + Math.min(3, s.size), mods: new Set(look.mods), gear: [] };
	const family = familyOf(s), dims = FAMILIES[family](c);
	mountModules(c, family, dims);
	batch.flush(rig);
	liftJets(c, dims.W);
	if (!c.mods.has('wheels')) fitLegs(c);
	const mats = materials(THREE), g = rig.build(mats); g.name = `ship:${id}`;
	for (const [slot, mat] of Object.entries(mats)) if (!g.children.some((o) => o.name === slot)) mat.dispose();
	/* exhaust anchors: an empty at each nozzle, riding its gimbal or pod, pointing -Z (main) or -Y (lift); the flight scene hangs its plumes there */
	g.updateMatrixWorld(true); g.userData.nozzles = rig.nozzles.map((n) => { const a = new THREE.Object3D(), w = new THREE.Vector3(); n.bone.getWorldPosition(w); a.position.set(n.at[0] - w.x, n.at[1] - w.y, n.at[2] - w.z); if (n.kind === 'lift') a.rotation.x = -Math.PI / 2; a.name = `nozzle-${n.kind}`; n.bone.add(a); return { anchor: a, r: n.r, kind: n.kind }; });
	mech.set({ ...REST }); g.userData.mech = mech; g.userData.size = s.size; g.userData.look = look; g.userData.eye = c.eye ?? [0, dims.deck * 0.95, L * 0.22]; g.userData.glazing = c.glazing ?? []; g.updateMatrixWorld(true);
	return g;
}

export function disposeShip(g: T.Object3D) {
	g.traverse((o) => { const m = o as T.SkinnedMesh; if (m.geometry) m.geometry.dispose(); m.skeleton?.dispose(); const mat = m.material as T.Material | T.Material[] | undefined; if (Array.isArray(mat)) mat.forEach((x) => x.dispose()); else mat?.dispose(); });
}
