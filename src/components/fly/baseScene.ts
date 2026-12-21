// src/components/fly/baseScene.ts
// Builds the Vault base (docs/fly/23) from base/layout.ts: six rooms with PBR walls and floors, sliding doors, props, glowing
// screens, warm room lights, and the lift shaft beyond the gantry (the real elevator at its lowest point, with the player's ship).
import type * as T from 'three';
import { pbrMaterial, scaleUV, type SurfaceKind } from '@/lib/fly/gfx/pbr';
import { PALETTE } from '@/lib/fly/ui/style';
import { DOORS, GANTRY, PROPS, ROOMS, SCREENS, WALLS, WALL_T, roomAt, type Door, type Prop, type Screen } from '@/lib/fly/base/layout';
import { buildElevator, FLOOR_Y, LIFT_SCALE, SHAFT } from './elevator';
import { buildHallShell, type HallShell } from './hallShell';
import { loadShipModel } from '@/lib/fly/ship/models';
import type { ShipModel } from '@/lib/fly/ship/models';
import type { Elevator } from './elevator';
import { rosterById } from '@/lib/fly/ships/roster';
import { robotAt, robotCount, walkerAt } from '@/lib/fly/base/life';
import { createCharacter } from '@/lib/fly/npc/character';
import { npcLook } from '@/lib/fly/npc/look';
import { loadGame } from '@/lib/fly/game/store';

type Three = typeof T;
export interface BaseFrame { t: number; x: number; z: number; /** base-side bay doors 0..1 from the landing sequence (1 once you are home) */ bay: number; near: string | null }
export interface BaseScene { root: T.Group; ship: ShipModel; elevator: Elevator; /** the great hall's walls and roof (docs/fly/36) */ hall: HallShell; update(f: BaseFrame): void; dispose(): void }
export interface BaseOptions { /** where on the lift platform the ship is parked, which way it faces and how long it is */ shipZ?: number; shipYaw?: number; shipLength?: number }
const LEN = [10, 22, 40, 80, 160] as const;
const hexN = (s: string) => parseInt(s.slice(1), 16);

/** Canvas texture for a wall screen: Emberglass hologram with the title, what it opens and a few live-looking bars. */
function screenTexture(THREE: Three, s: Screen): T.CanvasTexture {
	const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * (s.h / s.w)); const g = c.getContext('2d')!;
	const grd = g.createLinearGradient(0, 0, 0, c.height); grd.addColorStop(0, '#1d1840'); grd.addColorStop(1, '#0f0c26'); g.fillStyle = grd; g.fillRect(0, 0, c.width, c.height);
	g.strokeStyle = PALETTE.ember; g.lineWidth = 6; g.strokeRect(6, 6, c.width - 12, c.height - 12); g.strokeStyle = 'rgba(255,180,84,0.18)'; g.lineWidth = 1; for (let y = 24; y < c.height; y += 8) { g.beginPath(); g.moveTo(10, y); g.lineTo(c.width - 10, y); g.stroke(); }
	g.fillStyle = PALETTE.gold; g.font = `700 ${Math.round(c.height * 0.2)}px system-ui, sans-serif`; g.textBaseline = 'top'; g.fillText(s.label, 24, 22);
	g.fillStyle = PALETTE.aurora; g.font = `600 ${Math.round(c.height * 0.1)}px system-ui, sans-serif`; g.fillText(s.opens === 'launch' ? 'LAUNCH SEQUENCE' : `OPEN ${String(s.opens).toUpperCase()}`, 24, c.height * 0.36);
	for (let i = 0; i < 5; i++) { const w = 80 + ((i * 97 + s.label.length * 31) % 300), y = c.height * 0.54 + i * c.height * 0.085; g.fillStyle = 'rgba(94,230,200,0.35)'; g.fillRect(24, y, w, c.height * 0.045); g.fillStyle = PALETTE.ember; g.fillRect(24, y, Math.min(w, 24 + (i * 53) % 90), c.height * 0.045); }
	const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

export async function buildBase(THREE: Three, scene: T.Scene, shipId: string, opts: BaseOptions = {}): Promise<BaseScene> {
	const root = new THREE.Group(); root.position.y = FLOOR_Y; scene.add(root); const dispose: { dispose(): void }[] = [];
	const pb = (k: SurfaceKind, o: Parameters<typeof pbrMaterial>[2] = {}) => { const r = pbrMaterial(THREE, k, { size: 512, ...o }); dispose.push(r); return r.material; };
	const wallM = pb('plaster', { color: 0xf0e2cf }), panelM = pb('hullPanel', { tint: 0xc9d0dc }), plateM = pb('diamondPlate', { color: 0xaab2c0 }), dark = pb('darkMetal'), steel = pb('brushedSteel', { color: 0xc4ccd8 });
	const floorOf = { plate: plateM, concrete: pb('concrete', { color: 0xcdbfae }), panel: pb('hullPanel', { tint: 0x8d97a8 }) };
	const fabric = (c: number) => { const m = pb('concrete', { color: c }); m.roughness = 1; return m; };
	const wood = pb('concrete', { color: 0xa87a4f }), white = pb('hullPanel', { tint: 0xf1ece4 }), glowM = new THREE.MeshBasicMaterial({ color: hexN(PALETTE.ember), toneMapped: false }); dispose.push(glowM);
	const box = (w: number, h: number, d: number, m: T.Material, x: number, y: number, z: number, tile = 1.5) => { const g = scaleUV(new THREE.BoxGeometry(w, h, d), tile), mesh = new THREE.Mesh(g, m); mesh.position.set(x, y, z); mesh.castShadow = mesh.receiveShadow = true; root.add(mesh); dispose.push(g); return mesh; };
	const cyl = (r: number, h: number, m: T.Material, x: number, y: number, z: number) => { const g = new THREE.CylinderGeometry(r, r, h, 20), mesh = new THREE.Mesh(g, m); mesh.position.set(x, y, z); root.add(mesh); dispose.push(g); return mesh; };

	// floors and ceilings
	for (const r of ROOMS) { const w = r.x1 - r.x0, d = r.z1 - r.z0; box(w, 0.2, d, floorOf[r.floor], (r.x0 + r.x1) / 2, -0.1, (r.z0 + r.z1) / 2, 2.2); box(w, 0.2, d, pb('plaster', { color: 0xd8d2ec }), (r.x0 + r.x1) / 2, r.ceiling + 0.1, (r.z0 + r.z1) / 2, 3); }
	box(GANTRY.x1 - GANTRY.x0, 0.2, GANTRY.z1 - GANTRY.z0, plateM, 0, -0.1, (GANTRY.z0 + GANTRY.z1) / 2, 1.6);
	// walls: height follows the tallest room each slab touches; a baseboard strip and a warm light strip give them depth
	const ceilAt = (x: number, z: number) => { const r = roomAt(x, z); return r && r !== 'gantry' ? ROOMS.find((q) => q.id === r)!.ceiling : 0; };
	for (const w of WALLS) { const cx = (w.x0 + w.x1) / 2, cz = (w.z0 + w.z1) / 2, sw = w.x1 - w.x0, sd = w.z1 - w.z0, hz = sd > sw;
		if (w.id.startsWith('rail')) { box(0.06, 1.1, sd, steel, cx, 0.55, cz); box(0.08, 0.06, sd, glowM, cx, 1.1, cz); continue; }
		const probe = hz ? [[cx - 0.5, cz], [cx + 0.5, cz]] : [[cx, cz - 0.5], [cx, cz + 0.5]], hgt = Math.max(3.2, ...probe.map(([x, z]) => ceilAt(x, z))); box(sw, hgt, sd, wallM, cx, hgt / 2, cz, 1.6);
		box(hz ? sw + 0.04 : sw, 0.18, hz ? sd : sd + 0.04, dark, cx, 0.09, cz); box(hz ? sw + 0.06 : sw, 0.05, hz ? sd : sd + 0.06, glowM, cx, 2.55, cz); }
	// door frames and sliding leaves
	interface Leaf { door: Door; a: T.Mesh; b: T.Mesh; open: number; target: number }
	const leaves: Leaf[] = [];
	for (const d of DOORS) { const H = d.id === 'bay-gantry' ? 5.2 : 2.6, lw = d.width / 2, mk = () => { const g = scaleUV(new THREE.BoxGeometry(d.along === 'x' ? lw : WALL_T * 0.6, H, d.along === 'x' ? WALL_T * 0.6 : lw), 1.2), m = new THREE.Mesh(g, panelM); root.add(m); dispose.push(g); return m; };
		const a = mk(), b = mk(); // lintel above the opening
		box(d.along === 'x' ? d.width + 0.3 : WALL_T + 0.04, 0.5, d.along === 'x' ? WALL_T + 0.04 : d.width + 0.3, dark, d.x, H + 0.25, d.z); leaves.push({ door: d, a, b, open: 0, target: 0 }); }
	// the bay glass wall next to the bay doors (the big window onto the lift shaft)
	const glass = new THREE.MeshPhysicalMaterial({ color: 0xcfe8ff, roughness: 0.05, transparent: true, opacity: 0.18, depthWrite: false }); dispose.push(glass);
	for (const sx of [-1, 1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(3, 4.2), glass); m.position.set(sx * 4.5, 3.0, 9.84); m.rotation.y = Math.PI; root.add(m); dispose.push(m.geometry); }
	// props
	const buildProp = (p: Prop) => { const { x, z, w, d, h } = p;
		switch (p.kind) {
			case 'bed': box(w, 0.35, d, dark, x, 0.18, z); box(w - 0.1, 0.25, d - 0.1, fabric(0x7a6a9a), x, 0.5, z + 0.05); box(w - 0.2, 0.18, 0.5, fabric(0xf0e6d8), x, 0.7, z - d / 2 + 0.45); box(w, 0.9, 0.08, wood, x, 0.55, z - d / 2 + 0.04); break;
			case 'wardrobe': box(w, h, d, wood, x, h / 2, z); box(0.03, h - 0.2, 0.02, glowM, x, h / 2, z + d / 2 + 0.01); break;
			case 'nightstand': box(w, h, d, wood, x, h / 2, z); box(0.2, 0.3, 0.2, white, x, h + 0.15, z); break;
			case 'dresser': box(w, h, d, wood, x, h / 2, z); break;
			case 'plant': cyl(0.2, 0.35, dark, x, 0.18, z); cyl(0.04, 0.7, fabric(0x3a6b3a), x, 0.7, z); { const g = new THREE.SphereGeometry(0.3, 12, 10), m = new THREE.Mesh(g, fabric(0x3d7a42)); m.position.set(x, 1.0, z); root.add(m); dispose.push(g); } break;
			case 'rug': { const g = new THREE.PlaneGeometry(w, d), m = new THREE.Mesh(g, fabric(0x9a4f3a)); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.012, z); root.add(m); dispose.push(g); break; }
			case 'counter': box(w, h, d, white, x, h / 2, z); box(w + 0.04, 0.05, d + 0.04, steel, x, h + 0.02, z); box(0.02, 0.02, 0.6, glowM, x - 0.2, h + 0.06, z + 0.6); break;
			case 'fridge': box(w, h, d, steel, x, h / 2, z); box(0.04, 0.5, 0.03, dark, x + w / 2 + 0.02, 1.2, z); break;
			case 'sofa': box(w, 0.45, d, fabric(0xb5603c), x, 0.25, z); box(w, 0.5, 0.25, fabric(0xa5502c), x, 0.65, z + d / 2 - 0.12); box(0.22, 0.6, d, fabric(0xa5502c), x - w / 2 + 0.11, 0.35, z); box(0.22, 0.6, d, fabric(0xa5502c), x + w / 2 - 0.11, 0.35, z); break;
			case 'coffeetable': box(w, 0.05, d, wood, x, h, z); for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(0.05, h, 0.05, dark, x + sx * (w / 2 - 0.06), h / 2, z + sz * (d / 2 - 0.06)); break;
			case 'table': box(w, 0.06, d, wood, x, h, z); for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(0.06, h, 0.06, dark, x + sx * (w / 2 - 0.08), h / 2, z + sz * (d / 2 - 0.08)); break;
			case 'holotable': box(w, h - 0.15, d, dark, x, (h - 0.15) / 2, z); box(w - 0.2, 0.05, d - 0.2, glowM, x, h - 0.1, z); { const g = new THREE.IcosahedronGeometry(0.35, 1), m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: hexN(PALETTE.aurora), wireframe: true, toneMapped: false })); m.position.set(x, h + 0.5, z); m.name = 'holo-spin'; root.add(m); dispose.push(g, m.material as T.Material); } break;
			case 'chair': box(0.5, 0.08, 0.5, dark, x, 0.45, z); box(0.5, 0.5, 0.08, dark, x, 0.75, z + 0.25); cyl(0.04, 0.45, steel, x, 0.22, z); break;
			case 'microscope': box(w, 0.9, d, white, x, 0.45, z); box(0.2, 0.4, 0.2, dark, x + 0.4, 1.1, z); box(0.12, 0.3, 0.12, steel, x + 0.4, 1.4, z + 0.05); break;
			case 'globe': cyl(0.3, 0.9, dark, x, 0.45, z); { const g = new THREE.SphereGeometry(0.35, 18, 12), m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: hexN(PALETTE.sky), wireframe: true, toneMapped: false })); m.position.set(x, 1.15, z); m.name = 'holo-spin'; root.add(m); dispose.push(g, m.material as T.Material); } break;
			case 'cabinet': box(w, h, d, steel, x, h / 2, z); for (let i = 0; i < 5; i++) box(0.02, 0.28, d * 0.8, dark, x - w / 2 - 0.01, 0.35 + i * 0.35, z); break;
			case 'workbench': box(w, 0.08, d, steel, x, h, z); box(w - 0.1, h - 0.08, d - 0.1, dark, x, (h - 0.08) / 2, z); box(0.3, 0.15, 0.2, glowM, x - 0.6, h + 0.1, z); break;
			case 'engine': box(w, 0.2, d, dark, x, 0.1, z); cyl(0.5, 1.0, steel, x, 0.75, z); cyl(0.3, 0.4, dark, x, 1.35, z); break;
			case 'shelves': box(w, h, d, dark, x, h / 2, z); for (let i = 0; i < 4; i++) box(w + 0.1, 0.04, d - 0.1, steel, x, 0.4 + i * 0.45, z); break;
			case 'crate': box(w, h, d, pb('hazard', { tint: 0xd8a018 }), x, h / 2, z, 1.2); break;
			case 'locker': box(w, h, d, pb('hazard', { tint: 0xd02020 }), x, h / 2, z, 1); break;
			case 'console': box(w, 0.85, d, dark, x, 0.43, z); box(w, 0.06, d + 0.1, steel, x, 0.88, z); box(w * 0.9, 0.04, 0.3, glowM, x, 0.93, z - 0.1); break;
		}
	};
	for (const p of PROPS) buildProp(p);
	// screens
	const screens = new Map<string, { mesh: T.Mesh; mat: T.MeshBasicMaterial }>();
	for (const s of SCREENS) { const tex = screenTexture(THREE, s), mat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }), g = new THREE.PlaneGeometry(s.w, s.h), m = new THREE.Mesh(g, mat);
		m.position.set(s.x + s.nx * 0.03, s.y, s.z + s.nz * 0.03); m.rotation.y = Math.atan2(s.nx, s.nz); root.add(m); dispose.push(tex, mat, g); box(s.nx === 0 ? s.w + 0.14 : 0.05, s.h + 0.14, s.nx === 0 ? 0.05 : s.w + 0.14, dark, s.x + s.nx * 0.0, s.y, s.z); screens.set(s.id, { mesh: m, mat }); }
	// lights: one warm/cool lamp per room plus a strip of ceiling lights, so each room reads differently
	const tint = { warm: 0xffb27a, cool: 0x9ec8ff, amber: 0xffc27a, green: 0x9ef0d0 } as const;
	for (const r of ROOMS) { const l = new THREE.PointLight(tint[r.tone], 18, 16, 1.6); l.position.set((r.x0 + r.x1) / 2, r.ceiling - 0.6, (r.z0 + r.z1) / 2); root.add(l);
		for (const sz of [0.3, 0.7]) box((r.x1 - r.x0) * 0.5, 0.05, 0.25, new THREE.MeshBasicMaterial({ color: tint[r.tone], toneMapped: false }), (r.x0 + r.x1) / 2, r.ceiling - 0.03, r.z0 + (r.z1 - r.z0) * sz); }
	root.add(new THREE.HemisphereLight(0xffe0c0, 0x2a2040, 0.55));
	// bay doors (the big pair on the gantry wall) are handled as the last leaf pair
	// the lift shaft beyond the gantry: the real elevator at the bottom, with the pilot's ship parked on it
	const elev = buildElevator(THREE, scene, { northWall: false, hall: true }); elev.root.position.set(0, FLOOR_Y - SHAFT.deckTop * LIFT_SCALE, 20 + 100) /* the pad's deck is the hall floor (the elevator hangs from the scene, not from the hall root) */; elev.update(0, 0, 0, false);
	const hall = buildHallShell(THREE); root.add(hall.group);
	const ship = await loadShipModel(THREE, shipId, opts.shipLength ?? LEN[rosterById(shipId)?.size ?? 1]); ship.setGear(1); ship.root.position.set(0, ship.foot, opts.shipZ ?? 20 + 100); ship.root.rotation.y = opts.shipYaw ?? Math.PI; scene.add(ship.root);
	// tool robots: a body, a lens, two folded arms and a thruster ring; the Vault's tier decides how many
	const robots: { g: T.Group; arms: T.Object3D[] }[] = [];
	{ const bodyG = new THREE.SphereGeometry(0.17, 20, 14), lensG = new THREE.SphereGeometry(0.06, 12, 8), ringG = new THREE.TorusGeometry(0.2, 0.025, 8, 28), armG = new THREE.CylinderGeometry(0.018, 0.018, 0.2, 8); armG.translate(0, -0.1, 0); dispose.push(bodyG, lensG, ringG, armG);
	  for (let i = 0; i < robotCount(loadGame().vaultTier ?? 0); i++) { const g = new THREE.Group(), ring = new THREE.Mesh(ringG, steel); ring.rotation.x = Math.PI / 2; const lens = new THREE.Mesh(lensG, glowM); lens.position.z = 0.15; g.add(new THREE.Mesh(bodyG, white), ring, lens); const arms = [-1, 1].map((s) => { const a = new THREE.Mesh(armG, dark); a.position.set(s * 0.15, -0.06, 0.02); g.add(a); return a; }); root.add(g); robots.push({ g, arms }); } }
	// two of the crew walking their rounds (appear once their bodies are built)
	const walkers: ({ g: T.Group; c: Awaited<ReturnType<typeof createCharacter>> & object } | null)[] = [null, null]; let gone = false, walkedAt = Number.NaN;
	[{ id: 'dealer-a', body: 'base-female', skin: '#8d5a3c', hair: '#1a1210', clothes: '#c96a2b' }, { id: 'tech-b', body: 'base-male', skin: '#c99672', hair: '#4a2f1c', clothes: '#2e6f8e' }].forEach((n, i) => { void createCharacter(THREE, npcLook(n), '/fly/people/private/').then((c) => { if (!c || gone) { c?.dispose(); return; } dispose.push(c); const holder = new THREE.Group(); holder.add(c.group); root.add(holder); walkers[i] = { g: holder, c }; }).catch(() => {}); });
	const spin: T.Object3D[] = []; root.traverse((o) => { if (o.name === 'holo-spin') spin.push(o); });
	const bayLeaf = leaves.find((l) => l.door.id === 'bay-gantry')!;

	return {
		root, ship, elevator: elev, hall,
		update(f) {
			for (const l of leaves) { const d = l.door, dist = Math.hypot(f.x - d.x, f.z - d.z); l.target = d.id === 'bay-gantry' ? Math.min(f.bay, dist < 6 ? 1 : f.bay) : dist < 3.2 ? 1 : 0; l.open += (l.target - l.open) * Math.min(1, 0.06 + 0.1); const lw = d.width / 2, slide = l.open * (lw - 0.05);
				if (d.along === 'x') { l.a.position.set(d.x - lw / 2 - slide, (d.id === 'bay-gantry' ? 5.2 : 2.6) / 2, d.z); l.b.position.set(d.x + lw / 2 + slide, (d.id === 'bay-gantry' ? 5.2 : 2.6) / 2, d.z); } else { l.a.position.set(d.x, 1.3, d.z - lw / 2 - slide); l.b.position.set(d.x, 1.3, d.z + lw / 2 + slide); } }
			robots.forEach((r, i) => { const p = robotAt(i, f.t); r.g.position.set(p.x, p.y, p.z); r.g.rotation.y = p.yaw; r.arms.forEach((a, k) => { a.rotation.x = Math.sin(f.t * 3 + i + k * 2) * 0.35; }); });
			{ const dt = Number.isFinite(walkedAt) ? Math.min(0.1, Math.max(0, f.t - walkedAt)) : 0; walkedAt = f.t; walkers.forEach((w, i) => { if (!w) return; const p = walkerAt(i, f.t); w.g.position.set(p.x, 0, p.z); w.g.rotation.y = p.yaw; w.c.move(dt, f.t, p.x, p.z, p.yaw, false); }); }
			void bayLeaf; for (const m of spin) m.rotation.y = f.t * 0.6;
			for (const [id, sc] of screens) sc.mat.color.setScalar(id === f.near ? 1.6 : 1);
		},
		dispose() { gone = true; scene.remove(root); scene.remove(ship.root); ship.dispose(); elev.dispose(); hall.dispose(); for (const d of dispose) d.dispose(); },
	};
}
