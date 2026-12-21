// src/components/fly/BandConsole.tsx - the ship's console on the Band: the same controls as the Ops panel, from your wrist.
'use client';
import React, { useEffect, useState } from 'react';
import { Box, Button, Flex, Text } from '@chakra-ui/react';
import { OpsConsole, type OpsActions } from './OpsPanel';
import type { OpsView } from './spaceOps';

export default function BandConsole() {
	const [ship, setShip] = useState<{ v: OpsView; a: OpsActions } | null>(null);
	useEffect(() => {
		const seen = (e: Event) => setShip((e as CustomEvent<{ v: OpsView; a: OpsActions } | null>).detail);
		window.addEventListener('fly:ops', seen); window.dispatchEvent(new CustomEvent('fly:opsask'));
		return () => window.removeEventListener('fly:ops', seen);
	}, []);
	if (!ship) return <Text fontSize="sm" opacity={0.8}>No ship in range. The console connects while you are flying or parked.</Text>;
	const press = (key: string) => { for (const t of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(t, { key, bubbles: true, cancelable: true })); };
	return (
		<Box fontSize="xs" data-testid="band-console">
			<Flex gap={1} wrap="wrap" mb={3}>
				{[['Guns (F)', 'f'], ['Ship lights (K)', 'k'], ['Faster time (.)', '.'], ['Slower time (,)', ','], ['Jump menu (J)', 'j']].map(([label, key]) => <Button key={key} size="xs" className="holo-btn" onClick={() => press(key!)}>{label}</Button>)}
			</Flex>
			<OpsConsole v={ship.v} a={ship.a} />
		</Box>
	);
}
