// src/lib/fly/fx/plume.ts - the drive exhaust and the transonic vapour cone, as shaders.
// Exhaust physics shown: a jet's shape follows the outside pressure. In thick air it is narrow and bright with Mach (shock) diamonds where the
// over/under-expanded flow is squeezed and lit again; higher up the air cannot hold it and it flares; in vacuum it spreads into a wide, faint bell.
// Turbulence flickers it. The vapour cone is the Prandtl–Glauert condensation cloud: a soft cone of droplets that only forms near Mach 1 in moist air.
import type * as T from 'three';

type Three = typeof import('three');

const HEAD = '#include <common>\n#include <logdepthbuf_pars_vertex>\n';
const FHEAD = '#include <common>\n#include <logdepthbuf_pars_fragment>\n';
const NOISE = 'float h3(vec3 p){return fract(sin(dot(p,vec3(17.1,59.4,113.5)))*43758.5453);} float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}\n';

export interface Plume { group: T.Group; /** throttle 0…1, ambient air density (kg/m³), seconds */ update(throttle: number, rho: number, time: number): void; dispose(): void }

/** Two nested shells (a hot core and a cooler sheath) from a nozzle at the origin, streaming toward -z. `size` is the nozzle radius in metres. */
export function createPlume(THREE: Three, size: number): Plume {
	const group = new THREE.Group(), shells: { m: T.ShaderMaterial; g: T.BufferGeometry }[] = [];
	const make = (core: boolean) => {
		const g = new THREE.CylinderGeometry(1, 1, 1, 40, 60, true).rotateX(Math.PI / 2).translate(0, 0, -0.5); // z: 0 at the nozzle, -1 at the tail
		const m = new THREE.ShaderMaterial({
			transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
			uniforms: { uT: { value: 0 }, uTime: { value: 0 }, uAir: { value: 0 }, uR: { value: size * (core ? 0.55 : 1) }, uLen: { value: size * 10 }, uCore: { value: core ? 1 : 0 } },
			vertexShader: HEAD + NOISE + `uniform float uT, uTime, uAir, uR, uLen, uCore; varying float vZ; varying vec3 vN; varying vec3 vV; varying vec3 vP;
void main(){
	float z = -position.z; vZ = z; /* 0 nozzle … 1 tail */
	float spread = mix(3.6, 0.7, uAir);            /* vacuum flares, thick air pinches */
	float neck = 1.0 - uAir * 0.12 * sin(z * 24.0) * (1.0 - z);
	float r = uR * (1.0 + z * spread * (uCore > 0.5 ? 0.45 : 1.0)) * neck * (1.0 - smoothstep(0.85, 1.0, z) * 0.5);
	vec2 d = normalize(position.xy + 1e-6);
	float wob = (n3(vec3(d * 3.0, z * 14.0 - uTime * 30.0)) - 0.5) * 0.28 * z;
	vec3 p = vec3(d * r * (1.0 + wob), -z * uLen * (0.35 + 0.65 * uT));
	vP = p; vN = normalize(normalMatrix * vec3(d, 0.0)); vec4 mv = modelViewMatrix * vec4(p, 1.0); vV = -mv.xyz; gl_Position = projectionMatrix * mv;
#include <logdepthbuf_vertex>
}`,
			fragmentShader: FHEAD + NOISE + `uniform float uT, uTime, uAir, uCore; varying float vZ; varying vec3 vN; varying vec3 vV; varying vec3 vP;
void main(){
#include <logdepthbuf_fragment>
	float face = pow(abs(dot(normalize(vN), normalize(vV))), uCore > 0.5 ? 1.2 : 2.2);      /* brightest where you look through the most gas */
	float along = exp(-vZ * mix(2.0, 3.6, uAir)) * (1.0 - smoothstep(0.82, 1.0, vZ));
	float diamonds = 1.0 + uAir * 1.8 * pow(max(0.0, cos(vZ * 62.0)), 12.0) * exp(-vZ * 2.4) * (uCore > 0.5 ? 1.0 : 0.35);
	float turb = 0.75 + 0.5 * n3(vec3(vP.xy * 1.7, vZ * 26.0 - uTime * 42.0));
	vec3 hot = vec3(0.93, 0.97, 1.0), mid = vec3(0.34, 0.62, 1.0), cool = mix(vec3(0.45, 0.22, 0.95), vec3(1.0, 0.45, 0.14), uAir);
	vec3 col = uCore > 0.5 ? mix(hot, mid, smoothstep(0.0, 0.55, vZ)) : mix(mid, cool, smoothstep(0.1, 0.8, vZ));
	float a = face * along * diamonds * turb * uT * (uCore > 0.5 ? 1.5 : 0.75) * mix(0.55, 1.0, uAir);
	gl_FragColor = vec4(col * a, a);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
		});
		const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 4; group.add(mesh); shells.push({ m, g });
	};
	make(false); make(true);
	// the glow at the mouth of the nozzle
	const cv = typeof document !== 'undefined' ? document.createElement('canvas') : null; let glow: T.Sprite | null = null;
	if (cv) { cv.width = cv.height = 64; const c = cv.getContext('2d')!, gr = c.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(235,245,255,1)'); gr.addColorStop(0.25, 'rgba(120,180,255,.75)'); gr.addColorStop(1, 'rgba(60,90,255,0)'); c.fillStyle = gr; c.fillRect(0, 0, 64, 64);
		glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); group.add(glow); }
	return {
		group,
		update(throttle, rho, time) {
			const t = Math.max(0, Math.min(1, throttle)), air = Math.max(0, Math.min(1, rho / 1.0));
			group.visible = t > 0.01; if (!group.visible) return;
			const flick = 0.93 + 0.07 * Math.sin(time * 61) * Math.sin(time * 37);
			for (const s of shells) { s.m.uniforms.uT!.value = t * flick; s.m.uniforms.uTime!.value = time % 1000; s.m.uniforms.uAir!.value = air; }
			if (glow) { const k = size * (2.2 + 2.6 * t) * flick; glow.scale.set(k, k, 1); (glow.material as T.SpriteMaterial).opacity = 0.35 + 0.55 * t; }
		},
		dispose() { for (const s of shells) { s.g.dispose(); s.m.dispose(); } if (glow) { (glow.material as T.SpriteMaterial).map?.dispose(); glow.material.dispose(); } },
	};
}

export interface VapourCone { mesh: T.Mesh; /** strength 0…1, seconds */ update(strength: number, time: number): void; dispose(): void }

/** A condensation cone around the ship, apex forward: `length` is the ship's length. Aim it with the mesh's quaternion (nose +z). */
export function createVapourCone(THREE: Three, length: number): VapourCone {
	const h = length * 0.55, r = length * 0.5;
	const g = new THREE.CylinderGeometry(r * 0.18, r, h, 64, 24, true).rotateX(Math.PI / 2); // narrow end forward (+z), wide end aft
	const m = new THREE.ShaderMaterial({
		transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uS: { value: 0 }, uTime: { value: 0 }, uH: { value: h } },
		vertexShader: HEAD + 'varying vec3 vP; varying vec3 vN; varying vec3 vV;\nvoid main(){ vP = position; vN = normalize(normalMatrix*normal); vec4 mv = modelViewMatrix*vec4(position,1.0); vV = -mv.xyz; gl_Position = projectionMatrix*mv;\n#include <logdepthbuf_vertex>\n}',
		fragmentShader: FHEAD + NOISE + `uniform float uS, uTime, uH; varying vec3 vP; varying vec3 vN; varying vec3 vV;
void main(){
#include <logdepthbuf_fragment>
	float along = clamp(0.5 - vP.z / uH, 0.0, 1.0);                      /* 0 at the front edge, 1 at the back */
	float edge = smoothstep(0.0, 0.18, along) * (1.0 - smoothstep(0.55, 1.0, along));
	float rim = 1.0 - abs(dot(normalize(vN), normalize(vV)));                 /* a thin shell reads densest at its silhouette */
	float ang = atan(vP.y, vP.x);
	float puff = n3(vec3(ang * 5.0, vP.z * 1.4 + uTime * 9.0, uTime * 3.0)) * 0.65 + n3(vec3(ang * 13.0, vP.z * 4.0 + uTime * 19.0, 7.0)) * 0.35;
	float a = uS * edge * (0.18 + 0.82 * pow(rim, 1.4)) * smoothstep(0.25, 0.85, puff) * 0.85;
	if (a < 0.004) discard;
	gl_FragColor = vec4(vec3(0.94, 0.97, 1.0), a);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
	});
	const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 5; mesh.visible = false;
	return { mesh, update(strength, time) { mesh.visible = strength > 0.02; m.uniforms.uS!.value = Math.max(0, Math.min(1, strength)); m.uniforms.uTime!.value = time % 1000; }, dispose() { g.dispose(); m.dispose(); } };
}
