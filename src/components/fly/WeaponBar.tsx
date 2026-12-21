// src/components/fly/WeaponBar.tsx - the weapons, always to hand in flight: click one, or press its key.
'use client';
import React from 'react';
import { Button, Flex, Text } from '@chakra-ui/react';

const press = (key: string) => { for (const t of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(t, { key, bubbles: true, cancelable: true })); };

export default function WeaponBar({ missiles, decoys }: { missiles: number; decoys: number }) {
	const items = [{ key: 'f', icon: '⁍', label: 'Guns' }, { key: ']', icon: '➤', label: `Missile ${missiles}` }, { key: '=', icon: '✳', label: `Decoys ${decoys}` }, { key: 't', icon: '◎', label: 'Target' }];
	return (
		<Flex position="absolute" right="12px" top="50%" transform="translateY(-50%)" direction="column" gap={2} zIndex={20} data-testid="weapon-bar">
			{items.map((i) => (
				<Button key={i.key} size="sm" w="118px" justifyContent="flex-start" className="holo-btn" onClick={(e) => { if (i.key === 't') window.dispatchEvent(new CustomEvent('fly:target')); else press(i.key); e.currentTarget.blur(); /* Space must not press it again */ }} aria-label={`${i.label} (${i.key.toUpperCase()})`}>
					<Text as="span" mr={2}>{i.icon}</Text><Text as="span" flex="1" textAlign="left">{i.label}</Text><Text as="span" opacity={0.6} fontSize="xs">{i.key.toUpperCase()}</Text>
				</Button>
			))}
		</Flex>
	);
}
