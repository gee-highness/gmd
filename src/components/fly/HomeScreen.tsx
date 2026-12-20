'use client';
import { useState } from 'react';
import { Box, Button, Flex, Heading, Text } from '@chakra-ui/react';
import { listSlots } from '@/lib/fly/menu/saveslots';
import { loadGame } from '@/lib/fly/game/store';
import { setHandoff } from '@/lib/fly/sim/handoff';
import { ORBIT_KM } from '@/lib/fly/game/ownstation';
import { jdFromUnixMs } from '@/lib/astro/julian';
/** Title screen (open with ?screen=home): Continue, New game, Load, Fly over Earth, Settings, About. */
export default function HomeScreen({ onContinue, onEarth, onNew, onStation }: { onContinue: () => void; onEarth: () => void; onNew: () => void; onStation?: () => void }) {
	const [confirm, setConfirm] = useState(false);
	let hasSave = false; try { hasSave = !!localStorage.getItem('fly.save.v2') || listSlots(localStorage).some((s) => !!s); } catch { /* none */ }
	let station = ''; try { station = loadGame().station?.name ?? ''; } catch { /* none */ }
	const menu = () => document.querySelector<HTMLElement>('[data-testid=menu-toggle]')?.click();
	const tab = (name: string) => { menu(); setTimeout(() => [...document.querySelectorAll<HTMLButtonElement>('[data-testid=menu] button')].find((b) => b.textContent?.trim().toLowerCase() === name)?.click(), 120); };
	return (<Flex position="fixed" inset={0} zIndex={50} align="center" justify="center" direction="column" gap={3} data-testid="home" data-padnav="1" style={{ background: 'radial-gradient(ellipse at 50% 40%, rgba(6,40,60,.92), rgba(2,6,14,.97))', color: '#d6f4ff' }}>
		<Heading className="holo-text" size="2xl">2185</Heading><Text fontSize="sm" opacity={0.8}>Earth to the Moon and beyond. Offline. Saved on this device.</Text>
		<Flex direction="column" gap={2} w="min(260px, 80vw)">
			<Button className="holo-btn" onClick={onContinue} isDisabled={!hasSave} data-testid="home-continue">Continue</Button>
			{!confirm ? <Button className="holo-btn" onClick={() => setConfirm(true)} data-testid="home-new">New game</Button> : <Box p={2} borderRadius="md" bg="whiteAlpha.100" fontSize="xs"><Text mb={1}>Start over? Your current save stays in its slot only if you saved it.</Text><Flex gap={2}><Button size="xs" colorScheme="red" onClick={onNew} data-testid="home-new-yes">Start over</Button><Button size="xs" variant="ghost" onClick={() => setConfirm(false)}>Cancel</Button></Flex></Box>}
			<Button className="holo-btn" onClick={() => tab('saves')} data-testid="home-load">Load</Button>
			{station && onStation && <Button className="holo-btn" onClick={() => { setHandoff({ kind: 'start', body: 'Earth', altKm: ORBIT_KM, jd: jdFromUnixMs(Date.now()), own: true }); onStation(); }} data-testid="home-station">Launch from {station}</Button>}
			<Button className="holo-btn" onClick={onEarth}>Fly over Earth</Button>
			<Button className="holo-btn" onClick={() => tab('settings')}>Settings</Button>
			<Button className="holo-btn" onClick={() => tab('about')}>About</Button>
		</Flex>
	</Flex>);
}
