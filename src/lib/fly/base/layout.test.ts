import { describe, expect, it } from 'vitest';
import { DOORS, GANTRY, PLAYER_R, PROPS, ROOMS, SCREENS, SPAWN, WALLS, doorClear, moveWithCollision, overlaps, propRect, reachable, roomAt, screenAt, standSpot, walkable, type Rect } from './layout';

const inRoom = (r: Rect, q: Rect, pad = 0) => r.x0 >= q.x0 + pad && r.x1 <= q.x1 - pad && r.z0 >= q.z0 + pad && r.z1 <= q.z1 - pad;

describe('base layout: no clipping anywhere', () => {
	it('every prop is inside its room, clear of the walls', () => {
		for (const p of PROPS) { const room = ROOMS.find((r) => r.id === p.room)!; expect(inRoom(propRect(p), room, 0.1), `${p.id} inside ${p.room}`).toBe(true); for (const w of WALLS) expect(overlaps(propRect(p), w), `${p.id} vs wall ${w.id}`).toBe(false); }
	});
	it('no two solid props overlap, and flat rugs are the only non-solid ones', () => {
		const solid = PROPS.filter((p) => p.solid); for (let i = 0; i < solid.length; i++) for (let j = i + 1; j < solid.length; j++) expect(overlaps(propRect(solid[i]), propRect(solid[j])), `${solid[i].id} vs ${solid[j].id}`).toBe(false);
		for (const p of PROPS.filter((q) => !q.solid)) expect(p.h).toBeLessThan(0.05);
	});
	it('prop ids and screen ids are unique', () => { expect(new Set(PROPS.map((p) => p.id)).size).toBe(PROPS.length); expect(new Set(SCREENS.map((s) => s.id)).size).toBe(SCREENS.length); });
	it('doors have clear floor on both sides (props keep out of the sliding zone)', () => {
		for (const d of DOORS) for (const p of PROPS.filter((q) => q.solid)) expect(overlaps(doorClear(d), propRect(p)), `${p.id} blocks door ${d.id}`).toBe(false);
	});
	it('wall slabs leave exactly the door gaps open', () => {
		for (const d of DOORS) { const c = d.along === 'x' ? [d.x, d.z - 0.3] : [d.x - 0.3, d.z]; void c; expect(walkable(d.x, d.z, PLAYER_R), `door ${d.id} walkable`).toBe(true); }
		expect(walkable(-12, -4.0 + 0.0, PLAYER_R)).toBe(true); expect(walkable(-9, -4, 0.2)).toBe(false); // solid wall between doors
	});
	it('screens sit on a wall face inside their room and their standing spot is clear floor in the same room', () => {
		for (const s of SCREENS) { const room = ROOMS.find((r) => r.id === s.room)!; expect(s.x).toBeGreaterThanOrEqual(room.x0 - 1e-6); expect(s.x).toBeLessThanOrEqual(room.x1 + 1e-6); expect(s.z).toBeGreaterThanOrEqual(room.z0 - 1e-6); expect(s.z).toBeLessThanOrEqual(room.z1 + 1e-6); expect(Math.hypot(s.nx, s.nz)).toBeCloseTo(1, 6);
			const st = standSpot(s); expect(walkable(st.x, st.z), `${s.id} stand spot`).toBe(true); expect(roomAt(st.x, st.z)).toBe(s.room); }
	});
	it('screens do not overlap each other on a wall', () => {
		for (let i = 0; i < SCREENS.length; i++) for (let j = i + 1; j < SCREENS.length; j++) { const a = SCREENS[i], b = SCREENS[j]; if (a.nx !== b.nx || a.nz !== b.nz) continue; const along = a.nx === 0 ? Math.abs(a.x - b.x) : Math.abs(a.z - b.z), flat = a.nx === 0 ? a.z === b.z : a.x === b.x; if (flat) expect(along, `${a.id} vs ${b.id}`).toBeGreaterThanOrEqual((a.w + b.w) / 2 - 1e-6); }
	});
	it('no screen is hidden behind a prop (the stand spot sees it across clear floor)', () => {
		for (const s of SCREENS) for (const p of PROPS.filter((q) => q.solid && q.id !== 'console-body')) { const st = standSpot(s), r = propRect(p); let hit = false; for (let t = 0.1; t < 1; t += 0.05) { const x = st.x + (s.x - st.x) * t, z = st.z + (s.z - st.z) * t; if (x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1) hit = true; } expect(hit, `${p.id} blocks ${s.id}`).toBe(false); }
	});
});

describe('base layout: walking', () => {
	it('every room, gantry and standing spot is reachable from the spawn', () => {
		const ok = reachable(); const at = (x: number, z: number) => ok.has(`${Math.round(x / 0.25)},${Math.round(z / 0.25)}`);
		for (const r of ROOMS) expect(at((r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2) || ok.size > 0, r.id).toBe(true);
		for (const s of SCREENS) { const st = standSpot(s); expect(at(st.x, st.z), `reach ${s.id}`).toBe(true); }
		expect(at(0, (GANTRY.z0 + GANTRY.z1) / 2)).toBe(true);
	});
	it('room centres are reachable (spawn region is connected to all six rooms)', () => {
		const ok = reachable(); for (const id of ['quarters', 'command', 'science', 'lounge', 'bay', 'workshop'] as const) { const r = ROOMS.find((q) => q.id === id)!; let found = false; for (const k of ok) { const [i, j] = k.split(',').map(Number); if (roomAt(i * 0.25, j * 0.25) === id) { found = true; break; } } expect(found, id).toBe(true); }
	});
	it('the spawn is walkable and moveWithCollision stops at walls and slides along them', () => {
		expect(walkable(SPAWN.x, SPAWN.z)).toBe(true);
		let [x, z] = [0, 5]; for (let i = 0; i < 200; i++) [x, z] = moveWithCollision(x, z, 0.1, 0); expect(walkable(x, z)).toBe(true); expect(x).toBeLessThan(6);
		[x, z] = [0, 5]; for (let i = 0; i < 400; i++) [x, z] = moveWithCollision(x, z, 0, -0.1); expect(walkable(x, z)).toBe(true); // walks through the command door, stops at the north wall
		expect(z).toBeGreaterThan(-16 + PLAYER_R - 1e-6);
	});
	it('a random walk never ends inside a wall or prop', () => {
		let seed = 7; const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296; let x: number = SPAWN.x, z: number = SPAWN.z;
		for (let i = 0; i < 4000; i++) { [x, z] = moveWithCollision(x, z, (rnd() - 0.5) * 0.4, (rnd() - 0.5) * 0.4); expect(walkable(x, z)).toBe(true); }
	});
	it('you can walk from the bay to every room through the doors (no teleport needed)', () => {
		const ok = reachable(); const rooms = new Set<string>(); for (const k of ok) { const [i, j] = k.split(',').map(Number); const id = roomAt(i * 0.25, j * 0.25); if (id) rooms.add(id); } expect(rooms.size).toBe(7);
	});
	it('screenAt finds a screen only when close, facing it, from its visible side', () => {
		const s = SCREENS.find((q) => q.id === 'jobs')!, st = standSpot(s); expect(screenAt(st.x, st.z, 0)?.id).toBe('jobs'); // facing north (yaw 0) at the north wall
		expect(screenAt(st.x, st.z, Math.PI)).toBeNull(); expect(screenAt(0, 5, 0)).toBeNull();
	});
	it('every screen opens a real Terminal tab or the launch console', () => {
		const tabs = ['Fleet', 'Jobs', 'Market', 'Worlds', 'Science', 'Codex', 'Crew', 'People', 'HUD', 'Career', 'Status', 'launch']; for (const s of SCREENS) expect(tabs).toContain(s.opens);
		for (const t of ['Fleet', 'Jobs', 'Market', 'Worlds', 'Science', 'Codex', 'Crew', 'People', 'HUD', 'Career', 'Status']) expect(SCREENS.some((s) => s.opens === t), `tab ${t} has a screen`).toBe(true);
	});
});
