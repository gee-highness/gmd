// src/lib/fly/ship/stations.ts
// Station catalogue and primitive builders (docs/fly/TODO P7). Each has a docking collar on +Z at `collarZ`. Metres.
import type * as T from 'three';
import { pbrMaterial, scaleUV } from '../gfx/pbr';
type Three = typeof import('three');
export type StationKind = 'ring' | 'hub' | 'truss' | 'depot' | 'drydock' | 'tether' | 'market';
export interface StationDef { id: string; name: string; kind: StationKind; body: string; services: ('refuel' | 'repair' | 'market' | 'missions' | 'medbay' | 'hangar')[]; spin: boolean }
export const STATIONS: StationDef[] = [
	{ id: 'aegis-ring', name: 'Aegis Ring', kind: 'ring', body: 'Earth', services: ['refuel', 'repair', 'market', 'missions', 'medbay', 'hangar'], spin: true },
	{ id: 'geo-hub', name: 'GEO Hub', kind: 'hub', body: 'Earth', services: ['refuel', 'market', 'missions'], spin: false },
	{ id: 'tether-terminal', name: 'Tether Terminal', kind: 'tether', body: 'Earth', services: ['refuel', 'market', 'missions'], spin: false },
	{ id: 'drydock', name: 'Drydock', kind: 'drydock', body: 'Earth', services: ['repair', 'hangar'], spin: false },
	{ id: 'l1-gateway', name: 'L1 Gateway', kind: 'truss', body: 'Moon', services: ['refuel', 'repair', 'missions'], spin: false },
	{ id: 'pharos', name: 'Pharos', kind: 'depot', body: 'Moon', services: ['refuel', 'market'], spin: false },
	{ id: 'mars-line', name: 'Mars Line Depot', kind: 'depot', body: 'Mars', services: ['refuel', 'repair', 'market', 'missions'], spin: false },
	{ id: 'charon-light', name: 'Charon Light', kind: 'market', body: 'Pluto', services: ['refuel', 'market'], spin: false },
];
export const stationFor = (body: string) => STATIONS.find((s) => s.body === body) ?? STATIONS[0];
export const collarZ = (k: StationKind) => ({ ring: 48, hub: 40, truss: 60, depot: 50, drydock: 70, tether: 45, market: 40 }[k]);
export function buildStation(THREE: Three, kind: StationKind): T.Group {
	const g = new THREE.Group(), m = pbrMaterial(THREE, 'hullPanel', { size: 512, tint: 0xcfd6e0 }).material, d = pbrMaterial(THREE, 'darkMetal', { size: 512 }).material, glow = new THREE.MeshBasicMaterial({ color: 0x6eebff });
	const add = (geo: T.BufferGeometry, mat: T.Material, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(scaleUV(geo, 30), mat); o.position.set(x, y, z); g.add(o); return o; };
	const cyl = (r: number, h: number) => new THREE.CylinderGeometry(r, r, h, 16).rotateX(Math.PI / 2);
	if (kind === 'ring') { add(new THREE.TorusGeometry(120, 6, 8, 48), m); add(cyl(22, 90), m); for (let i = 0; i < 4; i++) add(new THREE.BoxGeometry(240, 3, 3), m).rotation.z = (i * Math.PI) / 4; }
	if (kind === 'hub') { add(new THREE.SphereGeometry(28, 16, 12), m); add(cyl(14, 80), d); for (const sx of [-1, 1]) add(new THREE.BoxGeometry(90, 1, 40), d, sx * 70, 0, -10); }
	if (kind === 'truss') { add(new THREE.BoxGeometry(14, 14, 160), d); for (let i = -3; i <= 3; i++) add(new THREE.BoxGeometry(40, 2, 2), m, 0, 0, i * 20); add(cyl(18, 40), m, 0, 0, 40); for (const sx of [-1, 1]) add(new THREE.BoxGeometry(80, 1, 30), glow, sx * 60, 0, -50); }
	if (kind === 'depot') { for (let i = 0; i < 4; i++) add(new THREE.SphereGeometry(18, 14, 10), m, ((i % 2) - 0.5) * 44, (Math.floor(i / 2) - 0.5) * 44, -10); add(cyl(10, 100), d); }
	if (kind === 'drydock') { for (const sx of [-1, 1]) add(new THREE.BoxGeometry(6, 70, 150), d, sx * 45, 0, 0); add(new THREE.BoxGeometry(100, 4, 150), m, 0, 33, 0); add(cyl(16, 40), m, 0, 0, 80); }
	if (kind === 'tether') { add(cyl(30, 70), m); add(new THREE.CylinderGeometry(1, 1, 400, 6), glow, 0, -200, 0); add(new THREE.TorusGeometry(40, 3, 8, 24), glow, 0, 0, -20); }
	if (kind === 'market') { add(new THREE.OctahedronGeometry(40), m); add(new THREE.TorusGeometry(55, 2, 6, 32), glow); add(cyl(10, 60), d, 0, 0, 30); }
	const pad = add(new THREE.TorusGeometry(Math.max(10, collarZ(kind) / 3), 1.2, 6, 24), glow, 0, 0, collarZ(kind)); pad.name = 'collar';
	return g;
}

/** Collision proxies per kind (station frame, +Z toward the docking collar). The collar mouth is left open so ships can dock. */
import type { StaticPart } from '../physics/world';
export function stationColliders(kind: StationKind): StaticPart[] {
	const P: StaticPart[] = [];
	const hub = (r: number, len: number, z = 0) => P.push({ shape: { kind: 'cylinderZ', r, halfLen: len / 2 }, pos: [0, 0, z] });
	if (kind === 'ring') { hub(22, 90); const n = 24, R = 120; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; P.push({ shape: { kind: 'ball', r: 8 }, pos: [Math.cos(a) * R, Math.sin(a) * R, 0] }); } for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 4, c = Math.cos(a), sn = Math.sin(a); for (const t of [-90, -60, -30, 30, 60, 90]) P.push({ shape: { kind: 'ball', r: 4 }, pos: [c * t, sn * t, 0] }); } }
	if (kind === 'hub') { P.push({ shape: { kind: 'ball', r: 28 }, pos: [0, 0, 0] }, { shape: { kind: 'box', h: [45, 1, 20] }, pos: [70, 0, -10] }, { shape: { kind: 'box', h: [45, 1, 20] }, pos: [-70, 0, -10] }); hub(14, 80); }
	if (kind === 'truss') { P.push({ shape: { kind: 'box', h: [7, 7, 80] }, pos: [0, 0, 0] }, { shape: { kind: 'box', h: [40, 1, 15] }, pos: [60, 0, -50] }, { shape: { kind: 'box', h: [40, 1, 15] }, pos: [-60, 0, -50] }); hub(18, 40, 40); }
	if (kind === 'depot') { for (let i = 0; i < 4; i++) P.push({ shape: { kind: 'ball', r: 18 }, pos: [((i % 2) - 0.5) * 44, (Math.floor(i / 2) - 0.5) * 44, -10] }); hub(10, 100); }
	if (kind === 'drydock') { P.push({ shape: { kind: 'box', h: [3, 35, 75] }, pos: [45, 0, 0] }, { shape: { kind: 'box', h: [3, 35, 75] }, pos: [-45, 0, 0] }, { shape: { kind: 'box', h: [50, 2, 75] }, pos: [0, 33, 0] }); hub(16, 20, 55); }
	if (kind === 'tether') { hub(30, 70); P.push({ shape: { kind: 'box', h: [1, 200, 1] }, pos: [0, -200, 0] }); }
	if (kind === 'market') { P.push({ shape: { kind: 'ball', r: 40 }, pos: [0, 0, 0] }); hub(10, 60, 30); }
	return P;
}
