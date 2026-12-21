// src/lib/fly/space/weather.ts - the weather where you are: worked out from the place and the hour (so it is the same when you come back),
// and drawn around the camera as rain or snow, haze and lightning. No service, no data.
import * as THREE from 'three';

export type Kind = 'clear' | 'cloudy' | 'overcast' | 'rain' | 'storm' | 'snow' | 'fog';
export interface Weather { kind: Kind; /** 0 = blue sky .. 1 = solid cloud */ cover: number; /** 0..1 */ rain: number; snow: number; fog: number; /** m/s, east and north */ wind: [number, number]; temperature: number }

const hash = (a: number, b: number, c: number) => { const x = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return x - Math.floor(x); };
const smooth = (t: number) => t * t * (3 - 2 * t);
/** smooth noise over (lat, lon, time) */
function noise(x: number, y: number, z: number): number {
	const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = smooth(x - i), v = smooth(y - j), w = smooth(z - k), mix = (a: number, b: number, t: number) => a + (b - a) * t;
	const at = (dk: number) => mix(mix(hash(i, j, k + dk), hash(i + 1, j, k + dk), u), mix(hash(i, j + 1, k + dk), hash(i + 1, j + 1, k + dk), u), v);
	return mix(at(0), at(1), w);
}
const clamp = (v: number) => Math.min(1, Math.max(0, v));

/** `lat`, `lon` degrees; `hours` since any fixed moment; `height` of the ground there, m. Fronts are a few hundred km across and pass in hours. */
export function weatherAt(lat: number, lon: number, hours: number, height = 0): Weather {
	const a = Math.abs(lat);
	const dry = Math.max(0, 1 - Math.abs(a - 24) / 12) * 0.35; /* the desert belts */
	const wet = Math.max(0, 1 - a / 14) * 0.15 + Math.max(0, 1 - Math.abs(a - 52) / 18) * 0.12;
	const front = noise(lat / 4 + hours * 0.07, lon / 5 + hours * 0.11, hours / 9);
	const cover = clamp((front - 0.5) * 2.2 + 0.5 + wet - dry);
	const temperature = 30 - a * 0.55 - Math.max(0, height) * 0.0065 - cover * 4;
	const falling = clamp((cover - 0.68) / 0.32) * (noise(lat * 1.5, lon * 1.5 + hours * 0.5, hours / 2) * 0.8 + 0.4);
	const rain = temperature > 1 ? clamp(falling) : 0, snow = temperature > 1 ? 0 : clamp(falling);
	const fog = clamp((noise(lat * 2 + 9, lon * 2, hours / 4) - 0.72) * 4) * (rain || snow ? 0.4 : 1);
	const wind: [number, number] = [(noise(lat / 8, lon / 8, hours / 12) - 0.35) * 22 * (1 + falling), (noise(lat / 8 + 5, lon / 8, hours / 12) - 0.5) * 14];
	const kind: Kind = snow > 0.05 ? 'snow' : rain > 0.6 ? 'storm' : rain > 0.05 ? 'rain' : fog > 0.4 ? 'fog' : cover > 0.75 ? 'overcast' : cover > 0.35 ? 'cloudy' : 'clear';
	return { kind, cover, rain, snow, fog, wind, temperature };
}
export const describe = (w: Weather): string => `${{ clear: 'Clear sky', cloudy: 'Some cloud', overcast: 'Overcast', rain: 'Raining', storm: 'A storm', snow: 'Snowing', fog: 'Foggy' }[w.kind]}, ${Math.round(w.temperature)} degrees`;

const BOX = 60, TALL = 40;
/** Rain streaks, snow flakes and lightning in a box that follows the camera (local frame: x east, y up, z south). */
export function createPrecipitation(low = false) {
	const group = new THREE.Group(); group.name = 'weather';
	const drops = low ? 1500 : 4000, seeds = new Float32Array(drops * 6), ends = new Float32Array(drops * 2);
	for (let i = 0; i < drops; i++) { const x = (hash(i, 1, 0) - 0.5) * BOX, y = hash(i, 2, 0) * TALL, z = (hash(i, 3, 0) - 0.5) * BOX; seeds.set([x, y, z, x, y, z], i * 6); ends.set([0, 1], i * 2); }
	const uniforms = { uTime: { value: 0 }, uFall: { value: 14 }, uLen: { value: 0.9 }, uWind: { value: new THREE.Vector2() }, uAlpha: { value: 0 }, uColour: { value: new THREE.Color() }, uSway: { value: 0 } };
	const vertex = `
#include <common>
#include <logdepthbuf_pars_vertex>
uniform float uTime, uFall, uLen, uSway; uniform vec2 uWind; attribute float end; varying float vFade;
void main() {
	vec3 p = position; float h = mod(p.y - uTime * uFall, ${TALL.toFixed(1)});
	p.xz = mod(p.xz + uWind * uTime + uSway * vec2(sin(uTime * 1.7 + p.y), cos(uTime * 1.3 + p.x)) + ${(BOX / 2).toFixed(1)}, ${BOX.toFixed(1)}) - ${(BOX / 2).toFixed(1)};
	p.y = h - ${(TALL / 2).toFixed(1)} + end * uLen; p.xz += uWind * end * uLen / max(uFall, 1.0);
	vec4 mv = modelViewMatrix * vec4(p, 1.0); vFade = smoothstep(${(BOX / 2).toFixed(1)}, 8.0, length(mv.xyz)) * smoothstep(0.6, 2.5, length(mv.xyz));
	gl_Position = projectionMatrix * mv;
	#include <logdepthbuf_vertex>
}`;
	const fragment = `
#include <logdepthbuf_pars_fragment>
uniform float uAlpha; uniform vec3 uColour; varying float vFade;
void main() {
	#include <logdepthbuf_fragment>
	gl_FragColor = vec4(uColour, uAlpha * vFade);
	#include <colorspace_fragment>
}`;
	const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(seeds, 3)); geo.setAttribute('end', new THREE.BufferAttribute(ends, 1));
	const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: vertex, fragmentShader: fragment, transparent: true, depthWrite: false });
	const lines = new THREE.LineSegments(geo, mat); lines.frustumCulled = false; lines.renderOrder = 3;
	const flash = new THREE.HemisphereLight(0xdfe8ff, 0x8090b0, 0);
	group.add(lines, flash);
	let next = 0, lit = 0;
	return {
		group,
		/** `cam` the camera in the local frame; `agl` its height over the ground: nothing falls above the clouds. */
		update(w: Weather, cam: THREE.Vector3, agl: number, daylight: number, seconds: number) {
			const under = clamp((3000 - agl) / 600), amount = Math.max(w.rain, w.snow) * under, snow = w.snow > 0;
			group.visible = amount > 0.02;
			if (!group.visible) { flash.intensity = 0; return; }
			group.position.copy(cam);
			geo.setDrawRange(0, Math.round(drops * Math.min(1, 0.25 + amount)) * 2);
			uniforms.uTime.value = seconds % 3600; uniforms.uFall.value = snow ? 1.3 : 16; uniforms.uLen.value = snow ? 0.07 : 0.8; uniforms.uSway.value = snow ? 0.8 : 0;
			uniforms.uWind.value.set(w.wind[0], -w.wind[1]); uniforms.uAlpha.value = (snow ? 0.9 : 0.4) * Math.min(1, amount * 1.6);
			uniforms.uColour.value.setScalar(0.08 + 0.75 * daylight);
			if (w.kind === 'storm' && seconds > next) { next = seconds + 5 + hash(Math.floor(seconds), 4, 1) * 14; lit = seconds; }
			const since = seconds - lit; flash.intensity = w.kind === 'storm' && since < 0.35 ? 3 * Math.abs(Math.sin(since * 30)) * under : 0;
		},
		dispose() { geo.dispose(); mat.dispose(); },
	};
}
