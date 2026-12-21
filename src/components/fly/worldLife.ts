// What makes places busy: the pad and hangar at a settlement, ships passing in their lanes, missiles in the air,
// and the station concourse with its counters and people.
import type * as T from 'three';
import { COUNTERS, HALL, type Spot } from '@/lib/fly/base/hall';
import { createCharacter, type Character } from '@/lib/fly/npc/character';
import { randomLook } from '@/lib/fly/npc/look';
import { sharedTextures, type SurfaceKind } from '@/lib/fly/gfx/pbr';

type Three = typeof import('three');

export function createWorldLife(THREE: Three, scene: T.Scene) {
	const mat = (color: number, glow = 0.15) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: glow, roughness: 0.7, metalness: 0.3 });
	/* every solid surface carries a procedural albedo, normal and roughness map, tinted by its colour */
	const pbr = (kind: SurfaceKind, color: number, repeat: number, glow = 0.05) => { const t = sharedTextures(THREE, kind, { size: 256, repeat }); return new THREE.MeshStandardMaterial({ color, map: t.map, normalMap: t.normalMap, roughnessMap: t.roughnessMap, roughness: 1, metalness: t.metalness, emissive: color, emissiveIntensity: glow }); };
	const hull = pbr('hullPanel', 0xb4c0d0, 2), dark = pbr('darkMetal', 0x6a7686, 2), trim = pbr('brushedSteel', 0x8596aa, 2), warm = new THREE.MeshBasicMaterial({ color: 0xffb454, toneMapped: false }), cool = new THREE.MeshBasicMaterial({ color: 0xbff4ff, toneMapped: false });
	const box = (to: T.Object3D, s: [number, number, number], at: [number, number, number], m: T.Material) => { const o = new THREE.Mesh(new THREE.BoxGeometry(...s), m); o.position.set(...at); to.add(o); return o; };

	/* ---- pad and hangar, built to sit on the ground at y = 0 */
	const port = new THREE.Group(); port.visible = false; scene.add(port);
	const pad = new THREE.Mesh(new THREE.CylinderGeometry(22, 23, 0.4, 48), pbr('darkMetal', 0x6a7686, 16)); /* its own texture repeat: at the hull's 2 the 44 m disc smeared into radial streaks */ pad.position.y = -0.25; port.add(pad);
	const ring = new THREE.Mesh(new THREE.TorusGeometry(19, 0.25, 8, 96), warm); ring.rotation.x = Math.PI / 2; ring.position.y = 0.02; port.add(ring);
	for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; box(port, [0.5, 1.1, 0.5], [Math.cos(a) * 23.5, 0.55, Math.sin(a) * 23.5], cool); }
	const hangar = new THREE.Group(); hangar.position.set(0, 0, -52); port.add(hangar);
	for (const s of [-1, 1]) box(hangar, [1.5, 14, 30], [s * 17, 7, 0], hull);
	box(hangar, [36, 14, 1.5], [0, 7, -15], hull); box(hangar, [37, 1.5, 32], [0, 14.6, 0], trim); box(hangar, [34, 0.1, 28], [0, 0.05, 0], dark);
	for (let z = -10; z <= 10; z += 10) box(hangar, [20, 0.15, 0.6], [0, 13.7, z], cool);
	const doors = [-1, 1].map((s) => { const d = box(hangar, [16.6, 13.4, 0.8], [s * 8.3, 6.7, 15], trim); box(d, [0.4, 13, 0.1], [-s * 8, 0, 0.45], warm); return { d, s }; });
	const tower = new THREE.Group(); tower.position.set(34, 0, -34); port.add(tower);
	box(tower, [4, 22, 4], [0, 11, 0], hull); box(tower, [8, 4, 8], [0, 24, 0], dark); box(tower, [8.2, 1.4, 8.2], [0, 24.2, 0], cool);
	const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.7, 12, 8), new THREE.MeshBasicMaterial({ color: 0xff5c5c, toneMapped: false })); beacon.position.y = 27; tower.add(beacon);
	let open = 0, wantOpen = false;

	/* ---- traffic: ships going about their business round a place */
	const traffic = new THREE.Group(); traffic.visible = false; scene.add(traffic);
	const flyers = Array.from({ length: 9 }, (_, i) => {
		const g = new THREE.Group(); const body = new THREE.Mesh(new THREE.ConeGeometry(2.2, 11, 10).rotateX(Math.PI / 2), i % 3 ? hull : trim); g.add(body);
		box(g, [11, 0.35, 2.4], [0, 0, -2], trim); box(g, [1.4, 1.4, 1.2], [0, 0, -5.6], i % 2 ? warm : cool); traffic.add(g);
		return { g, r: 260 + i * 95, h: 60 + (i % 4) * 55, w: (i % 2 ? 1 : -1) * (0.11 - i * 0.007), a: i * 2.4 };
	});

	/* ---- missiles */
	const shots = Array.from({ length: 8 }, () => { const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 6, 8).rotateX(Math.PI / 2), hull)); const flame = new THREE.Mesh(new THREE.ConeGeometry(1.2, 14, 8).rotateX(-Math.PI / 2).translate(0, 0, -9), warm); g.add(flame); const halo = new THREE.Mesh(new THREE.SphereGeometry(5, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff8a2a, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); halo.position.z = -4; g.add(halo); /* a glow round it and a long flame: seen from far off */ g.visible = false; scene.add(g); return g; });
	const flares = Array.from({ length: 6 }, () => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.8, 8, 6), warm); m.visible = false; scene.add(m); return { m, v: new THREE.Vector3(), life: 0 }; });

	/* ---- the concourse */
	let hall: T.Group | null = null; const people: { c: Character; phase: number; x: number; z: number; reach: number }[] = []; let gone = false;
	const buildHall = () => {
		const g = new THREE.Group(), f = HALL.floor, depth = HALL.front - HALL.back, mid = (HALL.front + HALL.back) / 2;
		const floor = pbr('diamondPlate', 0x8a98a8, 6, 0.06), wall = pbr('hullPanel', 0x9aa8b8, 4, 0.06), crate = pbr('brushedSteel', 0xc89a58, 1, 0.04);
		box(g, [HALL.half * 2, 0.2, depth], [0, f - 0.1, mid], floor); box(g, [HALL.half * 2, 0.2, depth], [0, f + 4.6, mid], wall);
		for (const s of [-1, 1]) { box(g, [0.2, 4.6, depth], [s * HALL.half, f + 2.3, mid], wall); box(g, [0.05, 0.08, depth * 0.9], [s * (HALL.half - 0.14), f + 3.6, mid], cool); }
		box(g, [HALL.half * 2, 4.6, 0.2], [0, f + 2.3, HALL.back], wall); box(g, [HALL.half * 2, 4.6, 0.2], [0, f + 2.3, HALL.front], wall);
		for (let z = HALL.back + 2; z < HALL.front; z += 4) { box(g, [HALL.half * 1.6, 0.06, 0.25], [0, f + 4.45, z], cool); box(g, [HALL.half * 2 - 0.4, 0.006, 0.05], [0, f + 0.006, z], trim); }
		for (const c of COUNTERS) {
			const glow = new THREE.MeshBasicMaterial({ color: c.colour, toneMapped: false });
			if (c.id === 'airlock') { box(g, [c.w, 2.6, 0.15], [c.x, f + 1.3, c.z], dark); box(g, [0.08, 2.6, 0.16], [c.x, f + 1.3, c.z - 0.02], glow); }
			else { box(g, [c.w, 1.05, c.d], [c.x, f + 0.52, c.z], trim); box(g, [c.w + 0.06, 0.05, c.d + 0.06], [c.x, f + 1.08, c.z], glow); box(g, [0.1, 0.7, c.d], [c.x + Math.sign(c.x) * (c.w / 2 + 0.4), f + 2.4, c.z], glow); }
		}
		for (let i = 0; i < 9; i++) box(g, [0.7, 0.7, 0.7], [-6.2 + (i % 3) * 0.75, f + 0.35 + Math.floor(i / 6) * 0.72, -9.3 + Math.floor((i % 6) / 3) * 0.75], crate);
		const light = new THREE.PointLight(0xdfefff, 14, 30, 1.6); light.position.set(0, f + 4, -2); g.add(light);
		return g;
	};

	const tmp = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
	return {
		/** The settlement's pad, at `at` with `up`, both in scene axes; null hides it. */
		port(at: T.Vector3 | null, up: T.Vector3 | null, doorsOpen: boolean) { wantOpen = doorsOpen; port.visible = !!at; if (at && up) { port.position.copy(at); port.quaternion.setFromUnitVectors(Y, up); } },
		traffic(centre: T.Vector3 | null, up: T.Vector3 | null) { traffic.visible = !!centre; if (centre && up) { traffic.position.copy(centre); traffic.quaternion.setFromUnitVectors(Y, up); } },
		/** Missiles as positions and velocities in scene axes, relative to the ship at the origin. */
		missiles(list: { pos: T.Vector3; vel: T.Vector3 }[]) { shots.forEach((g, i) => { const m = list[i]; g.visible = !!m; if (m) { g.position.copy(m.pos); g.lookAt(tmp.copy(m.pos).add(m.vel)); } }); },
		decoy(back: T.Vector3) { flares.forEach((f, i) => { f.life = 2.5; f.m.visible = true; f.m.position.set(0, 0, 0); f.v.copy(back).normalize().multiplyScalar(30).add(tmp.set((i % 3) - 1, ((i >> 1) % 3) - 1, (i % 2) * 2 - 1).multiplyScalar(14)); }); },
		update(dt: number, t: number) {
			open += ((wantOpen ? 1 : 0) - open) * Math.min(1, dt * 0.8);
			for (const { d, s } of doors) d.position.x = s * (8.3 + open * 15.5);
			beacon.visible = Math.sin(t * 4) > 0;
			if (traffic.visible) for (const f of flyers) { f.a += f.w * dt; f.g.position.set(Math.cos(f.a) * f.r, f.h + Math.sin(f.a * 3) * 8, Math.sin(f.a) * f.r); f.g.rotation.set(0, -f.a + (f.w > 0 ? 0 : Math.PI), 0); }
			for (const f of flares) if (f.life > 0) { f.life -= dt; f.m.position.addScaledVector(f.v, dt); f.m.visible = f.life > 0; }
		},
		/** Step aboard: build the concourse and fill it with people. */
		/** Put the concourse somewhere clear of the ground and the ship. */
		placeHall(x: number, y: number, z: number) { hall?.position.set(x, y, z); },
		enterHall(): T.Group {
			if (hall) return hall;
			hall = buildHall(); scene.add(hall);
			const spots = [[-2.5, -7, 2], [2.5, -3.5, 2.5], [-1.5, -1.5, 2]] as const, root = hall;
			spots.forEach(([x, z, reach], i) => void createCharacter(THREE, randomLook(1000 + i * 77)).then((c) => { if (!c) return; if (gone || hall !== root) { c.dispose(); return; } root.add(c.group); people.push({ c, phase: i * 1.7, x, z, reach }); }).catch(() => {}));
			return hall;
		},
		/** The people stroll to and fro; `you` keeps them from walking through the player. */
		crowd(dt: number, t: number, you: Spot) {
			for (const p of people) {
				const a = t * (1.1 / p.reach) + p.phase, x = p.x + Math.sin(a) * p.reach, near = Math.hypot(x - you.x, p.z - you.z) < 0.9, facing = Math.cos(a) > 0 ? Math.PI / 2 : -Math.PI / 2;
				p.c.group.position.set(x, HALL.floor, near ? p.z + 1 : p.z); p.c.group.rotation.y = facing;
				p.c.move(dt, t, x, p.z, facing, false);
			}
		},
		leaveHall() { for (const p of people) p.c.dispose(); people.length = 0; if (hall) { scene.remove(hall); hall.traverse((o) => (o as T.Mesh).geometry?.dispose()); hall = null; } },
		dispose() { gone = true; this.leaveHall(); for (const o of [port, traffic, ...shots, ...flares.map((f) => f.m)]) { scene.remove(o); o.traverse((c) => (c as T.Mesh).geometry?.dispose()); } },
	};
}
