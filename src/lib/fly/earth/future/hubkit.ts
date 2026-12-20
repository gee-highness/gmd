// The district around a launch hub: pads, hangars, market, fuel farm, towers, farms, maglev, mass-driver ramp, wind and solar,
// drones, airships, holo billboards, ground traffic, crowds and (on the equator) the lift tether. Metres, x east, y up, z south.
// Everything repeats a few primitives through InstancedMesh, so the whole district costs about a dozen draw calls.
import type * as T from 'three';
type Three = typeof import('three');

export interface HubKitOptions { seed: number; coastal: boolean; tether: boolean }
export interface HubKit { group: T.Group; parts: string[]; update(t: number): void; dispose(): void }
export const hubKitOptions = (hub: { id: string; lat: number }): HubKitOptions => ({
	seed: [...hub.id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7),
	coastal: ['hub-canaveral', 'hub-kourou', 'hub-mahia', 'hub-wenchang', 'hub-sriharikota', 'hub-alcantara', 'hub-singapore', 'hub-dubai'].includes(hub.id),
	tether: Math.abs(hub.lat) < 6,
});

type Item = { p: [number, number, number]; s: [number, number, number]; r?: [number, number, number]; c: number };
type Shape = 'box' | 'cyl' | 'ball' | 'glow' | 'ring';

export function buildHubKit(THREE: Three, o: HubKitOptions): HubKit {
	let n = o.seed >>> 0 || 1; const rnd = () => ((n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296);
	const group = new THREE.Group(); group.name = 'hubkit';
	const geo: Record<Shape, T.BufferGeometry> = { box: new THREE.BoxGeometry(1, 1, 1), cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 16), ball: new THREE.SphereGeometry(0.5, 16, 10), glow: new THREE.BoxGeometry(1, 1, 1), ring: new THREE.TorusGeometry(0.5, 0.03, 6, 48) };
	const solid = new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0.25 }), glow = new THREE.MeshBasicMaterial({ toneMapped: false });
	const fixed: Record<Shape, Item[]> = { box: [], cyl: [], ball: [], glow: [], ring: [] };
	const parts: string[] = [], meshes: T.InstancedMesh[] = [], movers: ((t: number) => void)[] = [];
	const add = (shape: Shape, p: Item['p'], s: Item['s'], c: number, r?: Item['r']) => { fixed[shape].push({ p, s, c, r }); };
	const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color();
	const put = (m: T.InstancedMesh, i: number, x: number, y: number, z: number, sx: number, sy: number, sz: number, rx = 0, ry = 0, rz = 0) => { M.compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), S.set(sx, sy, sz)); m.setMatrixAt(i, M); };
	const make = (name: string, shape: Shape, count: number, colour: (i: number) => number) => {
		const m = new THREE.InstancedMesh(geo[shape], shape === 'glow' ? glow : solid, count); m.name = name; m.frustumCulled = false;
		for (let i = 0; i < count; i++) m.setColorAt(i, C.setHex(colour(i)));
		group.add(m); meshes.push(m); return m;
	};
	/** A set of things that move: `at` places instance i at time t. */
	const moving = (name: string, shape: Shape, count: number, colour: (i: number) => number, at: (m: T.InstancedMesh, i: number, t: number) => void) => {
		const m = make(name, shape, count, colour), step = (t: number) => { for (let i = 0; i < count; i++) at(m, i, t); m.instanceMatrix.needsUpdate = true; };
		step(0); movers.push(step); parts.push(name);
	};

	// pad field: four pads 320 m out, each with a ring of lamps
	parts.push('pads');
	for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2 + Math.PI / 4, x = Math.cos(a) * 320, z = Math.sin(a) * 320; add('cyl', [x, 0.6, z], [70, 1.2, 70], 0x454c58); add('ring', [x, 1.4, z], [52, 52, 8], 0xd8b25a, [Math.PI / 2, 0, 0]);
		for (let i = 0; i < 12; i++) { const b = (i / 12) * Math.PI * 2; add('glow', [x + Math.cos(b) * 36, 1.6, z + Math.sin(b) * 36], [1.4, 1.4, 1.4], 0xffc76a); } }
	// hangar district with vault roofs
	parts.push('hangars');
	for (let i = 0; i < 8; i++) { const x = -720 + (i % 4) * 105, z = -240 + Math.floor(i / 4) * 130; add('box', [x, 9, z], [70, 18, 90], 0x8a93a3); add('cyl', [x, 18, z], [70, 90, 30], 0x6b7486, [Math.PI / 2, 0, 0]); add('glow', [x, 8, z + 45.6], [42, 13, 0.6], 0xffd9a0); }
	// market: striped canopies on a plaza
	parts.push('market');
	add('box', [0, 0.15, 520], [260, 0.3, 160], 0x5b5468);
	for (let i = 0; i < 36; i++) { const x = -110 + (i % 9) * 27, z = 465 + Math.floor(i / 9) * 36; add('box', [x, 1.6, z], [10, 3.2, 6], 0x8d7458); add('box', [x, 4, z], [13, 0.5, 9], [0xc4553b, 0x2e8f8a, 0xd9a23c, 0x7b5bb8][i % 4], [0.12, 0, 0]); }
	// fuel farm
	parts.push('fuel');
	for (let i = 0; i < 9; i++) { const x = 560 + (i % 3) * 62, z = -420 + Math.floor(i / 3) * 62; add('ball', [x, 24, z], [44, 44, 44], i % 4 ? 0xdfe3e8 : 0xd9a23c); for (const [dx, dz] of [[-12, -12], [12, -12], [-12, 12], [12, 12]]) add('cyl', [x + dx, 6, z + dz], [2.5, 14, 2.5], 0x4a515d); }
	// skyline: stepped towers with lit floors
	parts.push('towers');
	for (let i = 0; i < 22; i++) { const a = rnd() * Math.PI * 2, d = 900 + rnd() * 700, x = Math.cos(a) * d, z = Math.sin(a) * d, h = 80 + rnd() * 320, w = 30 + rnd() * 34;
		add('box', [x, h * 0.35, z], [w, h * 0.7, w], 0x515b70); add('box', [x, h * 0.85, z], [w * 0.62, h * 0.3, w * 0.62], 0x69758c); add('cyl', [x, h + 14, z], [2, 30, 2], 0x2f3542);
		for (let f = 12; f < h * 0.68; f += 18) add('glow', [x, f, z], [w * 1.01, 1.6, w * 1.01], rnd() < 0.7 ? 0xffd9a0 : 0x6fd4ff); }
	// vertical farms: stacked green decks
	parts.push('farms');
	for (let k = 0; k < 4; k++) { const x = 420 + k * 74, z = 380; add('cyl', [x, 45, z], [10, 90, 10], 0xb9c0c9); for (let f = 0; f < 8; f++) { add('cyl', [x, 8 + f * 11, z], [46 - f, 2, 46 - f], 0xd5dae0); add('cyl', [x, 10.4 + f * 11, z], [40 - f, 3, 40 - f], 0x3f7d3a); } add('glow', [x, 95, z], [4, 4, 4], 0x9ef0d0); }
	// maglev: raised guideway and a five-car train
	for (let x = -1400; x <= 1400; x += 70) add('cyl', [x, 8, -620], [5, 16, 5], 0x6b7486);
	add('box', [0, 16.6, -620], [2800, 1.6, 9], 0x8a93a3); add('glow', [0, 17.6, -620], [2800, 0.25, 1], 0x6fd4ff);
	moving('maglev', 'box', 5, (i) => (i === 0 || i === 4 ? 0xe8eaee : 0xc4553b), (m, i, t) => put(m, i, (((t * 90 + i * 27) % 2800) + 2800) % 2800 - 1400, 21, -620, 25, 6, 7));
	// mass-driver ramp climbing east, ringed with coils
	parts.push('massdriver');
	for (let i = 0; i < 24; i++) { const x = 800 + i * 34, y = 4 + i * i * 0.42, pitch = Math.atan((i * 0.84) / 34); add('box', [x, y, 720], [36, 3, 8], 0x596273, [0, 0, pitch]); add('ring', [x, y + 6, 720], [22, 22, 22], 0x6fd4ff, [0, Math.PI / 2, 0]); add('cyl', [x, y / 2, 720], [4, y, 4], 0x424a58); }
	// solar field
	parts.push('solar');
	for (let i = 0; i < 140; i++) add('box', [-1100 + (i % 20) * 24, 3, 430 + Math.floor(i / 20) * 30], [20, 0.4, 12], 0x1c2f5c, [-0.5, 0, 0]);
	// wind array
	const turbines = Array.from({ length: 10 }, (_, i) => [-1500 + (i % 5) * 130, -1150 - Math.floor(i / 5) * 150] as const);
	for (const [x, z] of turbines) { add('cyl', [x, 55, z], [6, 110, 6], 0xe4e7ec); add('ball', [x, 110, z + 4], [9, 9, 11], 0xc9ced6); }
	moving('rotors', 'box', 30, () => 0xf0f2f5, (m, i, t) => { const [x, z] = turbines[Math.floor(i / 3)], a = t * 0.9 + (i % 3) * 2.0944 + Math.floor(i / 3); put(m, i, x - Math.sin(a) * 26, 110 + Math.cos(a) * 26, z + 10, 3.2, 52, 0.8, 0, 0, a); });
	if (o.coastal) { // desalination towers and ocean platforms off the eastern shore
		parts.push('desal', 'platforms');
		for (let i = 0; i < 3; i++) { const x = 1500 + i * 90; add('cyl', [x, 32, -150], [34, 64, 34], 0xc7ccd4); add('cyl', [x, 68, -150], [44, 8, 44], 0x2e8f8a); add('glow', [x, 74, -150], [6, 3, 6], 0x9ef0d0); }
		for (let i = 0; i < 3; i++) { const x = 2000 + i * 240, z = 200 + i * 130; add('cyl', [x, 14, z], [90, 5, 90], 0x6b7486); for (const [dx, dz] of [[-30, -30], [30, -30], [-30, 30], [30, 30]]) add('cyl', [x + dx, 6, z + dz], [7, 14, 7], 0x3a414c); add('box', [x, 24, z], [34, 16, 34], 0xd9a23c); add('glow', [x, 34, z], [3, 3, 3], 0xff5a48); }
	}
	// holo billboards
	parts.push('billboards');
	for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + 0.3, x = Math.cos(a) * 470, z = Math.sin(a) * 470; add('cyl', [x, 9, z], [1.6, 18, 1.6], 0x3a414c); add('glow', [x, 25, z], [26, 14, 0.5], [0xff7a90, 0x5ee6c8, 0xb49aff, 0xffd98a][i % 4], [0, -a + Math.PI / 2, 0]); add('glow', [x, 25, z], [20, 2, 0.8], 0xffffff, [0, -a + Math.PI / 2, 0]); }
	// ring road and ground vehicles
	for (let i = 0; i < 96; i++) { const a = (i / 96) * Math.PI * 2; add('box', [Math.cos(a) * 420, 0.1, Math.sin(a) * 420], [14, 0.2, 29], 0x2c2f38, [0, -a, 0]); }
	moving('vehicles', 'box', 48, (i) => [0xe8eaee, 0xd9a23c, 0x2e8f8a, 0xc4553b][i % 4], (m, i, t) => { const dir = i % 2 ? 1 : -1, r = 420 + dir * 4, a = i * 0.71 + (dir * t * (11 + (i % 5))) / r; put(m, i, Math.cos(a) * r, 1.6, Math.sin(a) * r, 4, 2.4, 7.5, 0, -a, 0); });
	// crowd: people stream along the market aisles, each on their own lane and pace
	moving('crowd', 'box', 220, (i) => [0xc96a2b, 0x2e6f8e, 0x8d5a9c, 0x4f9a48, 0xd9d3c4][i % 5], (m, i, t) => { const lane = i % 6, dir = lane % 2 ? 1 : -1, x = ((((i * 37.3 + dir * t * (1 + (i % 7) * 0.12)) % 250) + 250) % 250) - 125, z = 447 + lane * 29 + ((i * 13) % 9) - 4; put(m, i, x, 1.2 + Math.abs(Math.sin(t * 6 + i)) * 0.08, z, 0.55, 1.75, 0.4); });
	// drone lanes: two stacked rings of couriers
	moving('drones', 'glow', 60, (i) => (i % 2 ? 0x6fd4ff : 0xffc76a), (m, i, t) => { const lane = i % 2, r = lane ? 260 : 610, a = (i / 30) * Math.PI * 2 + (lane ? 1 : -1) * t * (18 / r); put(m, i, Math.cos(a) * r, 70 + lane * 40 + Math.sin(t * 2 + i) * 1.5, Math.sin(a) * r, 2.2, 0.7, 2.2, 0, -a, 0); });
	// airships
	moving('airships', 'ball', 3, (i) => [0xe6e2d8, 0xc4553b, 0x2e8f8a][i], (m, i, t) => { const r = 780 + i * 190, a = i * 2.1 + t * (7 / r); put(m, i, Math.cos(a) * r, 260 + i * 70, Math.sin(a) * r, 26, 24, 92, 0, -a, 0); });
	if (o.tether) { // the lift tether: anchor platform, ribbon to 20 km and climber pods
		add('cyl', [-1900, 12, 1200], [220, 24, 220], 0x59616f); add('cyl', [-1900, 50, 1200], [90, 55, 90], 0x8a93a3); add('cyl', [-1900, 10_000, 1200], [3.5, 20_000, 3.5], 0x2a2f3a); for (let h = 200; h < 4000; h += 200) add('glow', [-1900, h, 1200], [6, 1.5, 6], 0xff5a48);
		for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; add('box', [-1900 + Math.cos(a) * 100, 40, 1200 + Math.sin(a) * 100], [6, 90, 6], 0x6b7486, [Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5]); }
		moving('climbers', 'cyl', 3, () => 0xf2f4f7, (m, i, t) => put(m, i, -1900, 120 + ((t * 55 + i * 2100) % 6300), 1200, 16, 34, 16));
		parts.push('tether');
	}
	for (const shape of Object.keys(fixed) as Shape[]) {
		const list = fixed[shape]; if (!list.length) continue;
		const m = make(`static-${shape}`, shape, list.length, (i) => list[i].c);
		list.forEach((it, i) => { const r = it.r ?? [0, 0, 0]; put(m, i, ...it.p, ...it.s, ...r); });
	}
	return {
		group, parts,
		update(t: number) { for (const f of movers) f(t); },
		dispose() { group.removeFromParent(); for (const m of meshes) m.dispose(); for (const g of Object.values(geo)) g.dispose(); solid.dispose(); glow.dispose(); },
	};
}
