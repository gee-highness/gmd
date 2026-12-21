// Earth seen from orbit: drifting clouds with lightning inside them, city lights on the night side and aurora ovals over the poles.
// Two shells around a unit sphere, added as children of the planet mesh so they follow its size and spin.
import type * as T from 'three';
type Three = typeof import('three');

/** Geomagnetic oval the aurora sits on, degrees of latitude. */
export const AURORA_LAT = 68;
const NOISE = `float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719)))*43758.5453); }
float n(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
 return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y), mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y), f.z); }`;
const VERT = '#include <common>\n#include <logdepthbuf_pars_vertex>\nvarying vec3 vP; varying vec3 vN; varying vec2 vUv;\nvoid main(){ vUv = uv; vP = position; vN = normalize(mat3(modelMatrix)*position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);\n#include <logdepthbuf_vertex>\n}';
const HEAD = '#include <common>\n#include <logdepthbuf_pars_fragment>\nuniform float time; uniform vec3 sunDir; uniform sampler2D map; uniform float hasMap; varying vec3 vP; varying vec3 vN; varying vec2 vUv;\n' + NOISE + '\nvoid main(){\n#include <logdepthbuf_fragment>\n vec3 p = normalize(vP); float day = smoothstep(-0.12, 0.25, dot(normalize(vN), sunDir));\n';

export function buildEarthFx(THREE: Three): { group: T.Group; update(t: number, sunDir: T.Vector3): void; /** the real world map, so cities light up on land */ setMap(map: T.Texture): void; dispose(): void } {
	const uniforms = { time: { value: 0 }, sunDir: { value: new THREE.Vector3(1, 0, 0) }, map: { value: null as T.Texture | null }, hasMap: { value: 0 } };
	const geo = new THREE.SphereGeometry(1, 320, 160), group = new THREE.Group(); group.name = 'earthfx';
	/* the planet under it has north on z (latLonSphere), this sphere on y: turn it so the poles, longitude and map line up */
	group.rotation.x = Math.PI / 2;
	const shell = (name: string, radius: number, body: string, additive: boolean) => {
		const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: HEAD + body + '\n}', transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
		const m = new THREE.Mesh(geo, mat); m.name = name; m.scale.setScalar(radius); group.add(m); return mat;
	};
	const mats = [
		// clouds, lit by the sun, dark at night except where lightning flashes inside them
		shell('clouds', 1.0016, `vec3 q = p*7.0 + vec3(time*0.004, 0.0, time*0.002);
 q += 0.9*vec3(n(q*1.7+3.1), n(q*1.7+7.3), n(q*1.7+11.9)) - 0.45;   // warped, so clouds swirl and streak instead of sitting in round blobs
 float c = n(q)*0.42 + n(q*2.3)*0.24 + n(q*5.7)*0.16 + n(q*13.0)*0.11 + n(q*31.0)*0.07; float cover = smoothstep(0.54, 0.74, c);
 vec3 cell = floor(p*38.0); float flash = smoothstep(0.45, 0.0, length(fract(p*38.0) - 0.5)) * step(0.985, h(cell + floor(time*3.0))) * (1.0-day) * smoothstep(0.62, 0.8, c);
 vec3 col = mix(vec3(0.03,0.035,0.06), vec3(0.95,0.97,1.0), day) + vec3(0.7,0.8,1.0)*flash*2.0;
 gl_FragColor = vec4(col, cover*0.72 + flash*0.5);`, false),
		// city lights: clusters where noise says people settle, only on the night side and out of the polar caps
		shell('citylights', 1.0006, `vec3 g = texture2D(map, vUv).rgb; float land = mix(smoothstep(0.55, 0.68, n(p*9.0)), step(g.b*0.9, max(g.r, g.g)) * smoothstep(0.42, 0.62, n(p*9.0)), hasMap) * (1.0 - smoothstep(0.75, 0.9, abs(p.y)));
 float px = length(fwidth(p*700.0)); float grain = mix(smoothstep(0.55, 0.1, length(fract(p*700.0) - 0.5)) * step(0.6, h(floor(p*700.0))), 0.1, smoothstep(0.5, 1.5, px)) * smoothstep(0.55, 0.75, n(p*60.0));
 gl_FragColor = vec4(vec3(1.0,0.78,0.45), land*grain*(1.0-day));`, true),
		// aurora: a rippling curtain on the oval round each pole, brightest at night
		shell('aurora', 1.018, `float lat = abs(asin(p.y))*57.29578, lon = atan(p.z, p.x);
 float oval = exp(-pow((lat - ${AURORA_LAT}.0 - 3.0*sin(lon*3.0 + time*0.1))/3.2, 2.0));
 float curtain = 0.45 + 0.55*n(vec3(lon*26.0, time*0.35, lat*0.4));
 gl_FragColor = vec4(mix(vec3(0.25,1.0,0.6), vec3(0.6,0.35,1.0), smoothstep(${AURORA_LAT}.0, ${AURORA_LAT + 6}.0, lat)), oval*curtain*(1.0-day*0.85)*0.8);`, true),
	];
	return {
		group,
		setMap(map) { uniforms.map.value = map; uniforms.hasMap.value = 1; },
		update(t, sunDir) { uniforms.time.value = t % 100_000; uniforms.sunDir.value.copy(sunDir).normalize(); },
		dispose() { group.removeFromParent(); geo.dispose(); for (const m of mats) m.dispose(); },
	};
}
