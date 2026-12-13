// Instanced scatter: deterministic points per tile (forests, rocks, rooftop clutter) with density by landcover and a distance fade so instance counts stay in budget.
export type Cover = 'forest' | 'grass' | 'desert' | 'snow' | 'rock' | 'urban' | 'water';
export const DENSITY: Record<Cover, number> = { forest: 40, grass: 6, desert: 2, snow: 1, rock: 8, urban: 12, water: 0 };
const rnd = (i: number, s: number) => { const x = Math.sin(i * 12.9898 + s * 78.233) * 43758.5453; return x - Math.floor(x); };
export interface Inst { x: number; z: number; scale: number; rot: number; kind: number }
export function scatter(tileKey: number, cover: Cover, sizeM: number, max = 400): Inst[] { const n = Math.min(max, Math.round(DENSITY[cover] * (sizeM / 100) ** 2 * 0.01)), out: Inst[] = []; for (let i = 0; i < n; i++) out.push({ x: rnd(i, tileKey) * sizeM, z: rnd(i, tileKey + 17) * sizeM, scale: 0.7 + rnd(i, tileKey + 3) * 0.8, rot: rnd(i, tileKey + 5) * 6.2832, kind: Math.floor(rnd(i, tileKey + 9) * 3) }); return out; }
/** Fade 1 → 0 between `near` and `far`; instances past far are culled. */
export const fade = (d: number, near: number, far: number) => (d <= near ? 1 : d >= far ? 0 : 1 - (d - near) / (far - near));
export const visible = (list: Inst[], cx: number, cz: number, near: number, far: number, budget: number) => list.map((i) => ({ i, f: fade(Math.hypot(i.x - cx, i.z - cz), near, far) })).filter((e) => e.f > 0).sort((a, b) => b.f - a.f).slice(0, budget);
