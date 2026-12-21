// A cloud layer over the Earth: one curved sheet that follows the camera, with the cloud shapes worked out in the shader
// from the real position over the planet (so they stay put as you fly past them). One draw call.
import * as THREE from 'three';
import { ecefToGeodetic, type Vec3 } from './geo';

export const CLOUD_ALT = 3200;
const EARTH_R = 6371000, REACH = 350000, FADE_ALT = 90000;

/** A flat disc of rings (denser near the middle) in x/z, centred on 0: positions and triangles. */
export function cloudDisc(rings: number, segments: number, reach = REACH) {
	const pos = new Float32Array((rings + 1) * (segments + 1) * 3), idx: number[] = [];
	for (let r = 0; r <= rings; r++) for (let s = 0; s <= segments; s++) {
		const d = reach * (r / rings) ** 2, a = (s / segments) * Math.PI * 2, o = (r * (segments + 1) + s) * 3;
		pos[o] = Math.cos(a) * d; pos[o + 2] = Math.sin(a) * d;
	}
	for (let r = 0; r < rings; r++) for (let s = 0; s < segments; s++) { const a = r * (segments + 1) + s, b = a + segments + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
	return { pos, idx };
}

const vertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
uniform float uHeight; // of the layer above the camera
varying vec3 vRel;
void main() {
	vec3 p = position;
	float d = length(p.xz);
	p.y = uHeight - d * d / ${(2 * EARTH_R).toFixed(1)}; // the layer curves away with the planet
	vec4 world = modelMatrix * vec4(p, 1.0);
	vRel = world.xyz - cameraPosition;
	gl_Position = projectionMatrix * viewMatrix * world;
	#include <logdepthbuf_vertex>
}`;

const fragment = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uCam; uniform mat3 uBasis; uniform float uTime, uSun, uFade; uniform float uCover, uStorm;
varying vec3 vRel;
float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) {
	vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
	return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
		mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { float a = 0.5, v = 0.0; for (int i = 0; i < OCTAVES; i++) { v += a * noise(p); p = p * 2.13 + 7.1; a *= 0.5; } return v; }
void main() {
	#include <logdepthbuf_fragment>
	vec3 p = uCam + uBasis * vRel; // metres over the planet (Earth-fixed)
	vec3 drift = vec3(uTime * 12.0, 0.0, uTime * 5.0); // wind, m/s
	float weather = noise((p + drift) / 90000.0);          // fair and overcast regions
	float shape = fbm((p + drift) / 4200.0);
	float near = 1.0 - smoothstep(60000.0, 220000.0, length(vRel)); // the weather overhead, not the whole planet's
	float lean = (uCover - 0.5) * 0.55 * near;
	float cover = smoothstep(0.66 - weather * 0.3 - lean, 0.86 - weather * 0.2 - lean, shape);
	float dist = length(vRel);
	float alpha = cover * uFade * (1.0 - smoothstep(${(REACH * 0.45).toFixed(1)}, ${(REACH * 0.95).toFixed(1)}, dist)) * smoothstep(20.0, 500.0, dist);
	if (alpha < 0.01) discard;
	float day = smoothstep(-0.1, 0.25, uSun);
	float dusk = smoothstep(-0.12, 0.02, uSun) * (1.0 - smoothstep(0.02, 0.3, uSun));
	float thick = smoothstep(0.6, 0.95, shape); // thick middles are greyer
	vec3 col = mix(vec3(0.015, 0.02, 0.035), (vec3(0.86, 0.88, 0.92) - thick * 0.22) * (1.0 - uStorm * 0.6 * near), day) + dusk * vec3(0.55, 0.2, 0.04);
	gl_FragColor = vec4(col, alpha * 0.92);
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`;

export interface Clouds {
	mesh: THREE.Mesh;
	/** how much of the sky the weather here has covered, and how dark it is (0..1) */
	weather(cover: number, storm: number): void;
	/** `camLocal`/`camEcef`: the camera in the render frame and on the planet; `sun`: sine of the sun's elevation. */
	update(camLocal: THREE.Vector3, camEcef: Vec3, basis: THREE.Matrix4, sun: number, seconds: number): void;
	dispose(): void;
}

export function createClouds(low = false): Clouds {
	const disc = cloudDisc(low ? 24 : 40, low ? 48 : 96);
	const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(disc.pos, 3)); geo.setIndex(disc.idx);
	const uniforms = { uHeight: { value: CLOUD_ALT }, uCam: { value: new THREE.Vector3() }, uBasis: { value: new THREE.Matrix3() }, uTime: { value: 0 }, uSun: { value: 1 }, uFade: { value: 1 }, uCover: { value: 0.5 }, uStorm: { value: 0 } };
	const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: vertex, fragmentShader: fragment, defines: { OCTAVES: low ? 3 : 5 }, transparent: true, depthWrite: false, side: THREE.DoubleSide });
	const mesh = new THREE.Mesh(geo, mat); mesh.name = 'clouds'; mesh.frustumCulled = false; mesh.renderOrder = 2;
	return {
		mesh,
		weather(cover, storm) { uniforms.uCover.value = cover; uniforms.uStorm.value = storm; },
		update(camLocal, camEcef, basis, sun, seconds) {
			const alt = ecefToGeodetic(camEcef[0], camEcef[1], camEcef[2]).h;
			const fade = 1 - Math.min(1, Math.max(0, (alt - FADE_ALT * 0.5) / (FADE_ALT * 0.5)));
			mesh.visible = fade > 0;
			if (!mesh.visible) return;
			mesh.position.copy(camLocal);
			uniforms.uHeight.value = CLOUD_ALT - alt;
			uniforms.uCam.value.set(camEcef[0], camEcef[1], camEcef[2]);
			uniforms.uBasis.value.setFromMatrix4(basis);
			uniforms.uTime.value = seconds % 100000; uniforms.uSun.value = sun; uniforms.uFade.value = fade;
		},
		dispose() { geo.dispose(); mat.dispose(); },
	};
}
