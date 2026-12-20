'use client';
import { useEffect, useState } from 'react';
import { Box, Button, Flex, Text } from '@chakra-ui/react';
import { LEGS, NODES, feasible, plan } from '@/lib/fly/game/routeplan';
import { missionMarkers, stationsAt } from '@/lib/fly/game/mapmarks';
import { loadGame } from '@/lib/fly/game/store';
import { starMap } from '@/lib/fly/game/starmap';
const POS: Record<string, [number, number]> = { earth: [60, 150], leo: [130, 150], geo: [210, 90], 'moon-orbit': [330, 150], moon: [400, 150] };
const LABEL: Record<string, string> = { earth: 'Earth', leo: 'Low orbit', geo: 'Geostationary', 'moon-orbit': 'Moon orbit', moon: 'Moon surface' };
/** Full-page map: Earth–Moon schematic, click two nodes to plan a route. Open with the Band Map app or the fly:openmap event. */
export default function MapScreen({ onCourse }: { onCourse?: (dest: string) => void }) {
	const [open, setOpen] = useState(false), [from, setFrom] = useState('earth'), [to, setTo] = useState('moon'), [pick, setPick] = useState<'from' | 'to'>('to'), [dv, setDv] = useState(14.9), [view, setView] = useState<'route' | 'stars'>('route');
	useEffect(() => { const o = () => setOpen(true), k = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen((x) => { if (x) e.stopPropagation(); return false; }); }; window.addEventListener('fly:openmap', o); window.addEventListener('keydown', k, true); return () => { window.removeEventListener('fly:openmap', o); window.removeEventListener('keydown', k, true); }; }, []);
	if (!open) return null;
	const p = plan(LEGS, from, to), ok = feasible(p, dv * 1000), on = new Set(p?.legs.map((l) => `${l.from}>${l.to}`));
	const marks = missionMarkers(loadGame().active), jobsAt = (n: string) => marks.find((m) => m.node === n)?.jobs ?? [];
	const chart = view === 'stars' ? starMap(Date.now() / 86_400_000 + 2440587.5, 420) : null;
	const click = (n: string) => { if (pick === 'from') { setFrom(n); setPick('to'); } else { setTo(n); setPick('from'); } };
	return (<Box position="fixed" inset={0} zIndex={58} bg="rgba(2,8,16,.94)" color="#d6f4ff" p={4} overflowY="auto" role="dialog" aria-label="Map" data-testid="map-screen">
		<Flex justify="space-between" align="center"><Text fontWeight={800} fontSize="lg" className="holo-text">Map</Text><Button size="sm" className="holo-btn" onClick={() => setOpen(false)} data-testid="map-close">Close</Button></Flex>
		<Flex gap={2} my={2}><Button size="xs" className="holo-btn" aria-pressed={view === 'route'} onClick={() => setView('route')}>Earth–Moon</Button><Button size="xs" className="holo-btn" aria-pressed={view === 'stars'} onClick={() => setView('stars')} data-testid="map-stars">Solar system</Button></Flex>
		{chart && <svg viewBox="0 0 420 420" width="100%" style={{ maxWidth: 560 }} role="img" aria-label="Solar system today" data-testid="star-map">{chart.rings.map((r, i) => <circle key={i} cx={chart.centre} cy={chart.centre} r={r} fill="none" stroke="#2b4a66" />)}<circle cx={chart.centre} cy={chart.centre} r={6} fill="#ffd98a" />{chart.dots.map((d) => <g key={d.id}><circle cx={d.x} cy={d.y} r={4} fill="#8fb8ff" /><text x={d.x + 6} y={d.y + 3} fontSize="10" fill="#d6f4ff">{d.id}</text></g>)}</svg>}
		<Box display={view === 'route' ? 'block' : 'none'}>
		<Text fontSize="xs" opacity={0.75} mb={2}>Click a place to set the {pick === 'from' ? 'start' : 'destination'}. From {LABEL[from]} to {LABEL[to]}.</Text>
		<svg viewBox="0 0 460 220" width="100%" style={{ maxWidth: 720 }} role="img" aria-label="Earth to Moon route map">
			{LEGS.filter((l) => l.from < l.to).map((l) => { const a = POS[l.from], b = POS[l.to], hot = on.has(`${l.from}>${l.to}`) || on.has(`${l.to}>${l.from}`); return <line key={l.from + l.to} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={hot ? '#ffd27a' : '#2b5b70'} strokeWidth={hot ? 3 : 1.5} />; })}
			{NODES.map((n) => <g key={n} onClick={() => click(n)} style={{ cursor: 'pointer' }} role="button" tabIndex={0} aria-label={[LABEL[n], ...stationsAt(n), ...jobsAt(n).map((j) => `job: ${j}`)].join(', ')} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') click(n); }} data-testid={`map-node-${n}`}><circle cx={POS[n][0]} cy={POS[n][1]} r={n === from || n === to ? 11 : 8} fill={n === from ? '#6eebff' : n === to ? '#ffd27a' : '#0b2a3a'} stroke="#6eebff" /><text x={POS[n][0]} y={POS[n][1] + 26} fontSize="10" textAnchor="middle" fill="#d6f4ff">{LABEL[n]}</text>{stationsAt(n).length > 0 && <rect x={POS[n][0] + 9} y={POS[n][1] - 15} width={6} height={6} fill="#8fe388" />}{jobsAt(n).length > 0 && <text x={POS[n][0]} y={POS[n][1] - 17} fontSize="11" textAnchor="middle" fill="#ffd27a" data-testid={`map-jobs-${n}`}>◆ {jobsAt(n).length}</text>}</g>)}
		</svg>
		<Flex gap={2} align="center" mb={2} fontSize="sm"><Text>Ship Δv km/s</Text><input type="number" min={0} step={0.1} value={dv} onChange={(e) => setDv(Math.max(0, +e.target.value || 0))} aria-label="Ship delta-v in km/s" style={{ width: 70, background: 'rgba(0,0,0,.5)', color: 'inherit', border: '1px solid rgba(110,220,255,.4)', borderRadius: 6, padding: '2px 4px' }} /></Flex>
		<Box fontSize="xs" mb={2} data-testid="map-marks">{NODES.filter((n) => stationsAt(n).length || jobsAt(n).length).map((n) => <Text key={n}><b>{LABEL[n]}:</b> {[...stationsAt(n), ...jobsAt(n).map((j) => `◆ ${j}`)].join(' · ')}</Text>)}</Box>
		{p ? <Box data-testid="map-plan" fontSize="sm"><Text fontWeight={700}>{p.path.map((n) => LABEL[n]).join(' → ')}</Text><Text>Δv {(p.dv / 1000).toFixed(1)} km/s · {p.hours.toFixed(1)} h</Text><Text color={ok ? 'green.300' : 'red.300'} role="status">{ok ? 'Ship can make it (10% reserve).' : 'Not enough Δv with a 10% reserve.'}</Text>{ok && onCourse && <Button size="sm" mt={1} className="holo-btn" onClick={() => { onCourse(to); setOpen(false); }}>Set course</Button>}</Box> : <Text color="red.300">No route.</Text>}
		</Box>
	</Box>);
}
