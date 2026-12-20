'use client';
// Band app: own a space station in Earth orbit, fit it out, and launch from it.
import { useState } from 'react';
import { Box, Button, Flex, Input, Text } from '@chakra-ui/react';
import { KINDS, MODULES, ORBIT_KM, buyModule, buyStation, has, renameStation } from '@/lib/fly/game/ownstation';
import { loadGame, saveGame } from '@/lib/fly/game/store';
import { setHandoff } from '@/lib/fly/sim/handoff';
import { jdFromUnixMs } from '@/lib/astro/julian';
import type { StationKind } from '@/lib/fly/ship/stations';

export default function StationApp({ onLaunch }: { onLaunch: () => void }) {
	const [, bump] = useState(0), [name, setName] = useState(''), [msg, setMsg] = useState('');
	const g = loadGame(), st = g.station;
	const act = (fn: (s: typeof g) => string | null | void) => { const e = fn(g); if (!e) saveGame(g); setMsg(e || ''); bump((n) => n + 1); };
	const launch = () => { setHandoff({ kind: 'start', body: 'Earth', altKm: ORBIT_KM, jd: jdFromUnixMs(Date.now()), own: true }); onLaunch(); };
	if (!st) return (<Box data-testid="station-app">
		<Text mb={2}>You do not own a station yet. Pick one, name it, and it will circle the Earth at {ORBIT_KM} km. You have {g.credits.toLocaleString()} cr.</Text>
		<Input size="sm" mb={2} value={name} maxLength={24} onChange={(e) => setName(e.target.value)} placeholder="Station name" />
		{KINDS.map((k) => <Flex key={k.kind} justify="space-between" align="center" mb={2} p={2} border="1px solid rgba(110,220,255,.25)" borderRadius={8}><Box><Text fontWeight={700}>{k.name}</Text><Text fontSize="xs" opacity={0.75}>{k.blurb}</Text></Box><Button size="xs" className="holo-btn" isDisabled={g.credits < k.price} onClick={() => act((s) => buyStation(s, k.kind as StationKind, name, Math.floor(s.day)))} data-testid={`buy-station-${k.kind}`}>{k.price.toLocaleString()} cr</Button></Flex>)}
		{msg && <Text fontSize="xs" color="#ffb0a0">{msg}</Text>}
	</Box>);
	return (<Box data-testid="station-app">
		<Flex gap={1} mb={2}><Input size="sm" defaultValue={st.name} maxLength={24} onBlur={(e) => act((s) => renameStation(s, e.target.value))} aria-label="Station name" /></Flex>
		<Text fontSize="xs" opacity={0.75} mb={2}>{KINDS.find((k) => k.kind === st.kind)?.name} in orbit at {ORBIT_KM} km · {g.credits.toLocaleString()} cr</Text>
		<Button size="sm" className="holo-btn" mb={3} onClick={launch} data-testid="launch-station">Launch from {st.name}</Button>
		{MODULES.filter((m) => m.id !== 'dock').map((m) => <Flex key={m.id} justify="space-between" align="center" mb={2}><Box><Text fontWeight={700}>{m.name}</Text><Text fontSize="xs" opacity={0.75}>{m.blurb}</Text></Box>{has(g, m.id) ? <Text fontSize="xs" color="#9fe9ff">fitted</Text> : <Button size="xs" className="holo-btn" isDisabled={g.credits < m.price} onClick={() => act((s) => buyModule(s, m.id))}>{m.price.toLocaleString()} cr</Button>}</Flex>)}
		{msg && <Text fontSize="xs" color="#ffb0a0">{msg}</Text>}
	</Box>);
}
