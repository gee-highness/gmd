// src/lib/fly/earth/groundDetail.ts - procedural ground detail on top of the satellite picture, in the colours of the pixels under it.
// Below about 1 km the picture is read blurred and the detail carries the ground; above 1 km the sharp picture appears; the detail fades out and is
// gone at 20 km. Positions are metres on the web-map plane (wrapped every 1048 km), so it runs seamlessly across tiles and zoom levels: no tile
// shape, no visible repeat.
import type * as T from 'three';
import type { TileId } from './geo';

/** Shared by every ground tile; the Earth layer sets them each frame from the height above ground. */
export const detailUniforms = { uDetail: { value: 0 }, uNear: { value: 0 }, /** 0 bare .. 1 thick with grass, where the camera is */ uLush: { value: 0 } };
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** The Launch Hall's lift shaft is cut out of the ground: world -> hall coordinates, and whether the cut is on (docs/fly/36). */
export const holeUniforms = { uHoleOn: { value: 0 }, uHoleInv: { value: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] as number[] } } };
/** Adds the cut to any ground material's shader (the picture tiles do it inline in groundDetail). */
export function cutHole(shader: { uniforms: Record<string, unknown>; vertexShader: string; fragmentShader: string }): void {
	Object.assign(shader.uniforms, holeUniforms);
	shader.vertexShader = 'varying vec3 vHoleW;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vHoleW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
	shader.fragmentShader = 'varying vec3 vHoleW; uniform float uHoleOn; uniform mat4 uHoleInv;\n' + shader.fragmentShader.replace('void main() {', 'void main() {\n if (uHoleOn > 0.5) { vec3 hp = (uHoleInv * vec4(vHoleW, 1.0)).xyz; if (abs(hp.x) < 111.5 && hp.z > 8.5 && hp.z < 231.5 && hp.y < 600.0) discard; }');
}
export function setDetailHeight(agl: number): void {
	detailUniforms.uDetail.value = 1 - smooth(6000, 20000, agl);
	detailUniforms.uNear.value = 1 - smooth(800, 1300, agl);
}

const WORLD = 40075016.686, PERIOD = 1048576;

const NOISE = `
varying vec2 vGround; uniform float uDetail; uniform float uNear; uniform float uLush;
float gdHash(vec2 c, float per){ c = mod(c, per); vec3 p = fract(vec3(c.xyx) * 0.1031); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
float gdNoise(vec2 m, float cell){ vec2 q = m / cell; vec2 i = floor(q), f = fract(q); f = f*f*(3.0-2.0*f); float per = ${PERIOD}.0 / cell;
 return mix(mix(gdHash(i, per), gdHash(i+vec2(1,0), per), f.x), mix(gdHash(i+vec2(0,1), per), gdHash(i+vec2(1,1), per), f.x), f.y); }
`;
const APPLY = `
#ifdef USE_MAP
 {
  vec3 soft = texture2D(map, vMapUv, 3.5).rgb;                       // the picture's colour with its pixels smoothed away
  diffuseColor.rgb = mix(diffuseColor.rgb, soft, uNear);
  if (uDetail > 0.001) {
   vec3 c = soft;
   float water = step(c.r * 1.25, c.b) * step(c.g * 0.85, c.b), green = (1.0 - water) * step(c.r * 1.03, c.g), snow = step(0.45, min(c.r, min(c.g, c.b)));
   float rock = clamp(1.0 - water - green - snow, 0.0, 1.0);
   vec2 m = vGround + 260.0 * vec2(gdNoise(vGround, 1024.0) - 0.5, gdNoise(vGround.yx + 517.0, 1024.0) - 0.5);      // warped: no straight grid
   m += 18.0 * vec2(gdNoise(vGround, 64.0) - 0.5, gdNoise(vGround.yx + 91.0, 64.0) - 0.5);
   float fw = fwidth(vGround.x) + fwidth(vGround.y);                  // metres per screen pixel: finer detail fades before it shimmers
   float broad = gdNoise(m, 512.0) * 0.6 + gdNoise(m, 256.0) * 0.4;
   float region = gdNoise(m, 2048.0) * 0.55 + gdNoise(m, 1024.0) * 0.45;   // seen from a few kilometres up: whole woods, fields and ridges
   float mid = 0.5, fine = 0.5, grain = 0.5;   // each finer layer is only worked out where it can still be seen: past its fade distance its weight is exactly 0 and the result is the same
   if (fw < 48.0) mid = mix(0.5, gdNoise(m, 64.0) * 0.6 + gdNoise(m, 32.0) * 0.4, 1.0 - smoothstep(12.0, 48.0, fw));
   if (fw < 6.0) fine = mix(0.5, gdNoise(m, 8.0) * 0.6 + gdNoise(m, 4.0) * 0.4, 1.0 - smoothstep(1.5, 6.0, fw));
   if (fw < 1.5) grain = mix(0.5, gdNoise(m, 1.0), 1.0 - smoothstep(0.3, 1.5, fw));
   vec3 d = c;
   // woodland and fields: clumps of darker and lighter green, a few dry patches
   vec3 g = c * (0.62 + 0.55 * mid + 0.35 * (fine - 0.5) + 0.3 * (grain - 0.5));
   g = mix(g, g * vec3(1.35, 1.12, 0.7), smoothstep(0.56, 0.72, broad) * 0.55);
   g = mix(g, c * 0.45, smoothstep(0.62, 0.74, gdNoise(m + 311.0, 128.0)) * smoothstep(0.4, 0.6, fine) * 0.7);
   // soil, sand and rock: streaks and stones
   vec3 r = c * (0.78 + 0.35 * mid + 0.25 * (gdNoise(vec2(m.x * 0.25, m.y), 16.0) - 0.5) + 0.35 * (grain - 0.5));
   r = mix(r, c * vec3(0.7, 0.68, 0.66), smoothstep(0.68, 0.82, fine) * 0.6);
   r = mix(r, c * vec3(1.18, 1.1, 0.98), smoothstep(0.55, 0.75, broad) * 0.5);
   vec3 w = c * (0.93 + 0.14 * gdNoise(vec2(m.x, m.y * 2.0), 16.0) + 0.1 * (fine - 0.5));
   vec3 s = c * (0.9 + 0.14 * mid + 0.08 * (grain - 0.5));
   d = g * green + r * rock + w * water + s * snow;
   d *= 1.0 + (1.0 - water) * (0.55 * (region - 0.5) + 0.35 * (broad - 0.5));
   diffuseColor.rgb = mix(diffuseColor.rgb, d * (diffuseColor.rgb + 0.02) / (soft + 0.02), uDetail * (1.0 - uNear) ) ;
   diffuseColor.rgb = mix(diffuseColor.rgb, d, uDetail * uNear);
   // grassland: where grass grows the ground itself is green, clumped and flecked like a sward, so it reads as covered past the last tuft
   float turf = uLush * uDetail * (1.0 - water) * (1.0 - snow);
   if (turf > 0.001) {
    float clump = gdNoise(m, 16.0) * 0.55 + (fw < 6.0 ? mix(0.5, gdNoise(m, 4.0), 1.0 - smoothstep(1.5, 6.0, fw)) : 0.5) * 0.45;
    float blade = fw < 0.7 ? mix(0.5, gdNoise(vec2(m.x * 4.0, m.y), 1.0), 1.0 - smoothstep(0.15, 0.7, fw)) : 0.5;
    vec3 sward = mix(vec3(0.028, 0.062, 0.012), vec3(0.105, 0.175, 0.032), clamp(clump * 1.6 - 0.3 + (blade - 0.5) * 0.7, 0.0, 1.0));
    sward = mix(sward, vec3(0.17, 0.155, 0.055), smoothstep(0.58, 0.76, broad) * 0.55);          // drier patches
    sward *= clamp(dot(c, vec3(0.3, 0.6, 0.1)) * 5.0, 0.7, 1.35) * (0.85 + 0.3 * region);        // still the lie of the land under it
    diffuseColor.rgb = mix(diffuseColor.rgb, sward, turf * smoothstep(0.24, 0.5, gdNoise(m + 137.0, 256.0) * 0.5 + region * 0.5 + uLush * 0.35));
   }
  }
 }
#endif
`;

/** Adds the detail to a tile's picture material. `id` places the tile on the world, so neighbours continue into each other. */
export function groundDetail<M extends T.Material>(material: M, id: TileId): M {
	const size = WORLD / 2 ** id.z, origin = [((id.x * size) % PERIOD), ((id.y * size) % PERIOD)];
	material.onBeforeCompile = (shader) => {
		Object.assign(shader.uniforms, detailUniforms, holeUniforms, { uOrigin: { value: { x: origin[0], y: origin[1] } }, uSize: { value: size } });
		shader.vertexShader = 'varying vec2 vGround; varying vec3 vHoleW; uniform vec2 uOrigin; uniform float uSize;\n' + shader.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vGround = uOrigin + uv * uSize;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vHoleW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
		shader.fragmentShader = NOISE + 'varying vec3 vHoleW; uniform float uHoleOn; uniform mat4 uHoleInv;\n' + shader.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n if (uHoleOn > 0.5) { vec3 hp = (uHoleInv * vec4(vHoleW, 1.0)).xyz; if (abs(hp.x) < 111.5 && hp.z > 8.5 && hp.z < 231.5 && hp.y < 600.0) discard; }\n' + APPLY);
	};
	material.customProgramCacheKey = () => 'ground-detail';
	return material;
}
