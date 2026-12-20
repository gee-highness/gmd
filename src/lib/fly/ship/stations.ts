// src/lib/fly/ship/stations.ts
// Station catalogue, builders and collision proxies (docs/fly/TODO P7). Each has a docking collar on +Z at `collarZ`. Metres.
import type * as T from 'three';
import { materials } from './primitives';
import { buildStationModel, type StationStyle } from './kit/station';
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
const STYLE: Record<StationKind, StationStyle> = { ring: 'spire', tether: 'spire', hub: 'garden', market: 'garden', truss: 'truss', depot: 'depot', drydock: 'yard' };
/** A station with its mechanisms on `userData.mech`: call `mech.update(dt)` each frame to turn its rings and work its cranes. */
export function buildStation(THREE: Three, kind: StationKind): T.Group {
	const g = buildStationModel(THREE, STYLE[kind], materials(THREE));
	const pad = new THREE.Mesh(new THREE.TorusGeometry(Math.max(10, collarZ(kind) / 3), 1.2, 8, 48), new THREE.MeshBasicMaterial({ color: 0x6eebff })); pad.position.z = collarZ(kind); pad.name = 'collar'; g.add(pad);
	return g;
}

/** Collision proxies per kind (station frame, +Z toward the docking collar). The collar mouth is left open so ships can dock. */
import type { StaticPart } from '../physics/world';
export function stationColliders(kind: StationKind): StaticPart[] {
	const P: StaticPart[] = [];
	const hub = (r: number, len: number, z = 0) => P.push({ shape: { kind: 'cylinderZ', r, halfLen: len / 2 }, pos: [0, 0, z] });
	const circle = (R: number, r: number, z: number) => { const n = Math.ceil((Math.PI * R) / r); for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; P.push({ shape: { kind: 'ball', r }, pos: [Math.cos(a) * R, Math.sin(a) * R, z] }); } };
	const spire = () => { P.push({ shape: { kind: 'cylinderZ', r: 16, halfLen: 130 }, pos: [0, 0, -88] }); hub(14, 20, 30); circle(120, 9, -12); circle(84, 7, -96); circle(50, 5, -158); };
	const garden = () => { hub(8, 22, 31); P.push({ shape: { kind: 'box', h: [18, 95, 18] }, pos: [0, 4, 0] }); for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + Math.PI / 4, r = i % 2 ? 30 : 36, x = Math.sin(a) * 86, z = Math.cos(a) * 86; P.push({ shape: { kind: 'ball', r }, pos: [x, 6, z] }, { shape: { kind: 'box', h: [r * 1.3, 8, r * 1.3] }, pos: [x, -3, z] }); for (const k of [36, 58]) P.push({ shape: { kind: 'ball', r: 9 }, pos: [Math.sin(a) * k, 0, Math.cos(a) * k] }); } };
	if (kind === 'ring' || kind === 'tether') spire();
	if (kind === 'hub' || kind === 'market') garden();
	if (kind === 'truss') { P.push({ shape: { kind: 'box', h: [7, 7, 80] }, pos: [0, 0, 0] }, { shape: { kind: 'box', h: [40, 1, 15] }, pos: [60, 0, -50] }, { shape: { kind: 'box', h: [40, 1, 15] }, pos: [-60, 0, -50] }); hub(18, 40, 40); }
	if (kind === 'depot') { for (let i = 0; i < 4; i++) P.push({ shape: { kind: 'ball', r: 18 }, pos: [((i % 2) - 0.5) * 44, (Math.floor(i / 2) - 0.5) * 44, -10] }); hub(10, 100); }
	if (kind === 'drydock') { P.push({ shape: { kind: 'box', h: [3, 35, 75] }, pos: [45, 0, 0] }, { shape: { kind: 'box', h: [3, 35, 75] }, pos: [-45, 0, 0] }, { shape: { kind: 'box', h: [50, 2, 75] }, pos: [0, 33, 0] }); hub(16, 20, 55); }
	return P;
}
