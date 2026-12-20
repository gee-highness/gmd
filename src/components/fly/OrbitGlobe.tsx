'use client';
// src/components/fly/OrbitGlobe.tsx - a small holographic globe: your world, your path round it, and where you are on it.
import { orbitView, project } from '@/lib/fly/hud/orbitGlobe';
import { orbitTimes } from '@/lib/fly/hud/holo';

export interface GlobeData { pos: [number, number, number]; vel: [number, number, number]; mu: number; radius: number; name: string; /** towards the sun, in the same axes */ sun?: [number, number, number] }
const km = (m: number) => `${Math.round(m / 1000).toLocaleString('en-US')} km`;

export default function OrbitGlobe({ d }: { d: GlobeData }) {
	const o = orbitView(d.pos, d.vel, d.mu, d.radius), spin = 0.6;
	const reach = Math.max(1.25 * d.radius, ...o.path.map((p) => Math.hypot(...p))), k = 62 / Math.min(reach, d.radius * 3);
	const at = (v: [number, number, number]) => { const p = project(v, spin); return { x: 75 + p.x * k, y: 72 + p.y * k, front: p.front }; };
	const lines = (pts: [number, number, number][], front: boolean) => pts.map(at).reduce((s, p, i, all) => (p.front === front && i && all[i - 1]!.front === front ? `${s} M${all[i - 1]!.x.toFixed(1)} ${all[i - 1]!.y.toFixed(1)} L${p.x.toFixed(1)} ${p.y.toFixed(1)}` : s), '');
	const ring = (lat: number) => Array.from({ length: 49 }, (_, i): [number, number, number] => { const a = (i / 48) * 2 * Math.PI, c = Math.cos(lat) * d.radius; return [c * Math.cos(a), c * Math.sin(a), Math.sin(lat) * d.radius]; });
	const meridian = (lon: number) => Array.from({ length: 49 }, (_, i): [number, number, number] => { const a = (i / 48) * 2 * Math.PI; return [Math.cos(a) * Math.cos(lon) * d.radius, Math.cos(a) * Math.sin(lon) * d.radius, Math.sin(a) * d.radius]; });
	const grid = [...[-1, -0.5, 0, 0.5, 1].map(ring), ...[0, 1, 2, 3].map((i) => meridian((i * Math.PI) / 4))];
	const t = d.sun && o.clear ? orbitTimes(d.mu, d.pos, d.vel, d.radius, d.sun) : null, mins = (s: number) => (s >= 5400 ? `${(s / 3600).toFixed(1)} h` : `${Math.max(1, Math.round(s / 60))} min`);
	const when = t ? `ROUND ${mins(t.period)}${t.change === null ? '' : ` · ${t.lit ? 'SUNSET' : 'SUNRISE'} ${mins(t.change)}`}` : '';
	const me = at(d.pos), col = o.clear ? '#7dffb0' : '#ffb26b';
	return (
		<svg viewBox="0 0 150 184" width={150} height={184} role="img" aria-label={`Orbit of ${d.name}: lowest ${km(o.low)}${o.high === null ? ', leaving' : `, highest ${km(o.high)}`}`}>
			<circle cx={75} cy={72} r={d.radius * k} fill="rgba(60,170,220,.10)" stroke="rgba(140,230,255,.8)" strokeWidth={1} />
			{grid.map((g, i) => <path key={i} d={lines(g, true)} stroke="rgba(130,220,250,.35)" strokeWidth={0.6} fill="none" />)}
			<path d={lines(o.path, false)} stroke={col} strokeWidth={0.8} strokeDasharray="2 3" fill="none" opacity={0.55} />
			<path d={lines(o.path, true)} stroke={col} strokeWidth={1.6} fill="none" style={{ filter: `drop-shadow(0 0 3px ${col})` }} />
			<circle cx={me.x} cy={me.y} r={3} fill="#fff" style={{ filter: 'drop-shadow(0 0 4px #fff)' }} />
			<text x={75} y={151} textAnchor="middle" fill="#e8fbff" fontSize="9" fontFamily="monospace">{d.name.toUpperCase()}</text>
			<text x={75} y={164} textAnchor="middle" fill={col} fontSize="9" fontFamily="monospace">{o.clear ? `LOW ${km(o.low)} · HIGH ${o.high === null ? 'open' : km(o.high)}` : 'PATH MEETS THE GROUND'}</text>
			<text x={75} y={177} textAnchor="middle" fill="#e8fbff" fontSize="9" fontFamily="monospace">{when}</text>
		</svg>
	);
}
