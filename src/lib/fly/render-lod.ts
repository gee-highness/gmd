// LOD and impostor selection by screen-space size with hysteresis so models do not flicker between levels.
export type Lod = 0 | 1 | 2 | 3; // 0 full, 1 medium, 2 low, 3 impostor card
const EDGES = [0.25, 0.08, 0.02]; // fraction of screen height where we drop a level
export const screenFraction = (sizeM: number, distM: number, fovRad: number) => (2 * Math.atan(sizeM / 2 / Math.max(1e-6, distM))) / fovRad;
export function pickLod(frac: number, prev: Lod = 0): Lod { const h = 1.15; let l: Lod = 0; for (let i = 0; i < 3; i++) { const edge = EDGES[i] * (prev > i ? h : 1 / h); if (frac < edge) l = (i + 1) as Lod; } return l; }
export const triBudget = (lod: Lod, fullTris: number) => Math.max(12, Math.round(fullTris / [1, 4, 16, 1000][lod]));
