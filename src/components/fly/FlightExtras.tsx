// src/components/fly/FlightExtras.tsx - what the old Earth scene's pause menu had and the one scene did not: the logbook (badges and recent flights)
// and the assist and display settings. Self-contained: it reads and writes the same saved settings, and tells the flight scene what changed.
'use client';
import React, { useState } from 'react';
import { Box, Button, Checkbox, Flex, Select, Stack, Text } from '@chakra-ui/react';
import { computeBadges, loadAchievements } from '@/lib/fly/achievements';
import { loadLog } from '@/lib/fly/log';
import { placeById } from '@/lib/fly/earth/places';
import { loadSettings, updateSettings, type FlySettings } from '@/lib/fly/settings';

const panel = { background: 'linear-gradient(160deg, rgba(8,28,44,.97), rgba(4,14,26,.98))', border: '1px solid rgba(110,220,255,.35)' };

export default function FlightExtras({ which, onClose, onSettings }: { which: 'log' | 'assists' | null; onClose: () => void; onSettings: (s: FlySettings) => void }) {
	const [s, setS] = useState<FlySettings>(() => loadSettings());
	if (!which) return null;
	const set = (patch: Partial<FlySettings>) => { const next = updateSettings(patch); setS(next); onSettings(next); };
	const preset = (r: FlySettings['reality']) => set({ reality: r, hoverAssist: r !== 'strict', levelAssist: r !== 'strict' });
	const log = which === 'log' ? loadLog().slice().reverse().slice(0, 10) : [], badges = which === 'log' ? computeBadges(loadAchievements()) : [];
	return (
		<Flex position="fixed" inset={0} zIndex={60} align="center" justify="center" bg="blackAlpha.700" data-testid={`extras-${which}`}>
			<Box className="holo-panel" style={panel} p={5} w="min(92vw, 480px)" maxH="80vh" overflowY="auto" role="dialog" aria-modal="true" aria-label={which === 'log' ? 'Logbook' : 'Assists'}>
				{which === 'log' ? <>
					<Text fontWeight={800} mb={3}>LOGBOOK</Text>
					<Stack spacing={1} mb={4}>{badges.map((b) => <Flex key={b.id} justify="space-between" fontSize="sm"><Text opacity={b.achieved ? 1 : 0.55}>{b.achieved ? '✓' : '○'} {b.label}</Text>{b.progress && <Text fontSize="xs" opacity={0.6}>{b.progress}</Text>}</Flex>)}</Stack>
					<Text fontSize="sm" fontWeight={700} mb={1}>Recent flights</Text>
					{log.length === 0 && <Text fontSize="sm" opacity={0.6}>No landings recorded yet.</Text>}
					<Stack spacing={1} fontSize="xs" fontFamily="mono">{log.map((e, i) => <Flex key={i} justify="space-between" color={e.kind === 'crash' ? '#ff9a9a' : e.kind === 'rough' ? '#ffc680' : undefined}><Text>{e.kind.toUpperCase()}{e.place ? ` · ${placeById(e.place)?.name.split(',')[0] ?? e.place}` : ''}</Text><Text>{e.touchdownSpeed.toFixed(1)} m/s · {e.distanceKm.toFixed(0)} km · {(e.flightTimeS / 60).toFixed(1)} min</Text></Flex>)}</Stack>
				</> : <>
					<Text fontWeight={800} mb={3}>ASSISTS AND DISPLAY</Text>
					<Stack spacing={2} fontSize="sm">
						<Flex gap={2} align="center"><Text flex="1">Flight realism</Text><Select size="sm" w="170px" value={s.reality} onChange={(e) => preset(e.target.value as FlySettings['reality'])} aria-label="Flight realism"><option value="cinematic">Easy</option><option value="physical">Physical</option><option value="strict">Strict (no assists)</option></Select></Flex>
						<Checkbox isChecked={s.hoverAssist} onChange={(e) => set({ hoverAssist: e.target.checked })}>Hover assist (H)</Checkbox>
						<Checkbox isChecked={s.levelAssist} onChange={(e) => set({ levelAssist: e.target.checked })}>Level the ship when you let go</Checkbox>
						<Checkbox isChecked={s.buildingsOn} onChange={(e) => set({ buildingsOn: e.target.checked })}>Buildings</Checkbox>
						<Checkbox isChecked={s.imageryOn} onChange={(e) => set({ imageryOn: e.target.checked })}>Satellite colour on the ground</Checkbox>
						<Flex gap={2} align="center"><Text flex="1">Reduced motion</Text><Select size="sm" w="170px" value={s.reducedMotion} onChange={(e) => set({ reducedMotion: e.target.value as FlySettings['reducedMotion'] })} aria-label="Reduced motion"><option value="auto">Follow the system</option><option value="on">On</option><option value="off">Off</option></Select></Flex>
					</Stack>
				</>}
				<Button mt={4} className="holo-btn" onClick={onClose}>Close</Button>
			</Box>
		</Flex>
	);
}
