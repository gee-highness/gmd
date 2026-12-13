'use client';
// src/components/fly/ArcGauges.tsx - the arc-gauge flight cluster (docs reference: glowing arcs, ticks, central speed readout). Purely presentational.
import { TONE_COLOUR, arcPath, speedText, sweepAt, ticks, toneOf } from '@/lib/fly/hud/arc';

export interface ArcData { speed: number; throttle: number; fuel: number; heat: number; hull: number; shield: number; warp: number; mode: string }
const Arc = ({ r, a0, a1, v, goodHigh, label, cx = 115, cy = 110 }: { r: number; a0: number; a1: number; v: number; goodHigh: boolean; label: string; cx?: number; cy?: number }) => {
	const tone = toneOf(v, goodHigh), col = TONE_COLOUR[tone], end = sweepAt(v, a0, a1), lab = { x: cx + (r + 12) * Math.cos(((a0 + 4) * Math.PI) / 180), y: cy + (r + 12) * Math.sin(((a0 + 4) * Math.PI) / 180) };
	return (<g>
		<path d={arcPath(cx, cy, r, a0, a1)} fill="none" stroke="rgba(120,200,230,.18)" strokeWidth={6} strokeLinecap="round" />
		{v > 0.004 && <path d={arcPath(cx, cy, r, a0, end)} fill="none" stroke={col} strokeWidth={6} strokeLinecap="round" style={{ filter: `drop-shadow(0 0 4px ${col})` }} />}
		{ticks(cx, cy, r + 8, a0, a1, 20).map((t, i) => <line key={i} x1={t.a.x} y1={t.a.y} x2={t.b.x} y2={t.b.y} stroke="rgba(160,225,245,.45)" strokeWidth={t.major ? 1.4 : 0.8} />)}
		<text x={lab.x} y={lab.y} fill={col} fontSize="8" fontFamily="monospace" textAnchor="end">{label} {Math.round(Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0)) * 100)}</text>
	</g>);
};
export default function ArcGauges({ d }: { d: ArcData }) {
	const s = speedText(d.speed);
	return (<svg viewBox="-10 0 250 168" width={290} height={195} role="img" aria-label={`Speed ${s.v} ${s.u}, throttle ${Math.round(d.throttle * 100)} percent, fuel ${Math.round(d.fuel * 100)} percent, heat ${Math.round(d.heat * 100)} percent, hull ${Math.round(d.hull * 100)} percent`} data-testid="arc-gauges" style={{ pointerEvents: 'none', filter: 'drop-shadow(0 0 10px rgba(60,190,255,.25))' }}>
		<Arc r={86} a0={150} a1={390} v={d.throttle} goodHigh label="THR" />
		<Arc r={70} a0={160} a1={380} v={d.fuel} goodHigh label="FUEL" />
		<Arc r={54} a0={170} a1={370} v={d.heat} goodHigh={false} label="HEAT" />
		<Arc r={38} a0={180} a1={360} v={d.hull} goodHigh label="HULL" />
		<text x={115} y={104} textAnchor="middle" fill="#e8fbff" fontSize="22" fontWeight={700} fontFamily="monospace" style={{ textShadow: '0 0 6px #6fe8ff' }}>{s.v}</text>
		<text x={115} y={118} textAnchor="middle" fill="#8fd8ee" fontSize="9" fontFamily="monospace">{s.u} · {d.mode}{d.warp > 1 ? ` · ×${Math.round(d.warp)}` : ''}</text>
		<rect x={91} y={124} width={48} height={4} rx={2} fill="rgba(120,200,230,.2)" /><rect x={91} y={124} width={48 * Math.min(1, Math.max(0, Number.isFinite(d.shield) ? d.shield : 0))} height={4} rx={2} fill="#9be7ff" />
	</svg>);
}
