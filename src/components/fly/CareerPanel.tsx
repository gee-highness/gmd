// Career tab: statistics, achievements, log, difficulty, hints and cheats (cheating switches achievements off).
'use client';
import React, { useState } from 'react';
import { Box, Button, Flex, Select, SimpleGrid, Switch, Text } from '@chakra-ui/react';
import type { Save } from '@/lib/fly/game/career';
import { ACHIEVEMENTS, CHEATS, DIFFICULTIES, cheat, difficultyById, newCareer, progress } from '@/lib/fly/game/progress';
export default function CareerPanel({ save, act }: { save: Save; act: (f: (g: Save) => string | null | void) => void }) {
	const c = save.career ?? newCareer(), st = c.stats, pr = progress(c), d = difficultyById(c.difficulty), [showCheats, setShow] = useState(false);
	const edit = (f: (k: typeof c) => string | void) => act((g) => { g.career ??= newCareer(); return f(g.career) ?? null; });
	const hrs = (st.flightSeconds / 3600).toFixed(1);
	return (
		<Box data-testid="career-tab">
			<Text fontWeight="bold">Career · {pr.done}/{pr.total} achievements ({pr.percent}%){st.cheated ? ' · cheats used, achievements paused' : ''}</Text>
			<SimpleGrid columns={[2, 3, 4]} spacing={2} my={2} fontSize="sm">
				{([['Landings', st.landings], ['Crashes', st.crashes], ['Contracts', st.contracts], ['Salvaged', st.salvaged], ['Docked', st.docked], ['Rescues', st.rescues], ['Hours flown', hrs], ['Distance', `${Math.round(st.distanceKm).toLocaleString('en')} km`], ['Top speed', `${(st.maxSpeed / 1000).toFixed(1)} km/s`], ['Worlds', st.planetsVisited.length], ['Earned', `${st.creditsEarned.toLocaleString('en')} cr`], ['Crew hired', st.crewHired]] as [string, string | number][]).map(([k, v]) => <Box key={k} p={2} borderWidth="1px" borderColor="whiteAlpha.300" borderRadius="md"><Text fontSize="xs" opacity={0.7}>{k}</Text><Text fontWeight="bold">{v}</Text></Box>)}
			</SimpleGrid>
			<Flex gap={2} align="center" wrap="wrap" my={2}>
				<Text fontSize="sm">Difficulty</Text>
				<Select size="xs" w="auto" value={c.difficulty} onChange={(e) => edit((k) => { k.difficulty = e.target.value; })} data-testid="difficulty">{DIFFICULTIES.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select>
				<Text fontSize="xs" opacity={0.8}>{d.blurb}</Text>
				<Flex align="center" gap={1}><Text fontSize="sm">Hints</Text><Switch size="sm" isChecked={c.hints} onChange={(e) => edit((k) => { k.hints = e.target.checked; })} /></Flex>
				<Button size="xs" variant="ghost" onClick={() => setShow(!showCheats)}>{showCheats ? 'Hide cheats' : 'Cheats'}</Button>
			</Flex>
			{showCheats && <Flex gap={1} wrap="wrap" my={1} data-testid="cheats">{CHEATS.map((ch) => <Button key={ch} size="xs" variant="outline" onClick={() => act((g) => { g.career ??= newCareer(); cheat(g.career, ch, Math.floor(g.day)); if (ch === 'credits') g.credits += 100000; if (ch === 'unlock-all-ships') return 'Fleet unlock is applied in the Fleet tab'; return `${ch} applied; achievements paused`; })}>{ch}</Button>)}</Flex>}
			<SimpleGrid columns={[1, 2]} spacing={1} fontSize="sm">
				{ACHIEVEMENTS.filter((a) => !a.hidden || c.unlocked[a.id]).map((a) => { const on = c.unlocked[a.id] !== undefined; return <Box key={a.id} p={2} borderWidth="1px" borderColor={on ? 'cyan.300' : 'whiteAlpha.200'} borderRadius="md" opacity={on ? 1 : 0.55}><Text fontWeight="bold">{on ? '★ ' : ''}{a.name}</Text><Text fontSize="xs">{a.desc}</Text></Box>; })}
			</SimpleGrid>
			<Text fontWeight="bold" mt={3}>Log</Text>
			<Box maxH="160px" overflowY="auto" fontSize="xs" data-testid="career-log">{[...c.log].reverse().slice(0, 50).map((l, i) => <Text key={i}>Day {Math.floor(l.at)} · {l.text}</Text>)}{!c.log.length && <Text opacity={0.6}>Nothing yet. Go fly.</Text>}</Box>
		</Box>
	);
}
