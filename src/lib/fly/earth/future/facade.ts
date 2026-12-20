// src/lib/fly/earth/future/facade.ts
// The 2185 facade, drawn entirely in the fragment shader so a building costs no extra geometry: windows (4 grid types), tinted glass by day,
// lit windows at night, neon roof edges, shopfront glow, corner stripes and glowing roof furniture (spires, pads). Patches a standard or
// Lambert material through onBeforeCompile so fog, shadows and tone mapping keep working. Per-vertex inputs come from `extrudeBuildings(..., {future})`:
//   bUv = (metres along the wall, metres above the base), bFx = (styleIndex + seed, surface, neon, building height).

import * as THREE from 'three';
import { STYLES } from './styles';

export interface FacadeUniforms {
	/** 0 = day … 1 = full night. */
	uNight: { value: number };
	uTime: { value: number };
	uAccent: { value: THREE.Vector3[] };
}

export const makeFacadeUniforms = (): FacadeUniforms => ({
	uNight: { value: 0 },
	uTime: { value: 0 },
	uAccent: { value: STYLES.map((s) => new THREE.Vector3(Math.pow(s.accent[0], 2.2), Math.pow(s.accent[1], 2.2), Math.pow(s.accent[2], 2.2))) },
});

/** Night factor from the Sun's elevation (degrees): lit windows start at civil twilight and are full by −8°. */
export const nightFactor = (sunElevationDeg: number): number => { const x = Math.min(1, Math.max(0, (2 - sunElevationDeg) / 10)); return x * x * (3 - 2 * x); };

const N = STYLES.length;

export function applyFacade(mat: THREE.Material, u: FacadeUniforms) {
	mat.onBeforeCompile = (shader) => {
		shader.uniforms.uNight = u.uNight; shader.uniforms.uTime = u.uTime; shader.uniforms.uAccent = u.uAccent;
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', '#include <common>\nattribute vec2 bUv;\nattribute vec4 bFx;\nvarying vec2 vBUv;\nvarying vec4 vBFx;')
			.replace('#include <begin_vertex>', '#include <begin_vertex>\nvBUv = bUv; vBFx = bFx;');
		shader.fragmentShader = shader.fragmentShader
			.replace('#include <common>', `#include <common>
varying vec2 vBUv;
varying vec4 vBFx;
uniform float uNight;
uniform float uTime;
uniform vec3 uAccent[${N}];
float bh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }`)
			.replace('#include <color_fragment>', `#include <color_fragment>
vec3 bGlow = vec3(0.0);
float bWin = 0.0;
{
	// vBFx is interpolated across the face: equal vertex values still jitter in the last bits, and the hashes below amplify that into per-pixel noise. Quantise it first.
	float bq = floor(vBFx.x * 1024.0 + 0.5) / 1024.0;
	float sIdx = floor(bq + 0.0005);
	float seed = fract(bq);
	vec3 accent = uAccent[int(clamp(sIdx, 0.0, ${N}.0 - 1.0))];
	float surface = vBFx.y, neon = vBFx.z, H = vBFx.w;
	if (surface > 2.5) {
		// Hologram screen: scanlines, scrolling bright bands, blocky ad glyphs that change, a glowing frame, a faint flicker.
		vec2 q = vBUv; float row = floor(q.y * 1.6 + uTime * 0.6 * (0.5 + seed)); vec2 cell = floor(vec2(q.x * 0.55, q.y * 0.9 + uTime * 0.25));
		float glyph = step(0.55, bh(cell + seed * 17.0)) * (0.5 + 0.5 * step(0.5, bh(vec2(row, seed))));
		float scan = 0.65 + 0.35 * sin(q.y * 14.0 - uTime * 6.0);
		float band = smoothstep(0.9, 1.0, sin(q.y * 0.35 - uTime * 1.3 + seed * 9.0));
		float flick = 0.9 + 0.1 * sin(uTime * 37.0 + seed * 50.0) * step(0.96, bh(vec2(floor(uTime * 8.0), seed)));
		vec3 holo = mix(accent, vec3(0.45, 0.95, 1.0), 0.6);
		diffuseColor.rgb = holo * 0.12;
		bGlow = holo * (0.35 + 1.5 * glyph + 0.9 * band) * scan * flick * (0.8 + 0.6 * uNight);
	} else if (surface > 1.5) {
		diffuseColor.rgb = accent * 0.35;
		bGlow = accent * (1.4 + 0.5 * sin(uTime * 3.0 + seed * 40.0));
	} else if (surface < 0.5) {
		float kind = floor(seed * 4.0);
		vec2 cell = kind < 1.0 ? vec2(2.4, 3.3) : kind < 2.0 ? vec2(3.0, 3.3) : kind < 3.0 ? vec2(1.6, 3.6) : vec2(1.2, 1.8);
		vec2 g = vBUv / cell; vec2 f = fract(g); vec2 id = floor(g);
		// Anti-aliased window cells: every edge is a smoothstep as wide as one screen pixel (fwidth), so nothing flickers or goes grainy up close or at grazing angles.
		vec2 aa = max(fwidth(g), vec2(1e-4));
		vec2 e = aa * 0.75;
		float win = kind < 1.0 ? smoothstep(0.22 - e.y, 0.22 + e.y, f.y) * (1.0 - smoothstep(0.78 - e.y, 0.78 + e.y, f.y))
			: kind < 3.0 ? smoothstep(0.14 - e.x, 0.14 + e.x, f.x) * (1.0 - smoothstep(0.86 - e.x, 0.86 + e.x, f.x)) * smoothstep(0.2 - e.y, 0.2 + e.y, f.y) * (1.0 - smoothstep(0.8 - e.y, 0.8 + e.y, f.y))
			: smoothstep(0.06 - e.x, 0.06 + e.x, f.x) * (1.0 - smoothstep(0.94 - e.x, 0.94 + e.x, f.x)) * smoothstep(0.08 - e.y, 0.08 + e.y, f.y) * (1.0 - smoothstep(0.92 - e.y, 0.92 + e.y, f.y));
		// Once cells shrink toward a pixel, fade the pattern to its average (about 60 percent glass, half lit) instead of letting it alias.
		float fw = max(aa.x, aa.y);
		float far = smoothstep(0.22, 0.6, fw);
		win = mix(win, 0.6, far);
		float glass = 0.55 + 0.45 * fract(seed * 7.0);
		float lit = mix(step(0.42, bh(id + seed * 91.0)), 0.58, far);
		vec3 dayGlass = mix(vec3(0.03, 0.06, 0.1), vec3(0.2, 0.32, 0.45), mix(bh(id.yx + seed), 0.5, far));
		// wall material: concrete mottling and weathering streaks below the glass (two cheap value-noise octaves in building space)
		vec2 mp = vBUv * vec2(0.55, 0.35); vec2 mi = floor(mp), mf = fract(mp); mf = mf * mf * (3.0 - 2.0 * mf);
		float mot = mix(mix(bh(mi), bh(mi + vec2(1.0, 0.0)), mf.x), mix(bh(mi + vec2(0.0, 1.0)), bh(mi + 1.0), mf.x), mf.y);
		float streak = smoothstep(0.55, 1.0, bh(vec2(floor(vBUv.x * 0.8), seed * 31.0))) * (1.0 - smoothstep(0.0, 14.0, vBUv.y)) * 0.12;
		diffuseColor.rgb *= (0.86 + 0.28 * mot) * (1.0 - streak);
		diffuseColor.rgb = mix(diffuseColor.rgb, dayGlass, win * glass);
		bWin = win * glass;
		bGlow += win * glass * lit * uNight * mix(vec3(1.0, 0.72, 0.38), vec3(0.55, 0.8, 1.0), mix(bh(id + 3.7), 0.5, far)) * 1.2;
		float roofEdge = step(H - vBUv.y, 1.1) * step(0.5, neon);
		float shop = step(vBUv.y, 3.6) * step(0.55, fract(seed * 13.0));
		float stripe = step(mod(vBUv.x + seed * 30.0, 34.0), 0.45) * step(0.7, fract(seed * 5.0));
		bGlow += accent * (roofEdge * 1.6 + shop * 0.9 + stripe * 1.2) * (0.3 + 0.7 * uNight);
	} else {
		// Roofs: panel seams and a pulsing beacon at night.
		vec2 r = fract(vBUv / 6.0);
		diffuseColor.rgb *= 0.9 + 0.1 * step(0.06, min(r.x, r.y));
	}
}`)
			.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.06, bWin);')
			.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, 0.55, bWin);')
			.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n// night auto-exposure runs up to x14: scale the glow against it so lit windows stay lights, not blown-out white\n#ifdef TONE_MAPPING\ntotalEmissiveRadiance += bGlow * min(1.0, 0.7 / max(toneMappingExposure, 0.001));\n#else\ntotalEmissiveRadiance += bGlow;\n#endif');
	};
	mat.customProgramCacheKey = () => 'facade-v6';
	mat.needsUpdate = true;
}
