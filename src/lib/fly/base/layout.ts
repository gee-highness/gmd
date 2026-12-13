// src/lib/fly/base/layout.ts
// The Vault base under the elevator (docs/fly/23-base-plan.md): rooms, doors, screens and props as plain data on a metre grid
// (+X east, +Z south, y up), plus the collision maths used by the first-person walker. Pure functions, no three.js.
export type RoomId = 'quarters' | 'command' | 'science' | 'lounge' | 'bay' | 'workshop';
export interface Rect { x0: number; x1: number; z0: number; z1: number }
export interface Room extends Rect { id: RoomId; name: string; ceiling: number; tone: 'warm' | 'cool' | 'amber' | 'green'; floor: 'plate' | 'concrete' | 'panel' }
export interface Door { id: string; x: number; z: number; /** wall runs along 'x' (door in a horizontal wall) or 'z' */ along: 'x' | 'z'; width: number; rooms: [RoomId | 'gantry', RoomId | 'gantry'] }
export type Tab = 'Fleet' | 'Jobs' | 'Market' | 'Worlds' | 'Science' | 'Codex' | 'Crew' | 'People' | 'HUD' | 'Career' | 'Status';
export interface Screen { id: string; room: RoomId; label: string; /** the Terminal tab it opens, or 'launch' for the launch console */ opens: Tab | 'launch'; x: number; z: number; /** unit normal pointing into the room */ nx: number; nz: number; w: number; h: number; y: number }
export type PropKind = 'bed' | 'wardrobe' | 'nightstand' | 'dresser' | 'plant' | 'counter' | 'fridge' | 'sofa' | 'coffeetable' | 'table' | 'holotable' | 'chair' | 'microscope' | 'globe' | 'cabinet' | 'workbench' | 'engine' | 'shelves' | 'crate' | 'locker' | 'console' | 'rug';
export interface Prop { id: string; room: RoomId; kind: PropKind; x: number; z: number; w: number; d: number; h: number; /** rotation in quarter turns (swaps w/d on use) is baked in: w is the X extent, d the Z extent */ solid: boolean }

export const WALL_T = 0.3;
export const PLAYER_R = 0.35;
export const EYE = 1.62;
export const BOUNDS: Rect = { x0: -18, x1: 18, z0: -16, z1: 20 };
export const ROOMS: Room[] = [
	{ id: 'quarters', name: 'Quarters', x0: -18, x1: -6, z0: -16, z1: -4, ceiling: 3.2, tone: 'warm', floor: 'concrete' },
	{ id: 'command', name: 'Command', x0: -6, x1: 6, z0: -16, z1: -4, ceiling: 3.6, tone: 'cool', floor: 'panel' },
	{ id: 'science', name: 'Science lab', x0: 6, x1: 18, z0: -16, z1: -4, ceiling: 3.4, tone: 'green', floor: 'panel' },
	{ id: 'lounge', name: 'Lounge and galley', x0: -18, x1: -6, z0: -4, z1: 10, ceiling: 3.2, tone: 'warm', floor: 'concrete' },
	{ id: 'bay', name: 'Bay gallery', x0: -6, x1: 6, z0: -4, z1: 10, ceiling: 6, tone: 'amber', floor: 'plate' },
	{ id: 'workshop', name: 'Workshop', x0: 6, x1: 18, z0: -4, z1: 10, ceiling: 4, tone: 'amber', floor: 'plate' },
];
/** The open gantry between the bay gallery and the lift platform. */
export const GANTRY: Rect = { x0: -6, x1: 6, z0: 10, z1: 20 };
export const roomById = (id: RoomId) => ROOMS.find((r) => r.id === id)!;
export const DOORS: Door[] = [
	{ id: 'quarters-lounge', x: -12, z: -4, along: 'x', width: 2.4, rooms: ['quarters', 'lounge'] },
	{ id: 'command-bay', x: 0, z: -4, along: 'x', width: 2.4, rooms: ['command', 'bay'] },
	{ id: 'science-workshop', x: 12, z: -4, along: 'x', width: 2.4, rooms: ['science', 'workshop'] },
	{ id: 'quarters-command', x: -6, z: -10, along: 'z', width: 2.4, rooms: ['quarters', 'command'] },
	{ id: 'command-science', x: 6, z: -10, along: 'z', width: 2.4, rooms: ['command', 'science'] },
	{ id: 'lounge-bay', x: -6, z: 3, along: 'z', width: 2.4, rooms: ['lounge', 'bay'] },
	{ id: 'bay-workshop', x: 6, z: 3, along: 'z', width: 2.4, rooms: ['bay', 'workshop'] },
	{ id: 'bay-gantry', x: 0, z: 10, along: 'x', width: 6, rooms: ['bay', 'gantry'] },
];
const S = (id: string, room: RoomId, label: string, opens: Screen['opens'], x: number, z: number, nx: number, nz: number, w = 2.2, h = 1.3, y = 1.7): Screen => ({ id, room, label, opens, x, z, nx, nz, w, h, y });
export const SCREENS: Screen[] = [
	S('fleet', 'bay', 'Fleet board', 'Fleet', -4.6, 9.8, 0, -1), S('console', 'bay', 'Launch console', 'launch', 0, 6.4, 0, -1, 1.4, 0.8, 1.05),
	S('jobs', 'command', 'Mission wall', 'Jobs', -3.6, -15.8, 0, 1), S('worlds', 'command', 'Star map', 'Worlds', 0, -15.8, 0, 1), S('market', 'command', 'Market', 'Market', 3.6, -15.8, 0, 1),
	S('codex', 'science', 'Codex wall', 'Codex', 17.8, -12.5, -1, 0), S('science', 'science', 'Research bench', 'Science', 14.5, -15.8, 0, 1),
	S('crew', 'quarters', 'Crew roster', 'Crew', -17.8, -10, 1, 0), S('people', 'quarters', 'Contacts', 'People', -17.8, -7, 1, 0),
	S('loadout', 'workshop', 'Loadout bench', 'HUD', 17.8, 6, -1, 0), S('status', 'workshop', 'Ship status', 'Status', 17.8, 1.5, -1, 0),
	S('career', 'lounge', 'Career TV', 'Career', -8.1, 9.8, 0, -1, 2.2, 1.3, 1.7),
];
const P = (id: string, room: RoomId, kind: PropKind, x: number, z: number, w: number, d: number, h: number, solid = true): Prop => ({ id, room, kind, x, z, w, d, h, solid });
export const PROPS: Prop[] = [
	P('bed', 'quarters', 'bed', -16.5, -14.6, 2.0, 2.2, 0.6), P('night', 'quarters', 'nightstand', -14.9, -15.3, 0.5, 0.5, 0.55), P('wardrobe', 'quarters', 'wardrobe', -8.0, -15.35, 1.8, 0.6, 2.1),
	P('dresser', 'quarters', 'dresser', -12.5, -15.45, 1.2, 0.5, 0.9), P('plant-q', 'quarters', 'plant', -7.0, -5.0, 0.5, 0.5, 1.2), P('rug-q', 'quarters', 'rug', -12, -10, 3, 2, 0.02, false),
	P('counter', 'lounge', 'counter', -17.4, 2, 0.8, 4, 0.95), P('fridge', 'lounge', 'fridge', -17.4, 5.2, 0.8, 0.8, 1.9), P('sofa', 'lounge', 'sofa', -11, 9.2, 2.2, 0.9, 0.85),
	P('coffee', 'lounge', 'coffeetable', -11, 7.4, 1.2, 0.6, 0.4), P('dining', 'lounge', 'table', -9.5, 0.5, 1.4, 0.9, 0.75), P('plant-l', 'lounge', 'plant', -6.7, 9.2, 0.5, 0.5, 1.2),
	P('holo', 'command', 'holotable', 0, -10, 2.4, 1.2, 0.95), P('chair-a', 'command', 'chair', -1.2, -8.3, 0.6, 0.6, 0.9), P('chair-b', 'command', 'chair', 1.2, -8.3, 0.6, 0.6, 0.9),
	P('microscope', 'science', 'microscope', 10, -15.2, 2.0, 0.8, 1.1), P('globe', 'science', 'globe', 12, -9.5, 0.8, 0.8, 1.4), P('cabinet', 'science', 'cabinet', 17.5, -8.2, 0.6, 1.8, 1.9),
	P('bench', 'workshop', 'workbench', 12, 9.4, 2.4, 0.8, 0.95), P('engine', 'workshop', 'engine', 12, 4.5, 1.6, 1.6, 1.3), P('shelves', 'workshop', 'shelves', 6.5, 8.2, 0.5, 2.4, 2.0),
	P('crate-a', 'bay', 'crate', -4.6, -1.5, 1.2, 1.2, 1.2), P('crate-b', 'bay', 'crate', 4.6, -1.5, 1.2, 1.2, 1.2), P('locker', 'bay', 'locker', 5.6, -3.45, 0.4, 0.4, 1.8),
	P('console-body', 'bay', 'console', 0, 7.0, 1.6, 0.8, 1.05),
];

// ---- walls ------------------------------------------------------------------------------------------------------------------------
export interface Wall extends Rect { id: string }
/** Wall slabs: each wall line split around its door gaps. Rooms share wall lines, so the list has no duplicates. */
export function walls(): Wall[] {
	const out: Wall[] = []; const t = WALL_T / 2;
	const cut = (id: string, a0: number, a1: number, gaps: [number, number][], mk: (s: number, e: number) => Rect) => {
		let at = a0; for (const [g0, g1] of [...gaps].sort((p, q) => p[0] - q[0])) { if (g0 > at + 1e-6) out.push({ id, ...mk(at, g0) }); at = g1; } if (a1 > at + 1e-6) out.push({ id, ...mk(at, a1) });
	};
	const gapsFor = (along: 'x' | 'z', line: number) => DOORS.filter((d) => d.along === along && (along === 'x' ? d.z === line : d.x === line)).map((d): [number, number] => { const c = along === 'x' ? d.x : d.z; return [c - d.width / 2, c + d.width / 2]; });
	const H = (z: number, x0: number, x1: number, id: string) => cut(id, x0, x1, gapsFor('x', z), (s, e) => ({ x0: s, x1: e, z0: z - t, z1: z + t }));
	const V = (x: number, z0: number, z1: number, id: string) => cut(id, z0, z1, gapsFor('z', x), (s, e) => ({ x0: x - t, x1: x + t, z0: s, z1: e }));
	H(-16, -18, 18, 'north'); H(10, -18, 18, 'south'); V(-18, -16, 10, 'west'); V(18, -16, 10, 'east'); H(-4, -18, 18, 'mid');
	V(-6, -16, 10, 'w-inner'); V(6, -16, 10, 'e-inner');
	out.push({ id: 'rail-w', x0: -6 - 0.04, x1: -6 + 0.04, z0: 10, z1: 20 }, { id: 'rail-e', x0: 6 - 0.04, x1: 6 + 0.04, z0: 10, z1: 20 });
	return out;
}
export const WALLS = walls();
export const solids = (): Rect[] => [...WALLS, ...PROPS.filter((p) => p.solid).map(propRect)];
export const propRect = (p: Prop): Rect => ({ x0: p.x - p.w / 2, x1: p.x + p.w / 2, z0: p.z - p.d / 2, z1: p.z + p.d / 2 });
export const overlaps = (a: Rect, b: Rect, pad = 0) => a.x0 < b.x1 + pad && a.x1 > b.x0 - pad && a.z0 < b.z1 + pad && a.z1 > b.z0 - pad;
/** The strip that must stay clear on both sides of a door so it can slide and people can walk through. */
export function doorClear(d: Door): Rect { const hw = d.width / 2 + 0.5, hd = 1.4; return d.along === 'x' ? { x0: d.x - hw, x1: d.x + hw, z0: d.z - hd, z1: d.z + hd } : { x0: d.x - hd, x1: d.x + hd, z0: d.z - hw, z1: d.z + hw }; }

// ---- walking ----------------------------------------------------------------------------------------------------------------------
const circleHitsRect = (x: number, z: number, r: number, b: Rect) => { const cx = Math.max(b.x0, Math.min(x, b.x1)), cz = Math.max(b.z0, Math.min(z, b.z1)); return (x - cx) ** 2 + (z - cz) ** 2 < r * r - 1e-9; };
/** True if a disc of radius r at (x,z) is inside the base bounds and touches no wall or solid prop. */
export function walkable(x: number, z: number, r = PLAYER_R, list: Rect[] = SOLID): boolean {
	if (x - r < BOUNDS.x0 || x + r > BOUNDS.x1 || z - r < BOUNDS.z0 || z + r > BOUNDS.z1) return false;
	// outside the rooms and the gantry there is rock
	const inside = ROOMS.some((q) => x >= q.x0 - 1e-6 && x <= q.x1 + 1e-6 && z >= q.z0 - 1e-6 && z <= q.z1 + 1e-6) || (x >= GANTRY.x0 && x <= GANTRY.x1 && z >= GANTRY.z0 && z <= GANTRY.z1);
	if (!inside) return false;
	for (const b of list) if (circleHitsRect(x, z, r, b)) return false; return true;
}
export const SOLID: Rect[] = solids();
/** Move (x,z) by (dx,dz), sliding along walls and props (axes resolved separately) and never ending inside one. */
export function moveWithCollision(x: number, z: number, dx: number, dz: number, r = PLAYER_R): [number, number] {
	let nx = x, nz = z; const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.1)), sx = dx / steps, sz = dz / steps;
	for (let i = 0; i < steps; i++) { if (walkable(nx + sx, nz, r)) nx += sx; if (walkable(nx, nz + sz, r)) nz += sz; }
	return [nx, nz];
}
export const SPAWN = { x: 0, z: 14, facing: Math.PI } as const; // on the gantry, facing north into the bay gallery
/** Which screen (if any) the player at (x,z) facing `yaw` can use: close, roughly in front and on the screen's visible side. */
export function screenAt(x: number, z: number, yaw: number, reach = 1.9): Screen | null {
	const fx = Math.sin(yaw), fz = -Math.cos(yaw); let best: Screen | null = null, bd = 1e9;
	for (const s of SCREENS) { const vx = s.x - x, vz = s.z - z, d = Math.hypot(vx, vz); if (d > reach || d < 1e-6) continue; if ((vx * fx + vz * fz) / d < 0.35) continue; if (vx * s.nx + vz * s.nz > 0) continue; if (d < bd) { bd = d; best = s; } }
	return best;
}
export const standSpot = (s: Screen) => ({ x: s.x + s.nx * 1.1, z: s.z + s.nz * 1.1 });
/** The room containing (x,z), or 'gantry', or null. */
export function roomAt(x: number, z: number): RoomId | 'gantry' | null { const q = ROOMS.find((r) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1); if (q) return q.id; return x >= GANTRY.x0 && x <= GANTRY.x1 && z >= GANTRY.z0 && z <= GANTRY.z1 ? 'gantry' : null; }
/** Breadth-first reachability on a 0.25 m grid from the spawn; used by tests (and to place NPC routines). */
export function reachable(from = SPAWN, step = 0.25, r = PLAYER_R): Set<string> {
	const key = (i: number, j: number) => `${i},${j}`, seen = new Set<string>(), q: [number, number][] = [[Math.round(from.x / step), Math.round(from.z / step)]];
	while (q.length) { const [i, j] = q.pop()!; const k = key(i, j); if (seen.has(k)) continue; if (!walkable(i * step, j * step, r)) continue; seen.add(k); q.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]); }
	return seen;
}
