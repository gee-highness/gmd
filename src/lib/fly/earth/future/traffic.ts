// src/lib/fly/earth/future/traffic.ts
// Flying cars for 2185, built to cost almost nothing: ONE instanced mesh, ~100 triangles per car, no per-car CPU work. Each car's position is
// computed in the vertex shader from its lane (see lanes.ts, which holds the same maths and the tests), so the CPU only sets a handful of
// uniforms per frame. The number drawn scales with how built-up the ground below is, and nothing is drawn above 1.4 km or over open land.

import * as THREE from 'three';
import { type CarSpec, carOffset, LANE_M, PERIOD_M, RANGE_M, makeCars } from './lanes';

export interface TrafficOptions { count: number; seed?: number }

function carGeometry(): THREE.BufferGeometry {
	const pos: number[] = [], col: number[] = [], mask: number[] = [], idx: number[] = [];
	/** An axis-aligned box centred at (cx, cy, cz), x forward. `glow` parts take the car's own tint at run time. */
	const box = (w: number, h: number, d: number, cx: number, cy: number, cz: number, c: [number, number, number], glow = 0) => {
		const x0 = cx - w / 2, x1 = cx + w / 2, y0 = cy - h / 2, y1 = cy + h / 2, z0 = cz - d / 2, z1 = cz + d / 2;
		const faces: { v: number[][]; shade: number }[] = [
			{ v: [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], shade: 1 }, // top
			{ v: [[x0, y0, z1], [x1, y0, z1], [x1, y0, z0], [x0, y0, z0]], shade: 0.45 }, // bottom
			{ v: [[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]], shade: 0.8 }, // front
			{ v: [[x0, y0, z1], [x0, y0, z0], [x0, y1, z0], [x0, y1, z1]], shade: 0.7 }, // back
			{ v: [[x1, y0, z1], [x0, y0, z1], [x0, y1, z1], [x1, y1, z1]], shade: 0.6 }, // right
			{ v: [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], shade: 0.6 }, // left
		];
		for (const f of faces) {
			const b = pos.length / 3;
			for (const p of f.v) { pos.push(p[0], p[1], p[2]); col.push(c[0] * f.shade, c[1] * f.shade, c[2] * f.shade); mask.push(glow); }
			idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
		}
	};
	box(4.0, 0.8, 1.7, 0, 0, 0, [0.2, 0.21, 0.25]);          // hull
	box(1.9, 0.5, 1.4, -0.3, 0.62, 0, [0.05, 0.1, 0.2]);     // canopy
	box(3.4, 0.1, 1.5, 0, -0.45, 0, [1, 1, 1], 1);           // underglow (takes the tint)
	box(0.12, 0.18, 1.3, 2.0, 0.05, 0, [3, 3, 2.8]);         // headlight bar
	box(0.12, 0.16, 1.4, -2.0, 0.1, 0, [2.2, 0.12, 0.1]);    // tail light bar
	box(1.2, 0.08, 0.3, -0.2, 0.95, 0, [1, 1, 1], 1);        // roof strip (takes the tint)
	box(16, 0.1, 0.1, -10, 0.05, 0.7, [1, 1, 1], 1);         // light trails: a streak behind each car, so lanes read from far away
	box(16, 0.1, 0.1, -10, 0.05, -0.7, [1, 1, 1], 1);
	const g = new THREE.BufferGeometry();
	g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
	g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
	g.setAttribute('gMask', new THREE.Float32BufferAttribute(mask, 1));
	g.setIndex(idx);
	return g;
}

const TINTS = [[0.1, 0.9, 1], [1, 0.1, 0.75], [1, 0.75, 0.1], [0.3, 1, 0.4], [0.6, 0.3, 1], [1, 0.3, 0.2]];

export class SkyTraffic {
	readonly mesh: THREE.InstancedMesh;
	private uniforms = {
		uTime: { value: 0 }, uShipG: { value: new THREE.Vector2() }, uShip: { value: new THREE.Vector3() }, uGroundY: { value: 0 }, uRange: { value: RANGE_M },
	};
	private cars: CarSpec[] = [];
	private shipG = new THREE.Vector2(); private tNow = 0; private groundY = 0; private shipL = new THREE.Vector3(); private nVis = 0;
	private lat0 = 0; private kx = 111320; private ready = false;
	readonly count: number;

	constructor(opts: TrafficOptions) {
		let s = (opts.seed ?? 2185) >>> 0; const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
		const cars = makeCars(opts.count, rnd);
		this.cars = cars;
		const geo = carGeometry();
		const lane = new Float32Array(cars.length * 4), misc = new Float32Array(cars.length * 2), tint = new Float32Array(cars.length * 3);
		cars.forEach((c, i) => {
			lane.set([c.axis, c.laneOffset, c.phase, c.speed], i * 4);
			misc.set([c.height, c.bob], i * 2);
			const t = TINTS[Math.floor(c.hue * TINTS.length) % TINTS.length]; tint.set(t, i * 3);
		});
		geo.setAttribute('aLane', new THREE.InstancedBufferAttribute(lane, 4));
		geo.setAttribute('aMisc', new THREE.InstancedBufferAttribute(misc, 2));
		geo.setAttribute('aTint', new THREE.InstancedBufferAttribute(tint, 3));
		const mat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: true });
		const u = this.uniforms;
		mat.onBeforeCompile = (sh) => {
			Object.assign(sh.uniforms, u);
			sh.vertexShader = sh.vertexShader
				.replace('#include <common>', `#include <common>
attribute vec4 aLane; attribute vec2 aMisc; attribute vec3 aTint; attribute float gMask;
uniform float uTime; uniform vec2 uShipG; uniform vec3 uShip; uniform float uGroundY; uniform float uRange;`)
				.replace('#include <color_vertex>', '#include <color_vertex>\nvColor = mix(vColor, aTint * 2.6, gMask);')
				.replace('#include <begin_vertex>', `#include <begin_vertex>
{
	float R = uRange;
	bool ew = aLane.x < 0.5;
	float gA = ew ? uShipG.x : uShipG.y, gC = ew ? uShipG.y : uShipG.x;
	float along = mod(aLane.z + aLane.w * uTime - gA + R, 2.0 * R) - R;
	float cross_ = mod(aLane.y - gC + R, 2.0 * R) - R;
	float edge = max(abs(along), abs(cross_)) / R;
	float fade = edge >= 1.0 ? 0.0 : edge <= 0.8 ? 1.0 : (1.0 - edge) / 0.2;
	vec2 dir = ew ? vec2(sign(aLane.w), 0.0) : vec2(0.0, -sign(aLane.w));
	vec3 p = transformed * (fade * 1.7);
	vec3 r = vec3(dir.x * p.x - dir.y * p.z, p.y, dir.y * p.x + dir.x * p.z);
	vec2 off = ew ? vec2(along, -cross_) : vec2(cross_, -along);
	transformed = r + vec3(uShip.x + off.x, uGroundY + aMisc.x + 0.7 * sin(uTime * 0.7 + aMisc.y * 6.2831), uShip.z + off.y);
}`);
		};
		mat.customProgramCacheKey = () => 'skytraffic-v1';
		this.mesh = new THREE.InstancedMesh(geo, mat, cars.length);
		const I = new THREE.Matrix4();
		for (let i = 0; i < cars.length; i++) this.mesh.setMatrixAt(i, I); // InstancedMesh starts all-zero (degenerate); the shader places every car, so these stay identity
		this.mesh.frustumCulled = false; // positions are computed in the shader, the instance matrices are all identity
		this.mesh.visible = false;
		this.count = cars.length;
	}

	/**
	 * Per frame. `density` 0…1 is how built-up the ground below is; `agl` is the ship's height above ground (m). Positions are in the render frame.
	 */
	update(t: number, shipLocal: THREE.Vector3, groundLocalY: number, latDeg: number, lonDeg: number, agl: number, density: number) {
		if (!this.ready || Math.abs(latDeg - this.lat0) > 3) { this.lat0 = latDeg; this.kx = 111320 * Math.cos((latDeg * Math.PI) / 180); this.ready = true; }
		const n = agl > 1400 || density < 0.05 ? 0 : Math.max(1, Math.round(this.count * Math.min(1, density)));
		this.mesh.count = n; this.mesh.visible = n > 0;
		if (n === 0) return;
		const E = (((lonDeg * this.kx) % PERIOD_M) + PERIOD_M) % PERIOD_M, N = (((latDeg * 110574) % PERIOD_M) + PERIOD_M) % PERIOD_M;
		this.tNow = t; this.nVis = n; this.shipG.set(E, N); this.groundY = groundLocalY; this.shipL.copy(shipLocal);
		this.uniforms.uTime.value = t; this.uniforms.uShipG.value.set(E, N); this.uniforms.uShip.value.copy(shipLocal); this.uniforms.uGroundY.value = groundLocalY;
	}

	/**
	 * Hitbox of the cars the shader draws: the same lane maths (lanes.ts carOffset, ×1.7 body, same bob), evaluated on the CPU for the visible
	 * cars only. Returns the nearest car overlapping a sphere of `shipR` at the last `update` position, as the push-out direction (unit,
	 * render frame: x east, y up, z south) and the car's velocity (m/s, render frame), or null. A car's own size is a 3.4 m sphere (body 6.8 m long).
	 */
	collide(shipR: number): { nx: number; ny: number; nz: number; depth: number; vx: number; vz: number } | null {
		if (this.nVis === 0) return null;
		const R = shipR + 3.4;
		let best: { nx: number; ny: number; nz: number; depth: number; vx: number; vz: number } | null = null;
		for (let i = 0; i < this.nVis; i++) {
			const c = this.cars[i], o = carOffset(c.axis, c.laneOffset, c.phase, c.speed, this.tNow, this.shipG.x, this.shipG.y);
			if (o.fade < 0.5 || Math.abs(o.east) > R || Math.abs(o.north) > R) continue; // ship is at (0,0) of the offset frame
			const y = this.groundY + c.height + 0.7 * Math.sin(this.tNow * 0.7 + c.bob * 6.2831) - this.shipL.y;
			const dx = -o.east, dy = -y, dz = o.north; // ship minus car, render frame (z = south = −north)
			const d = Math.hypot(dx, dy, dz);
			if (d >= R || d < 1e-6) continue;
			if (!best || R - d > best.depth) best = { nx: dx / d, ny: dy / d, nz: dz / d, depth: R - d, vx: c.axis === 0 ? c.speed : 0, vz: c.axis === 0 ? 0 : -c.speed };
		}
		return best;
	}

	dispose() { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); this.mesh.dispose(); }
}

export { LANE_M };
