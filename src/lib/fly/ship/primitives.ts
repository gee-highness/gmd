// src/lib/fly/ship/primitives.ts
// Placeholder 3D models for every roster ship, built only from three.js primitives (docs/fly/16). Nose points +Z, up is +Y, engines at -Z.
// Replace per ship with a real model later: `buildShip` is the only entry point the game uses. Dimensions are metres.
import type * as T from 'three';
import { pbrMaterial, scaleUV } from '../gfx/pbr';
import { rosterById, type RosterShip } from '../ships/roster';

type Three = typeof import('three');
export const SIZE_LENGTH = [4, 12, 26, 60, 220] as const;
export const shipLength = (s: RosterShip) => SIZE_LENGTH[s.size] * (s.id === 'whisper' ? 0.7 : s.id === 'streak' ? 1.2 : 1);

type Hull = 'dart' | 'capsule' | 'box' | 'wing' | 'spine' | 'drum' | 'saucer';
interface Look { hull: Hull; wings?: number; fins?: number; engines: number; pods?: number; extras?: ('dish' | 'boom' | 'ring' | 'drill' | 'claws' | 'turret' | 'tanks' | 'arms' | 'cams' | 'bay' | 'glass' | 'hoses' | 'drum' | 'galleries' | 'sensor')[]; colour: number }
const LOOKS: Record<string, Look> = {
	kestrel: { hull: 'capsule', wings: 1, fins: 1, engines: 2, pods: 2, extras: ['glass'], colour: 0xb8c4d0 }, skiff: { hull: 'capsule', wings: 1, engines: 1, extras: ['glass'], colour: 0xe8d9a8 },
	shrike: { hull: 'dart', wings: 1, fins: 2, engines: 2, colour: 0x7a8794 }, harrier: { hull: 'dart', wings: 1, fins: 2, engines: 3, extras: ['turret'], colour: 0x66727f },
	snare: { hull: 'spine', engines: 2, extras: ['boom', 'ring'], colour: 0x8a7fa0 }, hearth: { hull: 'box', engines: 4, extras: ['bay'], colour: 0x7d8a6a },
	'anvil-wing': { hull: 'wing', engines: 3, extras: ['bay'], colour: 0x555e66 }, frigate: { hull: 'spine', fins: 2, engines: 3, extras: ['galleries', 'turret'], colour: 0x5f6b78 },
	bulwark: { hull: 'spine', fins: 2, engines: 6, extras: ['galleries', 'turret', 'bay'], colour: 0x4e5964 },
	wayfarer: { hull: 'spine', engines: 2, extras: ['bay', 'tanks'], colour: 0xc9b27a }, 'hauler-ps4': { hull: 'box', engines: 4, extras: ['glass', 'tanks', 'bay'], colour: 0x9aa3b0 },
	meridian: { hull: 'spine', engines: 5, extras: ['tanks', 'bay', 'ring'], colour: 0xa7b0b8 }, lantern: { hull: 'saucer', engines: 3, extras: ['ring', 'glass'], colour: 0xe6e0f0 },
	whisper: { hull: 'dart', engines: 1, extras: ['dish'], colour: 0x9fb0c8 }, compass: { hull: 'capsule', engines: 1, extras: ['dish', 'boom'], colour: 0xd4a65f },
	odyssey: { hull: 'box', engines: 3, extras: ['sensor', 'glass', 'bay'], colour: 0xcdbb94 }, prism: { hull: 'saucer', engines: 2, extras: ['glass'], colour: 0xd8e6f2 },
	miner: { hull: 'box', engines: 2, extras: ['drill', 'tanks'], colour: 0xd49a3a }, behemoth: { hull: 'box', engines: 4, extras: ['drill', 'tanks', 'bay'], colour: 0xc2842a },
	scrapper: { hull: 'box', engines: 2, extras: ['claws'], colour: 0xa07040 }, orrery: { hull: 'capsule', engines: 2, extras: ['sensor', 'dish'], colour: 0xb9c8d8 },
	hydro: { hull: 'drum', engines: 3, extras: ['drum', 'glass'], colour: 0x8fc08a }, mercy: { hull: 'capsule', wings: 1, engines: 2, extras: ['glass', 'bay'], colour: 0xf2f2f2 },
	tanker: { hull: 'spine', engines: 3, extras: ['tanks', 'hoses'], colour: 0xc4cad2 }, pump: { hull: 'capsule', engines: 1, extras: ['tanks', 'hoses'], colour: 0xd6c9a0 },
	wrench: { hull: 'box', engines: 2, extras: ['arms'], colour: 0xe0a040 }, newshawk: { hull: 'capsule', wings: 1, engines: 1, extras: ['cams', 'dish'], colour: 0xe05a5a },
	streak: { hull: 'dart', engines: 2, colour: 0xff7a3a }, pup: { hull: 'dart', wings: 1, engines: 1, extras: ['turret'], colour: 0x808890 },
	hush: { hull: 'capsule', wings: 1, engines: 2, extras: ['bay'], colour: 0x3a4048 }, veil: { hull: 'dart', wings: 1, engines: 1, extras: ['dish'], colour: 0x222831 }, cutpurse: { hull: 'wing', engines: 3, extras: ['turret', 'claws'], colour: 0x7a3a3a },
	tracer: { hull: 'dart', fins: 2, engines: 2, extras: ['sensor', 'turret'], colour: 0x8a6a2a }, ember: { hull: 'box', engines: 3, extras: ['hoses', 'tanks'], colour: 0xd04a2a }, beacon: { hull: 'capsule', wings: 1, engines: 2, extras: ['sensor', 'glass'], colour: 0xf0a030 },
	ward: { hull: 'dart', wings: 1, fins: 1, engines: 2, extras: ['turret', 'cams'], colour: 0x3a5a8a }, taxi: { hull: 'capsule', engines: 1, extras: ['glass'], colour: 0xf2d230 }, tug: { hull: 'box', engines: 4, extras: ['arms', 'claws'], colour: 0xc47a2a },
	smelter: { hull: 'drum', engines: 3, extras: ['tanks', 'drum', 'hoses'], colour: 0x8a5a3a }, gleaner: { hull: 'spine', engines: 3, extras: ['tanks', 'ring', 'hoses'], colour: 0x6aa8b8 }, forge: { hull: 'box', engines: 3, extras: ['arms', 'bay', 'drill'], colour: 0xb0a040 },
	swarm: { hull: 'saucer', engines: 3, extras: ['bay', 'dish'], colour: 0x6a8a6a }, lab: { hull: 'drum', engines: 2, extras: ['sensor', 'glass', 'dish'], colour: 0xdfe8f0 }, chart: { hull: 'capsule', wings: 1, engines: 2, extras: ['sensor', 'dish', 'boom'], colour: 0x9ac0a0 },
	sail: { hull: 'wing', engines: 1, extras: ['ring', 'boom'], colour: 0xf4e8c0 }, ark: { hull: 'drum', engines: 6, extras: ['drum', 'galleries', 'glass', 'ring'], colour: 0x9aa8b8 }, pioneer: { hull: 'box', engines: 3, extras: ['galleries', 'bay', 'arms'], colour: 0xa08a60 },
	carrier: { hull: 'box', fins: 2, engines: 5, extras: ['bay', 'turret', 'galleries'], colour: 0x555f70 }, gunboat: { hull: 'spine', fins: 2, engines: 3, extras: ['turret', 'turret'], colour: 0x6a5a5a }, envoy: { hull: 'saucer', engines: 2, extras: ['glass', 'ring'], colour: 0xf0e6c8 },
	ferry: { hull: 'box', engines: 3, extras: ['galleries', 'glass'], colour: 0xc8d4e0 }, barge: { hull: 'box', engines: 3, extras: ['bay', 'tanks'], colour: 0x7a6a50 },
	rover: { hull: 'box', engines: 0, extras: ['glass'], colour: 0xc8a870 }, hopper: { hull: 'box', engines: 1, colour: 0xb0b8c0 },
};
const CAREER_COLOUR: Record<string, number> = { starter: 0xb8c4d0, military: 0x66727f, transport: 0xb0b8c0, exploration: 0xcdbb94, industrial: 0xc2842a, support: 0xe0e0e0, competition: 0xff7a3a, covert: 0x2a2f38, civic: 0xf0b030, frontier: 0xa08a60 };
export const lookOf = (s: RosterShip): Look => LOOKS[s.id] ?? { hull: s.size >= 3 ? 'spine' : 'capsule', engines: 1 + s.size, colour: CAREER_COLOUR[s.career] ?? 0xaaaaaa };

/** Build a ship from primitives, length-normalised to `shipLength`. Every mesh shares a handful of materials; call `disposeShip` to free it. */
export function buildShip(THREE: Three, id: string): T.Group {
	const s = rosterById(id); const g = new THREE.Group(); g.name = `ship:${id}`; if (!s) return g;
	const L = shipLength(s), look = lookOf(s); const W = L * (look.hull === 'wing' ? 1.1 : look.hull === 'saucer' ? 0.9 : look.hull === 'box' ? 0.45 : 0.28);
	const hullM = pbrMaterial(THREE, 'hullPanel', { size: 512, tint: look.colour }).material, darkM = pbrMaterial(THREE, 'darkMetal', { size: 512 }).material; const tile = Math.max(1, L * 0.3);
	const glassM = new THREE.MeshStandardMaterial({ color: 0x88ddff, metalness: 0.9, roughness: 0.1, transparent: true, opacity: 0.7 }), glowM = new THREE.MeshBasicMaterial({ color: 0x9fe8ff }), accentM = new THREE.MeshStandardMaterial({ color: 0xff8a3a, metalness: 0.3, roughness: 0.5 });
	const add = (geo: T.BufferGeometry, m: T.Material, x = 0, y = 0, z = 0) => { const mesh = new THREE.Mesh(scaleUV(geo, tile), m); mesh.position.set(x, y, z); g.add(mesh); return mesh; };
	const rz = (geo: T.BufferGeometry) => geo.rotateX(Math.PI / 2); // cylinders/cones along +Z
	// hull
	switch (look.hull) {
		case 'dart': add(rz(new THREE.ConeGeometry(W * 0.5, L, 6)), hullM, 0, 0, 0); break;
		case 'capsule': add(rz(new THREE.CylinderGeometry(W * 0.5, W * 0.5, L * 0.7, 14)), hullM, 0, 0, -L * 0.05); add(new THREE.SphereGeometry(W * 0.5, 14, 10), hullM, 0, 0, L * 0.3); break;
		case 'box': add(new THREE.BoxGeometry(W, W * 0.6, L * 0.85), hullM, 0, 0, 0); add(new THREE.BoxGeometry(W * 0.7, W * 0.4, L * 0.2), darkM, 0, W * 0.05, L * 0.5); break;
		case 'wing': add(new THREE.BoxGeometry(W, L * 0.06, L * 0.5), hullM, 0, 0, 0); add(rz(new THREE.ConeGeometry(L * 0.12, L * 0.5, 5)), hullM, 0, 0, L * 0.25); break;
		case 'spine': add(new THREE.BoxGeometry(W * 0.4, W * 0.4, L), hullM, 0, 0, 0); add(rz(new THREE.ConeGeometry(W * 0.3, L * 0.18, 6)), hullM, 0, 0, L * 0.58); for (let i = 0; i < 3; i++) add(new THREE.BoxGeometry(W * 0.9, W * 0.14, L * 0.1), darkM, 0, 0, -L * 0.3 + i * L * 0.25); break;
		case 'drum': add(rz(new THREE.CylinderGeometry(W * 0.5, W * 0.5, L * 0.7, 20)), hullM, 0, 0, 0); add(rz(new THREE.ConeGeometry(W * 0.4, L * 0.2, 12)), hullM, 0, 0, L * 0.45); break;
		case 'saucer': add(new THREE.CylinderGeometry(W * 0.5, W * 0.5, L * 0.2, 24), hullM, 0, 0, 0); add(new THREE.SphereGeometry(W * 0.22, 12, 8), glassM, 0, L * 0.1, L * 0.15); break;
	}
	if (look.wings) for (const sx of [-1, 1]) add(new THREE.BoxGeometry(W * 1.2, L * 0.02, L * 0.25), hullM, sx * W * 0.8, 0, -L * 0.15);
	if (look.fins) for (let i = 0; i < look.fins; i++) { const sx = look.fins === 1 ? 0 : i ? 1 : -1; add(new THREE.BoxGeometry(L * 0.02, L * 0.18, L * 0.18), accentM, sx * W * 0.4, L * 0.1, -L * 0.38); }
	if (look.pods) for (const sx of [-1, 1]) add(rz(new THREE.CylinderGeometry(W * 0.16, W * 0.16, L * 0.4, 10)), darkM, sx * W * 0.9, 0, -L * 0.05);
	// engines
	const ex = look.engines, er = Math.max(0.18, W * (ex > 3 ? 0.09 : 0.14));
	for (let i = 0; i < ex; i++) { const x = (i - (ex - 1) / 2) * er * 2.6; add(rz(new THREE.CylinderGeometry(er, er * 1.3, er * 2.2, 10)), darkM, x, 0, -L * 0.48); add(rz(new THREE.CircleGeometry(er * 0.9, 10)).rotateY(Math.PI), glowM, x, 0, -L * 0.48 - er * 1.1); }
	// extras
	for (const e of look.extras ?? []) {
		if (e === 'glass') add(new THREE.SphereGeometry(W * 0.22, 12, 8), glassM, 0, W * 0.2, L * 0.25);
		if (e === 'dish') { add(new THREE.SphereGeometry(W * 0.55, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), hullM, 0, W * 0.5, -L * 0.1).rotation.x = -0.4; }
		if (e === 'boom') add(rz(new THREE.CylinderGeometry(W * 0.04, W * 0.04, L * 0.6, 6)), darkM, 0, 0, L * 0.7);
		if (e === 'ring') add(new THREE.TorusGeometry(W * 0.6, W * 0.05, 8, 24), glowM, 0, 0, L * (look.hull === 'saucer' ? 0 : 0.2)).rotation.x = look.hull === 'saucer' ? Math.PI / 2 : 0;
		if (e === 'drill') { add(rz(new THREE.ConeGeometry(W * 0.2, L * 0.5, 8)), darkM, 0, -W * 0.1, L * 0.72).rotation.x = Math.PI / 2; }
		if (e === 'claws') for (const sx of [-1, 1]) add(new THREE.BoxGeometry(W * 0.1, W * 0.1, L * 0.35), accentM, sx * W * 0.4, -W * 0.15, L * 0.55);
		if (e === 'turret') { add(new THREE.SphereGeometry(W * 0.14, 8, 6), darkM, 0, -W * 0.28, L * 0.05); add(rz(new THREE.CylinderGeometry(W * 0.025, W * 0.025, L * 0.15, 5)), darkM, 0, -W * 0.28, L * 0.15); }
		if (e === 'tanks') for (const sx of [-1, 1]) add(rz(new THREE.CylinderGeometry(W * 0.2, W * 0.2, L * 0.5, 12)), accentM, sx * W * 0.6, -W * 0.05, -L * 0.05);
		if (e === 'arms') for (const sx of [-1, 1]) add(new THREE.BoxGeometry(W * 0.08, W * 0.08, L * 0.4), accentM, sx * W * 0.55, W * 0.1, L * 0.35);
		if (e === 'cams') for (const sx of [-1, 1]) add(new THREE.BoxGeometry(W * 0.12, W * 0.12, W * 0.12), darkM, sx * W * 0.5, W * 0.15, L * 0.3);
		if (e === 'bay') add(new THREE.BoxGeometry(W * 0.62, W * 0.04, L * 0.3), darkM, 0, -W * 0.3, 0);
		if (e === 'hoses') add(new THREE.TorusGeometry(W * 0.3, W * 0.03, 6, 16), accentM, 0, W * 0.2, -L * 0.2);
		if (e === 'drum') add(new THREE.TorusGeometry(W * 0.5, W * 0.04, 8, 24), glowM, 0, 0, L * 0.1);
		if (e === 'galleries') for (const sx of [-1, 1]) add(new THREE.BoxGeometry(W * 0.12, W * 0.12, L * 0.5), darkM, sx * W * 0.5, 0, 0);
		if (e === 'sensor') add(rz(new THREE.CylinderGeometry(W * 0.3, W * 0.3, W * 0.2, 16)), glassM, 0, W * 0.45, L * 0.1);
	}
	return g;
}
export function disposeShip(g: T.Object3D) { g.traverse((o) => { const m = o as T.Mesh; if (m.geometry) m.geometry.dispose(); const mat = m.material as T.Material | T.Material[] | undefined; if (Array.isArray(mat)) mat.forEach((x) => x.dispose()); else mat?.dispose(); }); }
