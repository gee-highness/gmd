// src/lib/fly/gfx/detile.ts
// Makes repeating textures stop looking like a grid. Every repeat cell is sampled with its own random offset and flip, the four cells nearest the
// pixel are blended with a smooth weight, and a slow brightness drift is laid over the colour so far-off ground never shows the same patch twice.
// Applied to a material with `deTile(THREE, material)`: no new textures, no change to UVs, safe on any MeshStandardMaterial.
import type * as T from 'three';
import { cutHole } from '../earth/groundDetail';

const GLSL = /* glsl */ `
vec4 dtHash4(vec2 p){ return fract(sin(vec4(1.0+dot(p,vec2(37.0,17.0)), 2.0+dot(p,vec2(11.0,47.0)), 3.0+dot(p,vec2(41.0,29.0)), 4.0+dot(p,vec2(23.0,31.0))))*103.0); }
vec4 dtSample(sampler2D tex, vec2 uv){
	vec2 iuv = floor(uv), fuv = fract(uv);
	vec4 a = dtHash4(iuv), b = dtHash4(iuv + vec2(1.0, 0.0)), c = dtHash4(iuv + vec2(0.0, 1.0)), d = dtHash4(iuv + vec2(1.0, 1.0));
	a.zw = sign(a.zw - 0.5); b.zw = sign(b.zw - 0.5); c.zw = sign(c.zw - 0.5); d.zw = sign(d.zw - 0.5);
	vec2 dx = dFdx(uv), dy = dFdy(uv);
	vec2 w = smoothstep(0.2, 0.8, fuv);
	vec4 ca = textureGrad(tex, uv * a.zw + a.xy, dx * a.zw, dy * a.zw), cb = textureGrad(tex, uv * b.zw + b.xy, dx * b.zw, dy * b.zw);
	vec4 cc = textureGrad(tex, uv * c.zw + c.xy, dx * c.zw, dy * c.zw), cd = textureGrad(tex, uv * d.zw + d.xy, dx * d.zw, dy * d.zw);
	return mix(mix(ca, cb, w.x), mix(cc, cd, w.x), w.y);
}
float dtVal(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(dtHash4(i).x, dtHash4(i + vec2(1.0, 0.0)).x, f.x), mix(dtHash4(i + vec2(0.0, 1.0)).x, dtHash4(i + vec2(1.0, 1.0)).x, f.x), f.y); }
float dtMacro(vec2 uv){ return 0.84 + 0.32 * (0.6 * dtVal(uv * 0.173) + 0.4 * dtVal(uv * 0.043 + 7.1)); }
`;

/** True on a software rasteriser (SwiftShader, llvmpipe, WARP): headless runs. Gradient texture reads through per-cell flips are unreliable there
 *  (white ground and a green wall were seen), so the plain texture lookups are kept and only real GPUs get the de-tiled ones. */
let soft: boolean | undefined;
const isSoftwareGL = (renderer: T.WebGLRenderer): boolean => {
	if (soft !== undefined) return soft;
	try { const gl = renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info'), name = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)); soft = /swiftshader|llvmpipe|software|softpipe|microsoft basic/i.test(name); } catch { soft = false; }
	return soft;
};

/** Swap the texture lookups in a shader chunk for the de-tiled ones. */
const swap = (chunk: string, samplers: string[]) => samplers.reduce((c, s) => c.replace(new RegExp(`texture2D\\(\\s*${s}\\s*,`, 'g'), 'dtSample(' + s + ','), chunk);

export function deTile(THREE: typeof T, material: T.MeshStandardMaterial, o: { macro?: boolean; /** the ground is cut away over the Launch Hall's lift shaft */ hole?: boolean } = {}): T.MeshStandardMaterial {
	if (typeof window === 'undefined') return material;
	const prev = material.onBeforeCompile;
	material.onBeforeCompile = (shader, renderer) => {
		prev?.call(material, shader, renderer);
		if (o.hole) cutHole(shader);
		if (isSoftwareGL(renderer)) return;
		const C = THREE.ShaderChunk as Record<string, string>;
		let f = shader.fragmentShader;
		f = f.replace('void main() {', GLSL + '\nvoid main() {');
		if (material.map) f = f.replace('#include <map_fragment>', swap(C.map_fragment!, ['map']) + (o.macro === false ? '' : '\n#ifdef USE_MAP\n diffuseColor.rgb *= dtMacro(vMapUv);\n#endif'));
		if (material.normalMap) f = f.replace('#include <normal_fragment_maps>', swap(C.normal_fragment_maps!, ['normalMap']));
		if (material.roughnessMap) f = f.replace('#include <roughnessmap_fragment>', swap(C.roughnessmap_fragment!, ['roughnessMap']));
		shader.fragmentShader = f;
	};
	material.customProgramCacheKey = () => 'detile' + (o.macro === false ? '0' : '1') + (o.hole ? 'h' : '');
	material.needsUpdate = true;
	return material;
}
