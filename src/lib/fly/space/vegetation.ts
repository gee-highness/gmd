// src/lib/fly/space/vegetation.ts - trees, bushes and grass around you, each drawn as flat cards crossed through one another so it
// reads as solid from any side. The cards are painted here on a canvas (nothing to download). Plants are fixed to the planet: the
// same tree stands in the same place every time. Built a little each frame, then swapped in.
import * as THREE from 'three';
import { earthColour } from '../worlds/earthMap';

export interface Ground {
	/** height of the drawn ground (m) at (lat, lon) degrees, or null if not made yet */ height(lat: number, lon: number): number | null;
	/** false where nothing grows: water, a roof, a pad */ open(lat: number, lon: number): boolean;
}
export type Kind = 'broadleaf' | 'birch' | 'blossom' | 'conifer' | 'cypress' | 'palm' | 'acacia' | 'cactus' | 'bush' | 'berry' | 'fern' | 'deadbush' | 'turf' | 'grass' | 'tallgrass' | 'drygrass' | 'flower' | 'daisy';
const M_PER_DEG = 6371000 * Math.PI / 180;
const hash = (a: number, b: number, c: number) => { const x = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453; return x - Math.floor(x); };

/** How much of a forest the satellite picture shows there (0..1): woodland is the deep, dull green of the land. */
export function forestness(rgb: [number, number, number] | null): number {
	if (!rgb) return 0;
	const [r, g, b] = rgb, ramp = (x: number) => Math.min(1, Math.max(0, x));
	return ramp((g - r * 1.02) / 6) * ramp((g - b * 1.05) / 6) * ramp((88 - (0.3 * r + 0.59 * g + 0.11 * b)) / 22);
}

/** How thickly things grow at a place (0..1 each), from latitude, height and large patches of wood and meadow. */
export function cover(lat: number, lon: number, height: number, forest = forestness(earthColour(lat, lon))): { tree: number; bush: number; grass: number; kind: Kind; forest: number } {
	const a = Math.abs(lat), patch = hash(Math.floor(lat * 120), Math.floor(lon * 120), 3) * 0.4 + hash(Math.floor(lat * 25), Math.floor(lon * 25), 5) * 0.6;
	const desert = Math.max(0, 1 - Math.abs(a - 24) / 9), cold = Math.min(1, Math.max(0, (a - 60) / 12)) , high = Math.min(1, Math.max(0, (height - 1800) / 700));
	const lush = (1 - desert * 0.92) * (1 - cold) * (1 - high);
	const tropic = a < 23 && desert < 0.6, kind: Kind = a > 48 || height > (tropic ? 1800 : 900) ? 'conifer' : tropic ? 'palm' : 'broadleaf'; /* the tree line climbs towards the equator */
	const wood = forest * (1 - high) * (1 - cold * 0.6); /* what the picture shows beats what the latitude suggests */
	return { tree: Math.max(lush * (patch > 0.52 ? 0.75 : 0.06), wood * 0.97), bush: Math.max((1 - cold) * (1 - high * 0.7) * (desert > 0.5 ? 0.06 : 0.14), wood * 0.35), grass: Math.max(Math.min(1, lush * 1.15) + desert * 0.05, wood * 0.9), kind, forest: wood };
}

/** Which plant of a ring stands here: `r` and `s` are two random numbers, `wood` the place's usual tree. */
export function species(what: 'tree' | 'bush' | 'grass', wood: Kind, lat: number, r: number, s: number, forest = 0): Kind {
	const a = Math.abs(lat), dry = forest > 0.35 ? 0 : Math.max(0, 1 - Math.abs(a - 24) / 9);
	if (what === 'tree') {
		if (dry > 0.5) return r < 0.6 ? 'acacia' : r < 0.85 ? 'cactus' : 'palm';
		if (wood === 'conifer') return r < 0.65 ? 'conifer' : r < 0.82 ? 'cypress' : 'birch';
		if (wood === 'palm') return forest > 0.35 ? (r < 0.8 ? 'broadleaf' : 'palm') /* rainforest: a closed roof of broad crowns */ : r < 0.55 ? 'palm' : r < 0.85 ? 'broadleaf' : 'acacia';
		return r < 0.55 ? 'broadleaf' : r < 0.72 ? 'birch' : r < 0.84 ? 'conifer' : r < 0.94 ? 'cypress' : 'blossom';
	}
	if (what === 'bush') return dry > 0.5 ? (r < 0.6 ? 'deadbush' : r < 0.8 ? 'cactus' : 'bush') : r < 0.55 ? 'bush' : r < 0.72 ? 'berry' : r < 0.94 ? 'fern' : 'deadbush';
	if (dry > 0.5) return 'drygrass';
	/* flowers and long grass come in drifts, not evenly sprinkled */
	if (s > 0.8) return r < 0.45 ? 'flower' : r < 0.75 ? 'daisy' : 'grass';
	if (s < 0.18) return r < 0.7 ? 'tallgrass' : 'drygrass';
	return r < 0.62 ? 'turf' : 'grass';
}

/* ── the pictures ──────────────────────────────────────────────────────────────────────────────────────────────────── */
function paint(kind: Kind): THREE.Texture {
	const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d')!;
	let n = 0; const seed = KINDS.indexOf(kind) + 1; const r = () => hash(++n, seed, 9);
	const leaf = (x: number, y: number, s: number, light: number, hue: number) => { g.fillStyle = `hsl(${hue + r() * 18 - 9} ${38 + r() * 20}% ${light + r() * 9}%)`; g.beginPath(); g.ellipse(x, y, s, s * 0.6, r() * Math.PI, 0, Math.PI * 2); g.fill(); };
	const trunk = (top: number, w: number) => { g.fillStyle = '#4a3524'; g.beginPath(); g.moveTo(128 - w, 256); g.lineTo(128 - w * 0.45, top); g.lineTo(128 + w * 0.45, top); g.lineTo(128 + w, 256); g.fill(); };
	const crown = (cx: number, cy: number, rx: number, ry: number, leaves: number, size: number, hue: number) => { for (let i = 0; i < leaves; i++) { const a = r() * 6.283, d = Math.sqrt(r()), x = cx + Math.cos(a) * rx * d, y = cy + Math.sin(a) * ry * d; leaf(x, y, size, 16 + (1 - (y - cy + ry) / (2 * ry)) * 22, hue); } };
	const blades = (n: number, hMin: number, hMax: number, hue: number, sat: number, light: number, wide: number) => { for (let i = 0; i < n; i++) { const x = 8 + r() * 240, h = hMin + r() * (hMax - hMin), lean = (r() - 0.5) * 80; g.strokeStyle = `hsl(${hue + r() * 28 - 14} ${sat + r() * 20}% ${light + r() * 20}%)`; g.lineWidth = wide + r() * wide; g.beginPath(); g.moveTo(x, 256); g.quadraticCurveTo(x + lean * 0.3, 256 - h * 0.6, x + lean, 256 - h); g.stroke(); } };
	const dots = (n: number, colours: string[], y0: number, y1: number, size: number) => { for (let i = 0; i < n; i++) { g.fillStyle = colours[Math.floor(r() * colours.length)]!; g.beginPath(); g.arc(30 + r() * 196, y0 + r() * (y1 - y0), size * (0.6 + r() * 0.6), 0, 6.283); g.fill(); } };
	const sticks = (n: number, y: number) => { for (let i = 0; i < n; i++) { const a = -Math.PI * (0.1 + r() * 0.8), len = 50 + r() * 90; g.strokeStyle = `hsl(28 ${18 + r() * 15}% ${24 + r() * 18}%)`; g.lineWidth = 2 + r() * 4; g.beginPath(); g.moveTo(128, y); g.quadraticCurveTo(128 + Math.cos(a) * len * 0.4, y + Math.sin(a) * len * 0.8, 128 + Math.cos(a) * len, y + Math.sin(a) * len); g.stroke(); } };
	switch (kind) {
		case 'broadleaf': trunk(130, 11); crown(128, 100, 108, 92, 1500, 7, 98); break;
		case 'blossom': trunk(130, 9); crown(128, 100, 100, 86, 900, 7, 98); dots(420, ['#f6d5df', '#f2b8cb', '#fbeaf0'], 30, 170, 4); break;
		case 'birch': trunk(90, 7); g.fillStyle = '#e8e4d8'; g.fillRect(123, 92, 10, 164); g.fillStyle = '#3a3430'; for (let y = 100; y < 250; y += 13) g.fillRect(123, y + r() * 6, 4 + r() * 6, 2); crown(128, 88, 70, 82, 750, 6, 76); break;
		case 'conifer': trunk(200, 9); for (let y = 18; y < 222; y += 3) { const w = 6 + (y - 18) * 0.38 + ((y / 3) % 6) * 2.2; for (let i = 0; i < w / 2.5; i++) leaf(128 + (r() - 0.5) * 2 * w, y + r() * 8, 6, 12 + (1 - y / 256) * 20, 128); } break;
		case 'cypress': trunk(210, 7); crown(128, 118, 38, 112, 1100, 6, 134); break;
		case 'palm': trunk(70, 8); for (let f = 0; f < 9; f++) { const a = -Math.PI * (f / 8), len = 100 + r() * 20; for (let i = 0; i < 70; i++) { const t = i / 70; leaf(128 + Math.cos(a) * len * t + (r() - 0.5) * 10, 70 + Math.sin(a) * len * t * 0.6 + t * t * 60 + (r() - 0.5) * 8, 7, 24, 92); } } break;
		case 'acacia': trunk(100, 9); sticks(9, 110); crown(128, 66, 122, 36, 900, 7, 80); break;
		case 'cactus': g.lineCap = 'round'; g.strokeStyle = '#4d7a45'; for (const [w, path] of [[34, [[128, 256], [128, 40]]], [22, [[128, 170], [72, 170], [72, 96]]], [22, [[128, 140], [186, 140], [186, 70]]]] as [number, number[][]][]) { g.lineWidth = w; g.beginPath(); g.moveTo(path[0]![0]!, path[0]![1]!); for (const q of path.slice(1)) g.lineTo(q[0]!, q[1]!); g.stroke(); } dots(5, ['#d9556b'], 36, 50, 6); break;
		case 'bush': crown(128, 180, 112, 70, 900, 8, 88); break;
		case 'berry': crown(128, 184, 100, 66, 700, 8, 100); dots(60, ['#c23b3b', '#8d2440'], 140, 235, 5); break;
		case 'fern': for (let f = 0; f < 11; f++) { const a = -Math.PI * (0.08 + 0.84 * (f / 10)), len = 110 + r() * 40; for (let i = 0; i < 40; i++) { const t = i / 40; leaf(128 + Math.cos(a) * len * t, 250 + Math.sin(a) * len * t * 1.3 + t * t * 70, 10 * (1 - t * 0.7), 24, 104); } } break;
		case 'deadbush': sticks(26, 254); break;
		case 'turf': blades(620, 40, 120, 92, 42, 22, 3); break;
		case 'grass': blades(300, 90, 210, 88, 40, 22, 3); break;
		case 'tallgrass': blades(150, 140, 250, 74, 38, 28, 2.5); dots(40, ['#c9b56a'], 20, 110, 3.5); break;
		case 'drygrass': blades(170, 60, 180, 44, 34, 36, 2); break;
		case 'flower': blades(150, 70, 190, 90, 40, 22, 2.5); dots(26, ['#f2c94c', '#c9a0f0', '#ef7d7d'], 60, 170, 8); break;
		case 'daisy': blades(150, 60, 160, 92, 40, 24, 2.5); for (let i = 0; i < 20; i++) { const x = 30 + r() * 196, y = 90 + r() * 100; g.fillStyle = '#f6f3ea'; g.beginPath(); g.arc(x, y, 7, 0, 6.283); g.fill(); g.fillStyle = '#e8b923'; g.beginPath(); g.arc(x, y, 3, 0, 6.283); g.fill(); } break;
	}
	const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
/** `n` cards one metre tall and wide, fanned round the middle, standing on y = 0; lit as if facing up, so no side goes black. `lean` splays
 * their tops outwards (a tuft, not a cross, from above); `cap` adds a level card through a crown, [height, bottom and top of the picture]. */
function cards(n: number, lean = 0, cap?: [number, number, number]): THREE.BufferGeometry {
	const pos: number[] = [], uv: number[] = [], nor: number[] = [], idx: number[] = [];
	for (let k = 0; k < n; k++) {
		const a = (k / n) * Math.PI, x = Math.cos(a) / 2, z = Math.sin(a) / 2, o = k * 4;
		const out = lean * (k % 2 ? -1 : 1), ox = -Math.sin(a) * out, oz = Math.cos(a) * out;
		pos.push(-x, 0, -z, x, 0, z, x + ox, 1, z + oz, -x + ox, 1, -z + oz); uv.push(0, 0, 1, 0, 1, 1, 0, 1); for (let i = 0; i < 4; i++) nor.push(0, 1, 0); idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
	}
	if (cap) {
		const [y, v0, v1] = cap, o = n * 4;
		pos.push(-0.42, y, -0.42, 0.42, y, -0.42, 0.42, y, 0.42, -0.42, y, 0.42); uv.push(0.08, v0, 0.92, v0, 0.92, v1, 0.08, v1); for (let i = 0; i < 4; i++) nor.push(0, 1, 0); idx.push(o, o + 2, o + 1, o, o + 3, o + 2);
	}
	const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}

const tree = (h: number, w: number) => ({ h, w, cards: 3 }), low_ = (h: number, w: number) => ({ h, w, cards: 3 });
/** how far the ground plants splay, and where the leafy ones have their crown: [height up the plant, bottom and top of it in the picture] */
const LEAN: Partial<Record<Kind, number>> = { turf: 0.5, grass: 0.4, tallgrass: 0.25, drygrass: 0.4, flower: 0.3, daisy: 0.4, fern: 0.35 };
const CAP: Partial<Record<Kind, [number, number, number]>> = { broadleaf: [0.6, 0.27, 0.95], blossom: [0.6, 0.27, 0.95], birch: [0.66, 0.35, 0.98], acacia: [0.74, 0.62, 0.9], bush: [0.45, 0.04, 0.56], berry: [0.45, 0.04, 0.52] };
const SHAPE: Record<Kind, { h: number; w: number; cards: number }> = { broadleaf: tree(11, 9), birch: tree(10, 5), blossom: tree(6, 6), conifer: tree(14, 6), cypress: tree(12, 4), palm: tree(10, 8), acacia: tree(7, 11), cactus: tree(4, 2.6), bush: tree(1.6, 2.4), berry: tree(1.3, 1.8), fern: tree(0.9, 1.6), deadbush: tree(1, 1.4), turf: low_(0.32, 1.5), grass: low_(0.6, 1.3), tallgrass: low_(1.05, 1.2), drygrass: low_(0.5, 1), flower: low_(0.55, 1.1), daisy: low_(0.4, 1) };
const KINDS = Object.keys(SHAPE) as Kind[];
interface Ring { what: 'tree' | 'bush' | 'grass'; far?: boolean; /** closed canopy: only where the picture shows forest */ woods?: boolean; cell: number; radius: number; upTo: number }

/** How much of the plant cover is drawn (0…1): the quality governor lowers it when frames run slow. */
let budget = 0.5;
export const setPlantBudget = (b: number) => { budget = Math.max(0, Math.min(1, b)); };
export const plantBudget = () => budget;
export function createVegetation(low = false) {
	const group = new THREE.Group(); group.name = 'vegetation';
	const wind = { uWindT: { value: 0 }, uWind: { value: 0.4 } };
	const rings: Ring[] = [{ what: 'tree', cell: low ? 26 : 17, radius: low ? 500 : 900, upTo: 700 }, { what: 'tree', woods: true, cell: low ? 8 : 5.6, radius: low ? 200 : 360, upTo: 700 }, { what: 'tree', woods: true, far: true, cell: low ? 40 : 30, radius: low ? 900 : 1500, upTo: 1200 }, { what: 'bush', cell: low ? 14 : 9, radius: low ? 140 : 240, upTo: 200 }, { what: 'grass', cell: low ? 1.9 : 1.05, radius: low ? 30 : 48, upTo: 60 }, { what: 'grass', far: true, cell: low ? 4.4 : 2.7, radius: low ? 80 : 150, upTo: 60 }];
	const meshes = new Map<Kind, THREE.InstancedMesh>(), geos: THREE.BufferGeometry[] = [];
	for (const kind of KINDS) {
		const geo = cards(SHAPE[kind].cards, LEAN[kind], CAP[kind]); geos.push(geo);
		const mat = new THREE.MeshBasicMaterial({ map: paint(kind), alphaTest: 0.45, side: THREE.DoubleSide }) /* lit by hand in update: the ground's light is in its own shader, not in the scene's lamps */;
		mat.onBeforeCompile = (s) => { Object.assign(s.uniforms, wind); s.vertexShader = 'uniform float uWindT, uWind;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\n float sway = sin(uWindT * 1.8 + instanceMatrix[3].x * 0.21 + instanceMatrix[3].z * 0.17) * uWind * position.y * position.y * 0.09; transformed.x += sway; transformed.z += sway * 0.5;\n#endif'); };
		const max = kind === 'turf' || kind === 'grass' ? (low ? 2000 : 7000) : SHAPE[kind].h < 1.2 ? (low ? 700 : 2200) : SHAPE[kind].h < 2 ? 900 : (low ? 6000 : 24000); /* a forest is tens of thousands of trees; unused room costs only memory */
		const m = new THREE.InstancedMesh(geo, mat, max); m.count = 0; m.frustumCulled = false; m.name = `veg-${kind}`; meshes.set(kind, m); group.add(m);
	}
	const built = new Map<Ring, { at: [number, number]; anchor: string; list: Map<Kind, THREE.Matrix4[]> }>();
	let job: { ring: Ring; at: [number, number]; anchor: string; list: Map<Kind, THREE.Matrix4[]>; i: number; n: number; base: [number, number] } | null = null;
	let busy = true; /* until the first round is set out */
	const dummy = new THREE.Object3D(), p = new THREE.Vector3();
	let applied = budget;
	const apply = () => {
		applied = budget;
		for (const kind of KINDS) { const m = meshes.get(kind)!; let n = 0; for (const [, b] of [...built].sort((x, y) => x[0].radius - y[0].radius)) /* if room runs out it is the far ones that go */ for (const mx of b.list.get(kind) ?? []) if (n < Math.floor(m.instanceMatrix.count * budget)) m.setMatrixAt(n++, mx); m.count = n; m.instanceMatrix.needsUpdate = true; }
	};
	return {
		group,
		/** plants round you still being set out */
		get busy() { return busy; },
		get count() { let n = 0; for (const m of meshes.values()) n += m.count; return n; },
		/**
		 * `lat`, `lon` under the camera (degrees), `agl` its height; `toLocal` puts a ground point into the local frame, `anchor` names that
		 * frame (it changes when the frame moves); `windSpeed` m/s; `light` 0..1.
		 */
		update(g: Ground, lat: number, lon: number, agl: number, toLocal: (la: number, lo: number, h: number, out: THREE.Vector3) => THREE.Vector3, anchor: string, windSpeed: number, seconds: number, light: number, keep: [number, number]) {
			/* the low plants are kept as deep as the sward they grow from, or the near carpet shows as a bright disc */
			for (const [kind, m] of meshes) (m.material as THREE.MeshBasicMaterial).color.setScalar((0.12 + 1.25 * light) * (SHAPE[kind].h < 1.2 ? 0.68 : 1));
			wind.uWindT.value = seconds % 3600; wind.uWind.value = 0.2 + Math.min(1.4, windSpeed / 10);
			const kx = Math.max(0.05, Math.cos((lat * Math.PI) / 180));
			let changed = false;
			for (const [ring, b] of built) if (b.anchor !== anchor || agl > ring.upTo * 1.2) { built.delete(ring); changed = true; }
			if (job && job.anchor !== anchor) job = null;
			if (!job) {
				const due = rings.find((r) => { if (agl > r.upTo) return false; const b = built.get(r); return !b || Math.hypot((lat - b.at[0]) * M_PER_DEG, (lon - b.at[1]) * M_PER_DEG * kx) > r.radius * 0.2; });
				if (due) {
					const stepLat = due.cell / M_PER_DEG, stepLon = stepLat / Math.max(0.05, Math.cos((Math.round(lat) * Math.PI) / 180)), half = Math.ceil(due.radius / due.cell);
					job = { ring: due, at: [lat, lon], anchor, list: new Map(), i: 0, n: half * 2 + 1, base: [Math.round(lat / stepLat) - half, Math.round(lon / stepLon) - half] };
				}
			}
			if (job) {
				const { ring } = job, stepLat = ring.cell / M_PER_DEG, stepLon = stepLat / Math.max(0.05, Math.cos((Math.round(job.at[0]) * Math.PI) / 180));
				const until = performance.now() + 2.5; /* a little each frame */
				while (job.i < job.n * job.n && performance.now() < until) {
					const gi = job.base[0] + (job.i % job.n), gj = job.base[1] + Math.floor(job.i / job.n); job.i++;
					const la = (gi + hash(gi, gj, 1) * 0.9) * stepLat, lo = (gj + hash(gi, gj, 2) * 0.9) * stepLon;
					const dist = Math.hypot((la - job.at[0]) * M_PER_DEG, (lo - job.at[1]) * M_PER_DEG * kx); if (dist > ring.radius || (ring.far && dist < (ring.woods ? (low ? 180 : 310) : low ? 26 : 44))) continue; /* the near carpet has that */
					const h = g.height(la, lo); if (h === null) continue;
					const c = cover(la, lo, h), dens = ring.woods ? (c.forest > 0.35 ? Math.min(1, c.forest * 1.8) : 0) : ring.what === 'tree' && c.forest > 0.35 ? 0 /* the woods rings have it */ : c[ring.what], /* forest is forest: no thin patches in it */ roll = hash(gi, gj, 4); if (roll >= dens || !g.open(la, lo)) continue;
					if (ring.what !== 'grass' && Math.hypot((la - keep[0]) * M_PER_DEG, (lo - keep[1]) * M_PER_DEG * kx) < (ring.what === 'tree' ? 28 : 12)) continue; /* not through the ship */
					const kind = species(ring.what, c.kind, la, hash(gi, gj, 6), hash(Math.floor(gi / 7), Math.floor(gj / 7), 11), c.forest);
					const s = 0.65 + hash(gi, gj, 7) * 0.7, edge = Math.min(1, (ring.radius - dist) / (ring.radius * 0.2)); /* shrink away at the rim: no popping line */
					toLocal(la, lo, h, p); dummy.position.copy(p); dummy.position.y -= 0.05; dummy.rotation.set(0, hash(gi, gj, 8) * Math.PI, 0); const wide = ring.woods ? (ring.far ? 3.8 : 1.75) : ring.far ? 1.5 : 1; /* far off, one broad crown stands for a clump */ dummy.scale.set(SHAPE[kind].w * s * edge * wide, SHAPE[kind].h * s * edge, SHAPE[kind].w * s * edge * wide); dummy.updateMatrix();
					let list = job.list.get(kind); if (!list) job.list.set(kind, (list = [])); list.push(dummy.matrix.clone());
				}
				if (job.i >= job.n * job.n) { built.set(ring, { at: job.at, anchor: job.anchor, list: job.list }); job = null; changed = true; }
			}
			if (changed || Math.abs(applied - budget) > 0.03) apply();
			busy = !!job || rings.some((r) => agl <= r.upTo && !built.has(r));
		},
		dispose() { for (const m of meshes.values()) { (m.material as THREE.MeshBasicMaterial).map?.dispose(); (m.material as THREE.Material).dispose(); m.dispose(); } geos.forEach((x) => x.dispose()); },
	};
}
