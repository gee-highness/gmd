// src/components/fly/Welcome.tsx
'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Box, Button, Flex, Heading, Input, Text } from '@chakra-ui/react';
import { HUBS, type Hub, hubForCountry, nearestHub, searchCountries } from '@/lib/fly/earth/hubs';
import { updateSettings } from '@/lib/fly/settings';
import { DIFFICULTY, REQUIRED_CONTROLS, canStart, cleanCallsign, controlsDone, newDraft, summary, validate, type Difficulty } from '@/lib/fly/menu/newgame';
import { loadSettings, saveSettings } from '@/lib/fly/menu/settings';
import { loadGame, saveGame } from '@/lib/fly/game/store';
const KEYMAP: Record<string, string> = { w: 'throttle', s: 'throttle', ArrowUp: 'pitch', ArrowDown: 'pitch', a: 'yaw', d: 'yaw', ArrowLeft: 'yaw', ArrowRight: 'yaw', q: 'roll', e: 'roll', Tab: 'map' };

/** First-launch screen: a callsign and "where are you from?", which picks the launch hub the pilot starts at (change it later in settings). */
export default function Welcome({ onDone }: { onDone: (hub: Hub) => void }) {
  const [callsign, setCallsign] = useState('');
  const [country, setCountry] = useState('');
  const [picked, setPicked] = useState<Hub | null>(null);
  const [note, setNote] = useState('');
  const [step, setStep] = useState<'who' | 'setup'>('who');
  const [diff, setDiff] = useState<Difficulty>('standard'), [hints, setHints] = useState(true), [pressed, setPressed] = useState<string[]>([]), [skipped, setSkipped] = useState(false);
  useEffect(() => { if (step !== 'setup') return; const k = (e: KeyboardEvent) => { const c = KEYMAP[e.key]; if (c) { e.preventDefault(); setPressed((p) => (p.includes(c) ? p : [...p, c])); } }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [step]);
  const matches = useMemo(() => (country.trim().length >= 2 ? searchCountries(country.trim()) : []), [country]);
  const auto = useMemo(() => hubForCountry(country.trim()), [country]);
  const hub = picked ?? auto;

  const locate = () => {
    if (!('geolocation' in navigator)) { setNote('Location is not available on this device: pick a country or a hub.'); return; }
    setNote('Locating…');
    navigator.geolocation.getCurrentPosition(
      (p) => { const n = nearestHub(p.coords.latitude, p.coords.longitude); setPicked(n.hub); setNote(`Nearest hub: ${n.hub.name} (${Math.round(n.km).toLocaleString()} km). Your position is not stored.`); },
      () => setNote('Could not get your location: pick a country or a hub.'),
      { timeout: 8000 },
    );
  };
  const start = (h: Hub) => { updateSettings({ callsign: cleanCallsign(callsign), homeHub: h.id }); onDone(h); };
  const finish = (h: Hub) => {
    try { const st = loadSettings(localStorage); saveSettings(localStorage, { ...st, gameplay: { ...st.gameplay, difficulty: diff, hints } }); const g = loadGame(); if (g.earned === 0 && g.done === 0) { g.credits = DIFFICULTY[diff].credits; saveGame(g); } } catch { /* storage unavailable: defaults apply */ }
    start(h);
  };
  const draft = { ...newDraft(hub?.id ?? ''), callsign: callsign.trim().length >= 2 ? callsign : 'Pilot', hub: hub?.id ?? '', difficulty: diff, hints, controlsChecked: skipped || controlsDone(pressed) };
  const errs = validate(draft, HUBS.map((h) => h.id));

  return (
    <Flex position="fixed" inset={0} zIndex={40} align="center" justify="center" bg="radial-gradient(ellipse at 50% 40%, rgba(6,40,60,0.9), rgba(2,6,14,0.96))" p={4} overflowY="auto" data-testid="welcome">
      <Box className="holo" maxW="640px" w="100%" p={{ base: 4, md: 6 }} borderRadius="xl">
        <Box className="holo-corners" aria-hidden="true" />
        <Heading className="holo-text" size="md" mb={1}>Welcome, pilot</Heading>
        <Text fontSize="sm" color="content.muted" mb={4}>Earth, 2185. Tell us where you are from and you launch from the nearest spaceport hub.</Text>
        <Text as="label" htmlFor="callsign" fontSize="sm">Callsign (optional)</Text>
        <Input id="callsign" value={callsign} maxLength={16} onChange={(e) => setCallsign(e.target.value)} placeholder="e.g. Kestrel-7" mb={3} data-testid="welcome-callsign" />
        <Text as="label" htmlFor="country" fontSize="sm">Where are you from?</Text>
        <Input id="country" value={country} onChange={(e) => { setCountry(e.target.value); setPicked(null); }} placeholder="Country" mb={2} autoComplete="off" data-testid="welcome-country" />
        {matches.length > 0 && !hub && <Flex gap={2} wrap="wrap" mb={2}>{matches.map((c) => <Button key={c} size="xs" onClick={() => setCountry(c)}>{c}</Button>)}</Flex>}
        <Flex gap={2} wrap="wrap" mb={3} align="center">
          <Button className="holo-btn" size="sm" onClick={locate} data-testid="welcome-locate">Use my location</Button>
          {note && <Text fontSize="xs" color="content.muted" role="status">{note}</Text>}
        </Flex>
        {hub && <Box mb={3} p={3} borderRadius="md" bg="whiteAlpha.100" data-testid="welcome-hub"><Text fontWeight="bold">{hub.name}</Text><Text fontSize="xs" color="content.muted">{hub.tagline}</Text></Box>}
        <Text fontSize="xs" color="content.muted" mb={1}>Or choose a hub directly:</Text>
        <Flex gap={2} wrap="wrap" mb={4}>{HUBS.map((h) => <Button key={h.id} size="xs" variant={hub?.id === h.id ? 'solid' : 'outline'} onClick={() => setPicked(h)}>{h.name}</Button>)}</Flex>
        {step === 'who' && <Flex gap={2} justify="flex-end">
          <Button variant="ghost" size="sm" onClick={() => start(HUBS.find((h) => h.id === 'hub-mbabane') ?? HUBS[0])}>Skip</Button>
          <Button className="holo-btn" size="sm" isDisabled={!hub} onClick={() => hub && setStep('setup')} data-testid="welcome-next">Next: your flight</Button>
        </Flex>}
        {step === 'setup' && hub && <Box data-testid="welcome-setup">
          <Text fontWeight="bold" mb={1}>Difficulty</Text>
          <Flex gap={2} wrap="wrap" mb={1}>{(Object.keys(DIFFICULTY) as Difficulty[]).map((d) => <Button key={d} size="xs" variant={diff === d ? 'solid' : 'outline'} aria-pressed={diff === d} onClick={() => setDiff(d)} data-testid={`welcome-diff-${d}`}>{d}</Button>)}</Flex>
          <Text fontSize="xs" color="content.muted" mb={3}>{DIFFICULTY[diff].label}</Text>
          <Text as="label" fontSize="sm" display="flex" gap={2} mb={3}><input type="checkbox" checked={hints} onChange={(e) => setHints(e.target.checked)} data-testid="welcome-hints" />Show hints</Text>
          <Text fontWeight="bold" mb={1}>Controls check</Text>
          <Text fontSize="xs" color="content.muted" mb={1}>Press each: W/S throttle, arrows pitch, A/D yaw, Q/E roll, Tab map.</Text>
          <Flex gap={2} wrap="wrap" mb={2} data-testid="welcome-controls">{REQUIRED_CONTROLS.map((c) => <Box key={c} px={2} py={0.5} borderRadius="md" fontSize="xs" bg={pressed.includes(c) || skipped ? 'green.700' : 'whiteAlpha.200'}>{pressed.includes(c) || skipped ? '✓ ' : ''}{c}</Box>)}<Button size="xs" variant="ghost" onClick={() => setSkipped(true)} data-testid="welcome-skipcheck">Skip check</Button></Flex>
          <Box mb={2} p={2} borderRadius="md" bg="whiteAlpha.100" fontSize="xs" data-testid="welcome-summary">{summary({ ...draft, callsign: cleanCallsign(callsign) }).map((l) => <Text key={l}>{l}</Text>)}</Box>
          {errs.length > 0 && <Text fontSize="xs" color="orange.200" role="status">{errs.join(' ')}</Text>}
          <Flex gap={2} justify="flex-end" mt={2}>
            <Button variant="ghost" size="sm" onClick={() => setStep('who')}>Back</Button>
            <Button className="holo-btn" size="sm" isDisabled={!canStart(draft, HUBS.map((h) => h.id))} onClick={() => finish(hub)} data-testid="welcome-start">Launch from here</Button>
          </Flex>
        </Box>}
      </Box>
    </Flex>
  );
}
