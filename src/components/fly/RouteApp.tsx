'use client';
import { useState } from 'react';
import { Box, Button, Flex, Text } from '@chakra-ui/react';
import { LEGS, NODES, feasible, plan } from '@/lib/fly/game/routeplan';
/** Band app: pick start and goal, cheapest or fastest, see Δv/time and whether the ship can make it. */
export default function RouteApp({ onCourse }: { onCourse?: (dest: string) => void }) {
	const [from, setFrom] = useState('earth'), [to, setTo] = useState('moon'), [by, setBy] = useState<'dv' | 'hours'>('dv'), [dvKms, setDv] = useState(14.9);
	const p = plan(LEGS, from, to, by), ok = feasible(p, dvKms * 1000);
	const sel = (v: string, on: (x: string) => void, l: string) => <select value={v} onChange={(e) => on(e.target.value)} aria-label={l} style={{ background: 'rgba(0,0,0,.5)', color: 'inherit', border: '1px solid rgba(110,220,255,.4)', borderRadius: 6, padding: '2px 4px' }}>{NODES.map((n) => <option key={n} value={n}>{n}</option>)}</select>;
	return (<Box fontSize="xs" data-testid="route-app">
		<Flex gap={2} align="center" wrap="wrap">{sel(from, setFrom, 'From')}<Text>→</Text>{sel(to, setTo, 'To')}<Button size="xs" className="holo-btn" onClick={() => setBy(by === 'dv' ? 'hours' : 'dv')}>{by === 'dv' ? 'Cheapest' : 'Fastest'}</Button></Flex>
		<Flex gap={2} mt={2} align="center"><Text>Ship Δv km/s</Text><input type="number" min={0} step={0.1} value={dvKms} onChange={(e) => setDv(Math.max(0, +e.target.value || 0))} aria-label="Ship delta-v in km/s" style={{ width: 70, background: 'rgba(0,0,0,.5)', color: 'inherit', border: '1px solid rgba(110,220,255,.4)', borderRadius: 6, padding: '2px 4px' }} /></Flex>
		{p ? <Box mt={2} data-testid="route-plan"><Text fontWeight={700}>{p.path.join(' → ')}</Text><Text>Δv {(p.dv / 1000).toFixed(1)} km/s · {p.hours.toFixed(1)} h</Text><Text color={ok ? 'green.300' : 'red.300'} role="status">{ok ? 'Ship can make it (10% reserve).' : 'Not enough Δv with a 10% reserve.'}</Text>{ok && onCourse && <Button size="xs" mt={1} className="holo-btn" onClick={() => onCourse(to)}>Set course</Button>}</Box> : <Text mt={2} color="red.300">No route.</Text>}
	</Box>);
}
