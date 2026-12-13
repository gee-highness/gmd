// src/lib/fly/hud/arc.ts - geometry and colour rules for the arc-gauge HUD (pure, tested).
export interface Pt { x: number; y: number }
export const polar = (cx: number, cy: number, r: number, deg: number): Pt => ({ x: cx + r * Math.cos((deg * Math.PI) / 180), y: cy + r * Math.sin((deg * Math.PI) / 180) });
/** SVG arc path from startDeg to endDeg (clockwise, degrees, 0 = +x axis, 90 = down). */
export function arcPath(cx: number, cy: number, r: number, startDeg: number, endDeg: number): string {
	const a = polar(cx, cy, r, startDeg), b = polar(cx, cy, r, endDeg), sweep = endDeg - startDeg, large = Math.abs(sweep) > 180 ? 1 : 0, dir = sweep >= 0 ? 1 : 0;
	return `M ${a.x.toFixed(2)} ${a.y.toFixed(2)} A ${r} ${r} 0 ${large} ${dir} ${b.x.toFixed(2)} ${b.y.toFixed(2)}`;
}
/** Angle for a value on a gauge sweeping from startDeg to endDeg; value is clamped to 0..1 (NaN counts as 0). */
export const sweepAt = (v: number, startDeg: number, endDeg: number) => startDeg + (endDeg - startDeg) * (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);
export type Tone = 'ok' | 'warn' | 'crit';
/** Colour tone: `goodHigh` gauges (fuel, hull, shield) warn when low; `!goodHigh` gauges (heat) warn when high. */
export function toneOf(v: number, goodHigh: boolean): Tone { const x = Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0, bad = goodHigh ? 1 - x : x; return bad > 0.9 ? 'crit' : bad > 0.7 ? 'warn' : 'ok'; }
export const TONE_COLOUR: Record<Tone, string> = { ok: '#6fe8ff', warn: '#ffb84a', crit: '#ff5d4a' };
/** Tick marks along an arc: `n` ticks, every `major`th longer. */
export function ticks(cx: number, cy: number, r: number, startDeg: number, endDeg: number, n: number, major = 5): { a: Pt; b: Pt; major: boolean }[] { return Array.from({ length: n + 1 }, (_, i) => { const d = startDeg + ((endDeg - startDeg) * i) / n, m = i % major === 0; return { a: polar(cx, cy, r, d), b: polar(cx, cy, r - (m ? 7 : 4), d), major: m }; }); }
/** Compact speed text for the centre of the dial. */
export const speedText = (ms: number): { v: string; u: string } => { const a = Math.abs(ms); return !Number.isFinite(ms) ? { v: '—', u: '' } : a < 1e4 ? { v: ms.toFixed(a < 100 ? 1 : 0), u: 'm/s' } : { v: (ms / 1000).toFixed(a < 1e5 ? 2 : 1), u: 'km/s' }; };
