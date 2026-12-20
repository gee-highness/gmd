// The cabin behind the seat: somewhere to stand up and walk while the ship flies on. Built in the ship's own axes
// (nose +Z, up +Y), measured from the pilot's eye. Every ship gets its own room: the size sets the dimensions and the
// career and role pick what is in it (bunks, crates, lab benches, sick bay, passenger rows, weapon racks, tool bays).
import type * as T from 'three';
import type { RosterShip } from '../ships/roster';

export interface CabinSpec { half: number; front: number; back: number; floor: number; ceil: number; eye: number; /** the aft part (z below this) is narrowed by the furniture */ narrowZ: number; narrowBy: number; kit: CabinKit }
export type CabinKit = 'courier' | 'fighter' | 'freight' | 'passenger' | 'science' | 'medical' | 'industrial' | 'military' | 'crawl';

/** The default room (a small courier's), kept as the fallback and for tests. */
export const CABIN: CabinSpec = { half: 1.3, front: -0.55, back: -4.6, floor: -1.55, ceil: 0.85, eye: 0.05, narrowZ: -2.4, narrowBy: 0.55, kit: 'courier' };
export interface CabinPos { x: number; z: number }
export const CABIN_START: CabinPos = { x: 0, z: -1.2 };

/** What kind of room a ship has: from its role, career, crew and what it carries. */
export function cabinKitFor(s?: RosterShip): CabinKit {
	if (!s) return 'courier';
	if (s.size === 0) return 'crawl';
	const r = s.role.toLowerCase();
	if (/medical/.test(r)) return 'medical';
	if (/science|pathfinder|expedition|reporting|data/.test(r) || (s.slots.scanner ?? 0) >= 3) return 'science';
	if (/passenger|touring/.test(r)) return 'passenger';
	if (s.career === 'industrial' || /repair|refuel|salvage|mining/.test(r)) return 'industrial';
	if (/freight|hauler|agri/.test(r) || s.cargoT >= 20) return 'freight';
	if (s.career === 'military') return /fighter|snub/.test(r) ? 'fighter' : 'military';
	return 'courier';
}

/** The room's size and shape: the ship's size class sets it, the kit trims it. */
export function cabinSpecFor(s?: RosterShip): CabinSpec {
	if (!s) return CABIN;
	const kit = cabinKitFor(s), size = s.size;
	const len = [1.6, 4.0, 6.5, 10.5, 18][size] * (kit === 'fighter' ? 0.7 : kit === 'freight' ? 1.15 : 1);
	const half = [0.6, 1.2, 1.7, 2.4, 3.4][size] * (kit === 'fighter' ? 0.85 : 1);
	const ceil = [0.2, 0.8, 1.05, 1.5, 2.4][size], floor = ceil - [1.35, 2.4, 2.6, 3.0, 3.8][size];
	const front = -0.55;
	return { half, front, back: front - len, floor, ceil, eye: 0.05, narrowZ: kit === 'crawl' ? -99 : front - 1.7, narrowBy: kit === 'crawl' || kit === 'fighter' ? 0.3 : kit === 'freight' ? 0.9 * Math.min(1, half / 1.7) : Math.min(0.55 + size * 0.15, half * 0.45), kit };
}

/** One step on foot: `forward` and `side` are -1..1, `yaw` 0 looks at the nose and grows turning left. Walls stop you. */
export function cabinStep(p: CabinPos, yaw: number, forward: number, side: number, dt: number, spec: CabinSpec = CABIN): CabinPos {
	const n = Math.hypot(forward, side) || 1, v = 1.5 * Math.min(1, Math.hypot(forward, side)) * dt, f = (forward / n) * v, s = (side / n) * v, m = 0.3;
	const x = p.x + Math.sin(yaw) * f - Math.cos(yaw) * s, z = p.z + Math.cos(yaw) * f + Math.sin(yaw) * s;
	// the bunks, crates and lockers take the sides of the after part
	const half = z < spec.narrowZ ? spec.half - spec.narrowBy : spec.half;
	return { x: Math.max(-half + m, Math.min(half - m, x)), z: Math.max(spec.back + m, Math.min(spec.front - 0.1, z)) };
}

/** The walkable room wears the ship's own paint: hull colour on the walls, accent on the trim and seats. */
export function buildCabin(THREE: typeof T, paint?: { hull: number; accent: number }, ship?: RosterShip): T.Group {
	const spec = cabinSpecFor(ship), kit = spec.kit;
	const root = new THREE.Group(); root.name = 'cabin';
	const mat = (color: number, glow = 0.2) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: glow, roughness: 0.75, metalness: 0.25 });
	const dim = (c: number, k: number) => (Math.floor(((c >> 16) & 255) * k) << 16) | (Math.floor(((c >> 8) & 255) * k) << 8) | Math.floor((c & 255) * k);
	const wall = mat(paint ? dim(paint.hull, 0.55) : 0x39434f), floorM = mat(paint ? dim(paint.hull, 0.22) : 0x222a33), trim = mat(paint ? paint.accent : 0x66788a, 0.35), soft = mat(paint ? dim(paint.accent, 0.5) : 0x3d5a6e), dark = mat(0x151b22);
	const crate = mat(0x6b5a3a, 0.08), white = mat(0xd8e2ea, 0.3), warn = mat(0xd9a21b, 0.35), screen = new THREE.MeshBasicMaterial({ color: 0x4fd0ff, toneMapped: false });
	const lamp = new THREE.MeshBasicMaterial({ color: 0xcfeeff, toneMapped: false }), glass = new THREE.MeshBasicMaterial({ color: 0x9fd4ff, transparent: true, opacity: 0.06, depthWrite: false, side: THREE.DoubleSide });
	const box = (sx: number, sy: number, sz: number, x: number, y: number, z: number, m: T.Material) => { const o = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m); o.position.set(x, y, z); root.add(o); return o; };
	const { half, front, back, floor: f, ceil } = spec, len = front - back, mid = (front + back) / 2, h = ceil - f, deep = Math.max(1, Math.round(len / 1.4));
	box(half * 2, 0.08, len, 0, f - 0.04, mid, floorM); box(half * 2, 0.08, len, 0, ceil + 0.04, mid, wall);
	const lowH = Math.min(0.95, h * 0.4), winH = Math.min(0.8, h * 0.32); // low wall, window strip, high wall
	for (const s of [-1, 1]) {
		box(0.08, lowH, len, s * half, f + lowH / 2, mid, wall);
		const upper = h - lowH - winH; if (upper > 0.05) box(0.08, upper, len, s * half, ceil - upper / 2, mid, wall);
		for (let i = 0; i <= deep; i++) box(0.12, winH, 0.14, s * half, f + lowH + winH / 2, front - (len * i) / deep, trim);
		const pane = new THREE.Mesh(new THREE.PlaneGeometry(len, winH), glass); pane.rotation.y = Math.PI / 2; pane.position.set(s * half, f + lowH + winH / 2, mid); root.add(pane);
		box(0.03, 0.02, len * 0.9, s * (half - 0.06), ceil - 0.03, mid, lamp);
	}
	/* forward: your seat, the console and the windscreen */
	box(0.55, 0.75, 0.12, 0, f + 1.0 * Math.min(1, h / 2.4), -0.3, soft); box(0.55, 0.12, 0.5, 0, f + 0.6 * Math.min(1, h / 2.4), -0.02, soft); box(0.16, 0.55, 0.16, 0, f + 0.28, -0.1, trim);
	box(half * 2, Math.min(0.95, h * 0.4), 0.3, 0, f + Math.min(0.95, h * 0.4) / 2, 0.85, dark); box(half * 1.5, 0.02, 0.02, 0, f + Math.min(0.96, h * 0.4), 0.7, lamp);
	for (const x of [-half, -half / 3, half / 3, half]) box(0.07, h - 0.95 > 0.1 ? h - 0.95 : 0.1, 0.07, x, f + 0.95 + (Math.max(0.1, h - 0.95)) / 2, 0.9, trim);
	for (const s of [-1, 1]) box(0.08, h, 1.55, s * half, f + h / 2, 0.22, wall);
	box(half * 2, 0.08, 1.55, 0, f - 0.04, 0.22, floorM); box(half * 2, 0.08, 1.55, 0, ceil + 0.04, 0.22, wall);
	box(half * 2, h, 0.08, 0, f + h / 2, back, wall);
	box(0.9, Math.min(1.9, h - 0.2), 0.04, 0, f + Math.min(1.9, h - 0.2) / 2, back + 0.06, dark); box(0.04, Math.min(1.9, h - 0.2), 0.02, 0, f + Math.min(1.9, h - 0.2) / 2, back + 0.09, lamp);
	for (let z = front - 0.6; z > back; z -= 1.1) box(half * 2 - 0.1, 0.004, 0.03, 0, f + 0.004, z, trim);

	/* furnishing: what the room is for. Items sit in the narrowed part, aft of narrowZ, with an aisle down the middle. */
	const z0 = spec.narrowZ, aft = back + 0.35, side = half - spec.narrowBy / 2 - 0.02, depth = z0 - aft; // a run of floor to fill
	const bunk = (s: number, z: number, level = 0) => { const y = f + 0.4 + level * 0.8; box(spec.narrowBy - 0.05, 0.12, 1.9, s * side, y, z, trim); box(spec.narrowBy - 0.1, 0.1, 1.8, s * side, y + 0.11, z, soft); box(spec.narrowBy - 0.15, 0.1, 0.4, s * side, y + 0.21, z - 0.7, trim); };
	const locker = (s: number, z: number) => { box(spec.narrowBy - 0.05, Math.min(1.5, h - 0.4), 0.45, s * side, f + Math.min(1.5, h - 0.4) / 2, z, trim); box(0.02, 0.12, 0.04, s * (side - spec.narrowBy / 2 + 0.03), f + 0.9, z + 0.12, lamp); };
	const run = (n: number, step: number, fn: (z: number) => void) => { for (let i = 0; i < n; i++) { const z = z0 - 0.4 - i * step; if (z > aft) fn(z); } };
	if (kit === 'crawl') { box(0.4, 0.15, 0.6, 0, f + 0.1, mid, soft); }
	else if (kit === 'fighter') { run(2, 0.55, (z) => locker(-1, z)); box(spec.narrowBy - 0.05, 0.12, 1.0, side, f + 0.4, aft + 0.6, soft); }
	else if (kit === 'courier') { bunk(1, -3.45); run(4, 0.48, (z) => locker(-1, z)); }
	else if (kit === 'freight') {
		const cols = Math.max(1, Math.floor(spec.narrowBy / 0.7)), tall = Math.min(h - 0.3, 0.7 + Math.min(2, len / 8));
		run(Math.floor(depth / 0.95), 0.95, (z) => { for (const s of [-1, 1]) for (let c = 0; c < cols; c++) { const sh = 0.6 + ((Math.abs(Math.round(z * 10)) + c * 3 + (s > 0 ? 1 : 0)) % 3) * 0.3; box(0.7, Math.min(sh, tall), 0.85, s * (half - 0.4 - c * 0.72), f + Math.min(sh, tall) / 2, z, (Math.round(z * 4) + c) % 4 === 0 ? warn : crate); } });
		box(0.6, 0.9, 0.5, 0, f + 0.45, back + 0.7, dark); box(0.4, 0.3, 0.02, 0, f + 0.75, back + 0.96, screen); // the cargo clerk's desk
	} else if (kit === 'passenger') {
		const rows = Math.max(1, Math.floor((len - 2) / 0.9));
		for (let i = 0; i < rows; i++) { const z = z0 - 0.2 - i * 0.9; if (z < aft) break; for (const s of [-1, 1]) for (const dx of [0.35, 0.95]) { const x = s * (dx + 0.15); if (Math.abs(x) < half - 0.1) { box(0.5, 0.1, 0.5, x, f + 0.45, z, soft); box(0.5, 0.65, 0.1, x, f + 0.8, z + 0.28, soft); } } }
		box(half * 1.2, 0.95, 0.4, 0, f + 0.475, back + 0.5, trim); box(0.4, 0.04, 0.02, 0, f + 0.99, back + 0.3, lamp); // galley counter
	} else if (kit === 'science') {
		run(Math.floor(depth / 1.1), 1.1, (z) => { for (const s of [-1, 1]) { box(spec.narrowBy - 0.05, 0.9, 0.9, s * side, f + 0.45, z, white); box(spec.narrowBy - 0.15, 0.5, 0.04, s * (side - 0.02), f + 1.3, z, dark); box(spec.narrowBy - 0.25, 0.38, 0.02, s * (side - 0.02), f + 1.3, z + (s > 0 ? 0.03 : -0.03), screen); } });
		box(0.7, 0.9, 0.7, 0, f + 0.45, back + 0.9, white); box(0.3, 0.3, 0.3, 0, f + 1.05, back + 0.9, dark); // the sample table
	} else if (kit === 'medical') {
		const beds = Math.max(2, Math.min(4, Math.floor(depth / 1.1))); run(beds, 1.2, (z) => { box(spec.narrowBy - 0.05, 0.1, 1.9, side, f + 0.45, z, white); box(spec.narrowBy - 0.1, 0.14, 1.8, side, f + 0.56, z, soft); box(0.04, 1.0, 0.04, side - 0.2, f + 1.0, z - 0.8, trim); box(0.18, 0.28, 0.06, side - 0.2, f + 1.45, z - 0.8, screen); });
		for (let i = 0; i < 3; i++) box(spec.narrowBy - 0.05, Math.min(1.5, h - 0.4), 0.55, -side, f + Math.min(1.5, h - 0.4) / 2, z0 - 0.5 - i * 0.6, white);
		for (let i = 0; i < 3; i++) box(0.03, 0.12, 0.2, -side + spec.narrowBy / 2 - 0.04, f + 1.0, z0 - 0.5 - i * 0.6, new THREE.MeshBasicMaterial({ color: 0xff4444, toneMapped: false }));
	} else if (kit === 'industrial') {
		run(Math.floor(depth / 1.0), 1.0, (z) => { box(spec.narrowBy - 0.05, 0.9, 0.8, side, f + 0.45, z, warn); box(spec.narrowBy - 0.15, 0.06, 0.7, side, f + 0.93, z, dark); });
		run(Math.floor(depth / 0.55), 0.55, (z) => locker(-1, z));
		for (let i = 0; i < 4; i++) box(0.06, 0.06, 0.7, 0, f + 1.0 + (i % 2) * 0.12, back + 0.5 + i * 0.1, trim); // a tool rail across the stern
	} else if (kit === 'military') {
		run(Math.floor(depth / 0.5), 0.5, (z) => locker(1, z));
		run(Math.floor(depth / 1.3), 1.3, (z) => { bunk(-1, z, 0); bunk(-1, z, 1); });
		box(half * 1.3, 0.9, 0.5, 0, f + 0.45, back + 0.55, dark); box(half * 1.0, 0.1, 0.02, 0, f + 0.99, back + 0.32, warn); // the armoury cage
	}
	return root;
}
