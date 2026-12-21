// src/components/fly/BandCheats.tsx - the cheats console on the Band: the same commands as the Vault terminal, as buttons.
'use client';
import React, { useState } from 'react';
import { Box, Button, Flex, Text } from '@chakra-ui/react';
import { cheat } from '@/lib/fly/game/career';
import { loadGame, saveGame } from '@/lib/fly/game/store';

const GROUPS: [string, [string, string][]][] = [
	['Money and ships', [['+10,000 cr', 'credits 10000'], ['+100,000 cr', 'credits 100000'], ['+1,000,000 cr', 'credits 1000000'], ['Unlock all ships', 'unlock all'], ['All paint free', 'paint free']]],
	['Invincible', [['No damage on', 'god'], ['No damage off', 'god off'], ['Endless fuel on', 'fuel'], ['Endless fuel off', 'fuel off'], ['Endless ammo on', 'ammo'], ['Endless ammo off', 'ammo off'], ['No heat on', 'heat'], ['No heat off', 'heat off']]],
	['World', [['Clear wanted level', 'wanted 0'], ['Authority loves me', 'rep authority 100'], ['Guild loves me', 'rep guild 100'], ['Skip 30 days', 'day +30']]],
];

export default function BandCheats() {
	const [said, setSaid] = useState('');
	const run = (line: string) => { try { const g = loadGame(), r = cheat(g, line); saveGame(g); setSaid(r.message); window.dispatchEvent(new CustomEvent('fly:cheat')); } catch (e) { setSaid((e as Error).message); } };
	return (
		<Box fontSize="xs" data-testid="band-cheats">
			{GROUPS.map(([title, items]) => <Box key={title} mb={3}><Text fontWeight={700} mb={1}>{title}</Text><Flex gap={1} wrap="wrap">{items.map(([label, line]) => <Button key={line} size="xs" className="holo-btn" onClick={() => run(line)}>{label}</Button>)}</Flex></Box>)}
			<Text role="status">{said}</Text>
		</Box>
	);
}
