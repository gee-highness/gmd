'use client';
// src/components/fly/NewGameSteps.tsx - the rest of a new game after the welcome form: your character, then your first ship (always free).
import { useEffect, useState } from 'react';
import { Box, Button, Flex, Heading, Text } from '@chakra-ui/react';
import { FLEET } from '@/lib/fly/game/fleet';
import ShipThumb from './ShipThumb';
import { loadGame, saveGame } from '@/lib/fly/game/store';

/** The small ships a new pilot may take as their first, at no cost. */
export const STARTER_SHIPS = FLEET.filter((s) => s.tier <= 1);

export default function NewGameSteps({ onDone }: { onDone: () => void }) {
	const [step, setStep] = useState<'character' | 'ship'>('character');
	useEffect(() => {
		const closed = () => setStep('ship');
		window.addEventListener('fly:characterClosed', closed);
		window.dispatchEvent(new CustomEvent('fly:character'));
		return () => window.removeEventListener('fly:characterClosed', closed);
	}, []);
	const pick = (id: string) => {
		try {
			const g = loadGame();
			if (!g.hangar.owned.includes(id)) g.hangar.owned.push(id);
			g.hangar.selected = id;
			g.hangar.fuel[id] = FLEET.find((s) => s.id === id)?.fuelCapacity ?? 100;
			saveGame(g);
		} catch { /* storage unavailable: you fly the Kestrel */ }
		onDone();
	};
	if (step === 'character') return <Box position="fixed" inset={0} bg="#040b14" data-testid="newgame-character" />;
	return (
		<Flex position="fixed" inset={0} zIndex={40} direction="column" align="center" justify="center" gap={4} p={4} overflowY="auto" bg="#040b14" data-testid="newgame-ship" data-padnav="1">
			<Heading className="holo-text" size="md">Your first ship</Heading>
			<Text fontSize="sm" color="content.muted">It is yours, free. It waits on the lift under your home pad.</Text>
			<Flex gap={3} wrap="wrap" justify="center">
				{STARTER_SHIPS.map((s) => (
					<Box key={s.id} className="holo" p={4} borderRadius="lg" w="240px">
						<Flex justify="center" mb={2}><ShipThumb id={s.id} name={s.name} w={210} h={128} /></Flex>
						<Text className="holo-text" fontWeight={800}>{s.name}</Text>
						<Text fontSize="xs" color="content.muted" minH="34px">{s.blurb}</Text>
						<Text fontSize="xs" mb={3}>{s.crew} seat{s.crew > 1 ? 's' : ''} · {s.cargoT} t cargo</Text>
						<Button className="holo-btn" size="sm" w="100%" onClick={() => pick(s.id)} data-testid={`newgame-ship-${s.id}`}>Take the {s.name}</Button>
					</Box>
				))}
			</Flex>
		</Flex>
	);
}
