'use client';
import { useEffect, useState } from 'react';
import { Box, Flex, Text } from '@chakra-ui/react';
import { FACTIONS } from '@/lib/fly/game/factions';
import { loadGame } from '@/lib/fly/game/store';
import type { Save } from '@/lib/fly/game/career';
/** Band app: active contracts, delivered count, earnings and faction reputation (-100..100). */
export default function LogApp() {
	const [g, setG] = useState<Save | null>(null);
	useEffect(() => { try { setG(loadGame()); } catch { /* none */ } }, []);
	if (!g) return <Text fontSize="xs" opacity={0.7}>No save yet.</Text>;
	return (<Box fontSize="xs" data-testid="log-app">
		<Text fontWeight={800}>Contracts</Text>
		{g.active.length ? g.active.map((m) => <Flex key={m.id} justify="space-between" gap={2}><Text>{m.title}</Text><Text opacity={0.8}>{m.payout} cr</Text></Flex>) : <Text opacity={0.7}>No active contracts. Take one at a terminal.</Text>}
		<Text mt={1} opacity={0.85}>Delivered {g.done} · earned {g.earned.toLocaleString()} cr · balance {g.credits.toLocaleString()} cr</Text>
		<Text fontWeight={800} mt={3}>Reputation</Text>
		{FACTIONS.map((f) => { const v = Math.max(-100, Math.min(100, g.rep?.[f.id] ?? 0)); return (<Box key={f.id} mt={1} title={f.blurb}>
			<Flex justify="space-between"><Text>{f.name}</Text><Text>{v}</Text></Flex>
			<Box h="4px" bg="whiteAlpha.200" borderRadius={2} position="relative"><Box position="absolute" top={0} h="100%" borderRadius={2} bg={v >= 0 ? 'cyan.300' : 'red.400'} style={{ left: v >= 0 ? '50%' : `${50 + v / 2}%`, width: `${Math.abs(v) / 2}%` }} /></Box></Box>); })}
	</Box>);
}
