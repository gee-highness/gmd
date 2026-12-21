// src/components/fly/hallShell.ts
// The Launch Hall's great building (docs/fly/36): walls, roof with two hinged leaves over the lift pad, trusses, bay doors, signs,
// and the sealed storage block behind. Built in Vault coordinates (x east, z south, y up) with the floor at y = 0; the caller puts it
// on the ground. Cheap on purpose: a few dozen meshes, shared materials, instanced ribs (the machine this runs on is GPU-bound).
import type * as T from 'three';
import { pbrMaterial, scaleUV, type SurfaceKind } from '@/lib/fly/gfx/pbr';
import { BRAND, HALL, PAD } from '@/lib/fly/base/hangar';
import { GANTRY_HALF } from '@/lib/fly/base/walker';

type Three = typeof T;
export interface HallShell { group: T.Group; /** roof leaves, 0 closed to 1 open */ setIris(open: number): void; dispose(): void }

function signTexture(THREE: Three, lines: { text: string; size: number; colour: string }[], w: number, h: number, bg = '#10131b'): T.CanvasTexture {
	const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d')!;
	g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = '#ffb454'; g.lineWidth = Math.max(4, w / 120); g.strokeRect(g.lineWidth, g.lineWidth, w - g.lineWidth * 2, h - g.lineWidth * 2);
	g.textAlign = 'center'; g.textBaseline = 'middle'; let y = h / 2 - ((lines.length - 1) * (lines[0]?.size ?? 40) * 0.6);
	for (const l of lines) { g.fillStyle = l.colour; g.font = `800 ${l.size}px system-ui, sans-serif`; g.fillText(l.text, w / 2, y); y += l.size * 1.25; }
	const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

export function buildHallShell(THREE: Three): HallShell {
	const group = new THREE.Group(); group.name = 'hall-shell'; const own: { dispose(): void }[] = [];
	const pb = (k: SurfaceKind, o: Parameters<typeof pbrMaterial>[2] = {}) => { const r = pbrMaterial(THREE, k, { size: 512, ...o }); own.push(r); return r.material; };
	const wallM = pb('hullPanel', { tint: 0x9aa4b4 }), roofM = pb('darkMetal'), trimM = pb('brushedSteel', { color: 0xb4bcc8 }), hazM = pb('hazard', { tint: 0xf2b418 }), concM = pb('concrete', { color: 0x6a6e78 });
	const glow = new THREE.MeshBasicMaterial({ color: 0xffb454, toneMapped: false }), cool = new THREE.MeshBasicMaterial({ color: 0xcfe6ff, toneMapped: false }); own.push(glow, cool);
	const box = (w: number, h: number, d: number, m: T.Material, x: number, y: number, z: number, tile = 6, parent: T.Object3D = group) => { const g = scaleUV(new THREE.BoxGeometry(w, h, d), tile), mesh = new THREE.Mesh(g, m); mesh.position.set(x, y, z); parent.add(mesh); own.push(g); return mesh; };
	const { x0, x1, z0, z1, height: H, wall: W } = HALL, cx = (x0 + x1) / 2, depth = z1 - z0;

	// the four walls. The north wall leaves the gantry opening where the public wing joins the hall.
	box(x1 - x0, H, W, wallM, cx, H / 2, z1 + W / 2); // south
	// west and east walls are glass above a low solid band, so the city and the sky round the hall show from the pad (steel posts every 12.5 m)
	const glassM = new THREE.MeshPhysicalMaterial({ color: 0xa8d8ff, transparent: true, opacity: 0.14, roughness: 0.04, metalness: 0, side: THREE.DoubleSide, depthWrite: false }); own.push(glassM);
	for (const wx of [x0 - W / 2, x1 + W / 2]) {
		const zc = z0 + depth / 2; box(W, 5, depth + W, wallM, wx, 2.5, zc); box(W, H - 5, depth + W, glassM, wx, 5 + (H - 5) / 2, zc, 6);
		for (let z = z0; z <= z1 + 0.1; z += 12.5) box(W + 0.4, H - 5, 0.5, trimM, wx, 5 + (H - 5) / 2, z, 2);
		for (const y of [5, 24, 42, H - 0.6]) box(W + 0.4, 0.7, depth + W, trimM, wx, y, zc, 4);
	}
	const gap = GANTRY_HALF + 0.4, nz = z0 - W / 2;
	box(-gap - x0, H, W, wallM, (x0 - gap) / 2, H / 2, nz); box(x1 - gap, H, W, wallM, (x1 + gap) / 2, H / 2, nz);
	box(gap * 2, H - 9, W, wallM, 0, 9 + (H - 9) / 2, nz); // above the gantry opening
	// the gantry that joins the public wing to the hall was open to the sky underground: roof it, with a light strip
	box(GANTRY_HALF * 2 + 1.2, 0.4, 10.4, roofM, 0, 5.4, 15); box(1.2, 0.08, 8, cool, 0, 5.15, 15); box(0.5, 0.5, 10.4, hazM, GANTRY_HALF + 0.3, 5.0, 15, 2); box(0.5, 0.5, 10.4, hazM, -GANTRY_HALF - 0.3, 5.0, 15, 2);
	// foundations: the hall stands on a plinth so no ground shows under or through it
	for (const [w, d, x, z] of [[x1 - x0 + 4, 4, cx, z1 + W / 2], [4, depth + W, x0 - W / 2, z0 + depth / 2], [4, depth + W, x1 + W / 2, z0 + depth / 2]] as const) box(w, 14, d, concM, x, -7, z, 8);
	// floor skirting, hazard lines and light strips on the long walls
	for (const x of [x0 + 0.2, x1 - 0.2]) { box(0.4, 0.5, depth - 2, hazM, x, 0.25, z0 + depth / 2, 2); box(0.3, 0.3, depth - 2, glow, x, 14, z0 + depth / 2); box(0.3, 0.3, depth - 2, cool, x, 40, z0 + depth / 2); }
	box(x1 - x0 - 2, 0.5, 0.4, hazM, cx, 0.25, z1 - 0.2, 2); box(x1 - x0 - 2, 0.3, 0.3, glow, cx, 14, z1 - 0.3); box(x1 - x0 - 2, 0.3, 0.3, cool, cx, 40, z1 - 0.3);
	// the giant bay doors on the south wall (storage side): numbered, shut, with status lamps
	const doorW = 36, doorH = 30, labels = ['BAY 1', 'BAY 2', 'BAY 3', 'BAY 4', 'BAY 5'];
	labels.forEach((l, i) => {
		const x = x0 + 25 + i * ((x1 - x0 - 50) / (labels.length - 1)), z = z1 - 0.4;
		box(doorW + 3, doorH + 3, 0.6, trimM, x, (doorH + 3) / 2, z, 4); box(doorW, doorH, 0.5, roofM, x, doorH / 2, z - 0.35, 4);
		for (let k = -3; k <= 3; k++) box(0.5, doorH, 0.3, trimM, x + k * (doorW / 7), doorH / 2, z - 0.7, 3);
		const t = signTexture(THREE, [{ text: l, size: 90, colour: '#ffb454' }, { text: i === 2 ? 'STORED: YOUR SHIP' : 'STORED', size: 36, colour: '#5ee6c8' }], 512, 256), m = new THREE.MeshBasicMaterial({ map: t, toneMapped: false }), g = new THREE.PlaneGeometry(14, 7), s = new THREE.Mesh(g, m); s.position.set(x, doorH + 7, z - 0.1); s.rotation.y = Math.PI; group.add(s); own.push(t, m, g);
	});
	// brand and information signs inside: over the gantry, on the west wall and on the incident board
	const sign = (lines: { text: string; size: number; colour: string }[], w: number, h: number, x: number, y: number, z: number, ry: number, pw = 40, ph = 12) => {
		const t = signTexture(THREE, lines, w, h), m = new THREE.MeshBasicMaterial({ map: t, toneMapped: false }), g = new THREE.PlaneGeometry(pw, ph), s = new THREE.Mesh(g, m); s.position.set(x, y, z); s.rotation.y = ry; group.add(s); own.push(t, m, g); };
	sign([{ text: BRAND.building.toUpperCase(), size: 70, colour: '#ffb454' }, { text: BRAND.slogan, size: 34, colour: '#cfe6ff' }], 1024, 256, 0, 42, nz + W / 2 + 0.05, 0, 60, 15);
	sign([{ text: 'DAYS WITHOUT AN INCIDENT', size: 44, colour: '#cfe6ff' }, { text: '0', size: 120, colour: '#ff6a5a' }], 512, 384, x0 + 0.7, 22, z0 + 70, Math.PI / 2, 24, 18);
	BRAND.ads.forEach((a, i) => sign([{ text: BRAND.short, size: 60, colour: '#ffb454' }, { text: a, size: 30, colour: '#ffffff' }], 1024, 256, x1 - 0.7, 24, z0 + 40 + i * 45, -Math.PI / 2, 30, 7.5));
	for (let s = 0; s <= 4; s++) { // ship class stencils on the floor edge of the pad
		const t = signTexture(THREE, [{ text: `S${s}`, size: 140, colour: '#ffd35c' }], 256, 256, '#2a2d36'), m = new THREE.MeshBasicMaterial({ map: t }), g = new THREE.PlaneGeometry(8, 8), p = new THREE.Mesh(g, m); p.rotation.x = -Math.PI / 2; p.position.set(PAD.x0 + 14 + s * 40, 0.06, PAD.z1 + 5); group.add(p); own.push(t, m, g); }

	// the roof: a fixed deck round the opening, two hinged leaves over the pad, instanced ribs under all of it
	const roofY = H; box(x1 - x0 + 2, 1.2, PAD.z0 - z0 + 0.01, roofM, cx, roofY, z0 - 0.4, 8); // no strip north (the pad meets the wall)
	box(PAD.x0 - x0 + 1, 1.2, depth, roofM, (x0 + PAD.x0) / 2 - 0.5, roofY, z0 + depth / 2, 8); box(x1 - PAD.x1 + 1, 1.2, depth, roofM, (PAD.x1 + x1) / 2 + 0.5, roofY, z0 + depth / 2, 8);
	box(PAD.x1 - PAD.x0, 1.2, z1 - PAD.z1 + 0.5, roofM, cx, roofY, (PAD.z1 + z1) / 2, 8);
	const leafW = (PAD.x1 - PAD.x0) / 2, leafD = PAD.z1 - PAD.z0, leaves: T.Group[] = [], leafPivot = (side: -1 | 1) => { const g = new THREE.Group(); g.position.set(side * PAD.x1, roofY, (PAD.z0 + PAD.z1) / 2); const deck = box(leafW, 1.2, leafD, roofM, -side * leafW / 2, 0, 0, 8, g); void deck;
		for (let i = 0; i < 9; i++) box(leafW, 1.5, 1.2, trimM, -side * leafW / 2, -1.3, -leafD / 2 + (i + 0.5) * (leafD / 9), 6, g); box(0.8, 0.8, leafD, hazM, -side * (leafW - 0.4), 0.6, 0, 2, g);
		for (let i = 0; i < 6; i++) box(leafW * 0.8, 0.2, 0.5, cool, -side * leafW / 2, -0.8, -leafD / 2 + (i + 0.5) * (leafD / 6), 4, g); group.add(g); leaves.push(g); return g; };
	const left = leafPivot(-1), right = leafPivot(1);
	const ribG = new THREE.BoxGeometry(x1 - x0, 1.4, 1.4), ribM = trimM, ribs = new THREE.InstancedMesh(ribG, ribM, 12), m4 = new THREE.Matrix4(); own.push(ribG);
	for (let i = 0; i < 12; i++) { m4.makeTranslation(cx, roofY - 4 - (i % 2) * 0.01, z0 + 12 + i * ((depth - 24) / 11)); ribs.setMatrixAt(i, m4); } group.add(ribs); // fixed lattice beams under the roof (the leaves clear them: they hinge up)
	// ceiling light panels and the gantry crane rail
	for (let i = 0; i < 6; i++) box(60, 0.4, 3, cool, cx, roofY - 2.3, z0 + 22 + i * 34, 4);
	box(1.2, 1.2, depth - 10, trimM, x0 + 8, roofY - 7, z0 + depth / 2, 4); box(1.2, 1.2, depth - 10, trimM, x1 - 8, roofY - 7, z0 + depth / 2, 4); box(x1 - x0 - 12, 1.6, 1.6, hazM, cx, roofY - 7, (z0 + z1) / 2, 4);

	// the sealed storage block behind the south wall (seen from outside only): blank ribbed cladding, vent stacks, one huge shut door
	const sz = z1 + W + 55; box(x1 - x0 + 10, 44, 110, wallM, cx, 22, sz, 10); box(x1 - x0 + 12, 1.5, 112, roofM, cx, 44.5, sz, 10);
	for (let i = 0; i < 24; i++) box(1.2, 44, 0.8, trimM, x0 - 4 + i * ((x1 - x0 + 8) / 23), 22, z1 + W + 0.4 + 110, 4);
	for (let i = 0; i < 5; i++) { const s = box(5, 24, 5, trimM, x0 + 30 + i * 47, 56, sz + 20, 3); box(6.5, 1.2, 6.5, hazM, s.position.x, 68.5, sz + 20, 2); }
	sign([{ text: BRAND.staffDoor, size: 44, colour: '#ff6a5a' }, { text: BRAND.short + ' STORAGE', size: 60, colour: '#ffb454' }], 1024, 256, 0, 16, z1 + W + 0.1, Math.PI, 28, 7);

	for (const [lx, lz] of [[-60, 70], [60, 70], [-60, 125], [60, 125], [-60, 180], [60, 180]] as const) { const l = new THREE.PointLight(0xdfe8ff, 700, 190, 1.6); l.position.set(lx, H - 14, lz); group.add(l); }
	let open = -1;
	return { group, setIris(o) { const v = Math.max(0, Math.min(1, o)); if (Math.abs(v - open) < 1e-3) return; open = v; const a = v * v * (3 - 2 * v) * 1.25; left.rotation.z = a; right.rotation.z = -a; for (const l of leaves) l.updateMatrixWorld(); },
		dispose() { for (const o of own) o.dispose(); group.removeFromParent(); } };
}
