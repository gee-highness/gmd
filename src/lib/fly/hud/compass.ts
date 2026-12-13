// src/lib/fly/hud/compass.ts - compass tape model: ticks and labels for a heading window. Pure.
export interface Tick { deg: number; x: number; major: boolean; label?: string }
const CARD: Record<number, string> = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
export const wrap360 = (d: number) => ((d % 360) + 360) % 360;
/** Signed shortest difference b-a in degrees, in (-180,180]. */
export const delta = (a: number, b: number) => { const d = wrap360(b - a); return d > 180 ? d - 360 : d; };
/** Ticks every `step` deg within +/- span/2 of heading; x in -1..1 across the tape. */
export function tape(heading: number, span = 90, step = 5): Tick[] {
	if (!Number.isFinite(heading) || span <= 0 || step <= 0) return [];
	const h = wrap360(heading), out: Tick[] = []; const lo = Math.ceil((h - span / 2) / step) * step;
	for (let a = lo; a <= h + span / 2 + 1e-9; a += step) { const deg = wrap360(a); out.push({ deg, x: (a - h) / (span / 2), major: deg % 15 === 0, label: CARD[deg] ?? (deg % 15 === 0 ? String(deg) : undefined) }); }
	return out;
}
/** Marker for a bearing, or null when outside the window (so UI can pin it to an edge arrow). */
export function marker(heading: number, bearing: number, span = 90): { x: number; off: 'left' | 'right' | null } { const d = delta(heading, bearing), x = d / (span / 2); return Math.abs(x) <= 1 ? { x, off: null } : { x: Math.sign(x), off: x < 0 ? 'left' : 'right' }; }
