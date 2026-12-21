'use client';
// The ship's operations: traffic control, weapons, the mining beam, contracts, and the counters inside a station.
import { useState } from 'react';
import { Box, Button, Flex, Text } from '@chakra-ui/react';
import { buyPrice, commodity, sellPrice } from '@/lib/fly/game/economy';
import { marketOf, trade } from '@/lib/fly/game/career';
import { loadGame, saveGame } from '@/lib/fly/game/store';
import { ORE_PRICE, type OpsView } from './spaceOps';
import { BAND } from '@/lib/fly/game/mining';
import type { Job } from '@/lib/fly/game/jobs';

export interface OpsActions {
	call: () => void; hangar: () => void; fire: () => void; decoy: () => void; mine: (on: boolean) => void; accept: (j: Job) => void; drop: (id: string) => void; loadCrate: () => void;
	sellOre: () => void; payFine: () => void; rearm: () => void; repair: () => void; refuel: () => void; enter: () => void; leave: () => void; say: (t: string) => void;
}
const B = (p: { onClick: () => void; children: React.ReactNode; off?: boolean; id?: string }) => <Button size="xs" className="holo-btn" onClick={p.onClick} isDisabled={p.off} data-testid={p.id}>{p.children}</Button>;

function Jobs({ v, a }: { v: OpsView; a: OpsActions }) {
	return (<Box data-testid="ops-jobs">
		{v.jobs.length === 0 && <Text opacity={0.7}>No contracts taken.</Text>}
		{v.jobs.map((j) => <Flex key={j.id} gap={1} align="center" mt={1}><Text flex={1}>{j.title} · {j.pay.toLocaleString()} cr{j.kind === 'mining' ? ` · ${Math.floor(j.done)}/${j.need} kg` : j.kind === 'delivery' && j.loading ? ` · ${j.loading} to load` : j.need > 1 ? ` · ${j.done}/${j.need}` : ''}</Text>
			{j.kind === 'delivery' && !!j.loading && v.canBoard && <B onClick={a.loadCrate}>Load</B>}<B onClick={() => a.drop(j.id)}>Drop</B></Flex>)}
		{v.offers.length > 0 && <Text mt={2} fontWeight={700}>Offered here</Text>}
		{v.offers.map((j) => <Flex key={j.id} gap={1} align="center" mt={1}><Text flex={1}>{j.title} · {j.pay.toLocaleString()} cr</Text><B onClick={() => a.accept(j)} id="ops-accept">Take</B></Flex>)}
		{v.offers.length === 0 && !v.canBoard && <Text opacity={0.7} mt={1}>Dock or land at a settlement to see work.</Text>}
	</Box>);
}

function Market({ place, a }: { place: string; a: OpsActions }) {
	const [, setN] = useState(0);
	const deal = (kind: 'buy' | 'sell', id: string) => { try { const g = loadGame(); trade[kind](g, place, id, 1); saveGame(g); } catch (e) { a.say((e as Error).message); } setN((n) => n + 1); };
	const g = loadGame(), m = marketOf(g, place);
	return (<Box>{Object.keys(m.stock).filter((id) => commodity(id)).slice(0, 8).map((id) => <Flex key={id} gap={1} align="center" mt={1}>
		<Text flex={1}>{commodity(id)!.name} · hold {g.cargo[id] ?? 0}</Text>
		<B onClick={() => deal('buy', id)}>Buy {Math.round(buyPrice(m, id))}</B><B onClick={() => deal('sell', id)} off={!g.cargo[id]}>Sell {Math.round(sellPrice(m, id))}</B></Flex>)}</Box>);
}

/** Traffic control, weapons, the mining beam and contracts: shown by the Ops button and on the Band. */
export function OpsConsole({ v, a }: { v: OpsView; a: OpsActions }) {
	return (<>
			{v.tower && <Box mb={2}><Text fontWeight={700}>{v.tower.name} control · {v.tower.phase === 'idle' ? 'not called' : v.tower.phase === 'queued' ? 'waiting for a pad' : `pad ${v.tower.pad}`} · {(v.range / 1000).toFixed(1)} km</Text>
				<Flex gap={1} mt={1}><B onClick={a.call} id="ops-call">Call control</B>{(v.tower.phase === 'down' || v.tower.phase === 'hangared') && <B onClick={a.hangar} id="ops-hangar">{v.tower.phase === 'hangared' ? 'Bring ship out' : 'Put in hangar'}</B>}</Flex></Box>}
			{v.canBoard && <Box mb={2}><B onClick={a.enter} id="ops-enter">Go inside</B></Box>}
			{!v.earth && <><Text fontWeight={700}>Weapons · {v.missiles} missiles · {v.decoys} decoys</Text>
			<Flex gap={1} mt={1} mb={2}><B onClick={a.fire} id="ops-fire">Fire missile (])</B><B onClick={a.decoy} id="ops-decoy">Decoys (=)</B></Flex></>}
			{v.landed && !v.earth && <Box mb={2}><Text fontWeight={700}>Mining beam · {Math.round(v.drill.rock)} kg left in the rock · {v.ore} kg in the hold</Text>
				<Box position="relative" h="10px" mt={1} bg="whiteAlpha.200" borderRadius="3px" data-testid="drill-gauge"><Box position="absolute" top={0} bottom={0} left={`${BAND.low * 100}%`} w={`${(BAND.high - BAND.low) * 100}%`} bg="rgba(125,255,176,.35)" /><Box h="100%" w={`${Math.min(100, v.drill.heat * 100)}%`} bg={v.drill.hot ? '#ff7d7d' : '#ffb454'} borderRadius="3px" opacity={0.85} /></Box>
				<Box mt={1}><Button size="xs" className="holo-btn" isDisabled={v.drill.hot || v.drill.rock <= 0} onPointerDown={() => a.mine(true)} onPointerUp={() => a.mine(false)} onPointerLeave={() => a.mine(false)} data-testid="ops-mine">{v.drill.hot ? 'Cooling…' : 'Hold to fire the beam'}</Button></Box></Box>}
			<Text fontWeight={700}>Contracts</Text><Jobs v={v} a={a} />
			{v.stars > 0 && <Box mt={2}><B onClick={a.payFine}>Pay fine {v.fine.toLocaleString()} cr</B></Box>}
	</>);
}

export default function OpsPanel({ v, a }: { v: OpsView; a: OpsActions }) {
	const [open, setOpen] = useState(false);
	if (v.inHall) return (<>
		<Box position="fixed" top="8px" left="50%" transform="translateX(-50%)" zIndex={12} textAlign="center" fontSize="xs"><Box className="holo" px={4} py={2}>
			<Text fontWeight={800}>{v.counter ? v.counter.name : 'Concourse'}</Text><Text opacity={0.7}>WASD walks · drag looks · {v.credits.toLocaleString()} cr</Text>
		</Box></Box>
		{v.counter && <Box position="fixed" right="8px" top="60px" zIndex={12} w="min(300px, 90vw)" maxH="70vh" overflowY="auto"><Box className="holo" p={3} fontSize="xs" data-testid="counter-panel">
			{v.counter.id === 'market' && v.place && <><Market place={v.place} a={a} /><Box mt={2}><B onClick={a.sellOre} off={!v.ore}>Sell {v.ore} kg ore ({(v.ore * ORE_PRICE).toLocaleString()} cr)</B></Box></>}
			{v.counter.id === 'services' && <Flex direction="column" gap={2}>{!v.earth && <B onClick={a.repair}>Repair the ship</B>}<B onClick={a.refuel}>Refuel</B>{!v.earth && <B onClick={a.rearm}>Rearm ({v.missiles} missiles, {v.decoys} decoys)</B>}</Flex>}
			{v.counter.id === 'jobs' && <Jobs v={v} a={a} />}
			{v.counter.id === 'law' && <><Text>{v.stars ? `Wanted level ${v.stars}. Fine: ${v.fine.toLocaleString()} cr` : 'Your record is clear.'}</Text>{v.stars > 0 && <Box mt={2}><B onClick={a.payFine}>Pay the fine</B></Box>}</>}
			{v.counter.id === 'airlock' && <B onClick={a.leave} id="ops-board">Back aboard your ship</B>}
		</Box></Box>}
		<Box position="fixed" left="262px" bottom="10px" zIndex={12}><B onClick={a.leave} id="ops-leave">Back to ship</B></Box>
	</>);
	const hot = v.stars > 0 || v.incoming > 0;
	return (<>
		{hot && <Box position="fixed" top="8px" left="50%" transform="translateX(-50%)" zIndex={9} fontSize="xs" textAlign="center"><Box className="holo" px={3} py={1} data-testid="ops-alert">
			{v.stars > 0 && <Text color="#ffb4a2" fontWeight={800}>WANTED {'★'.repeat(v.stars)}{'☆'.repeat(5 - v.stars)}</Text>}
			{v.incoming > 0 && <Flex gap={2} align="center"><Text color="#ff7d7d" fontWeight={800}>MISSILE INBOUND × {v.incoming}</Text><B onClick={a.decoy}>Decoys (=)</B></Flex>}
		</Box></Box>}
		<Box position="fixed" right="8px" bottom="10px" zIndex={12}><B onClick={() => setOpen((o) => !o)} id="ops-toggle">Ops{v.jobs.length ? ` (${v.jobs.length})` : ''}</B></Box>
		{open && <Box position="fixed" right="8px" bottom="44px" zIndex={12} w="min(320px, 92vw)" maxH="60vh" overflowY="auto"><Box className="holo" p={3} fontSize="xs" data-testid="ops-panel">
			<OpsConsole v={v} a={a} />
		</Box></Box>}
	</>);
}
