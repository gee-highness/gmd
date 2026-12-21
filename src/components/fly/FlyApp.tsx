// src/components/fly/FlyApp.tsx
'use client';

import { bodyOf } from '@/lib/fly/game/routeplan';
import MapScreen from './MapScreen';
import HomeScreen from './HomeScreen';
import TutorialOverlay from './TutorialOverlay';
import ArrivalPanel from './ArrivalPanel';
import React, { useCallback, useEffect, useState } from 'react';
import { startLagLog } from '@/lib/fly/lagLog';
import { Button, Flex, IconButton, Text , Box } from '@chakra-ui/react';
import { FiMaximize2, FiMinimize2 } from 'react-icons/fi';
import Hangar from './Hangar';
import FlightArena from './FlightArena';
import EarthFlight from './EarthFlight';
import { placeById } from '@/lib/fly/earth/places';
import { useState as useStateEIS } from 'react';
import SpaceFlight from './SpaceFlight';
import { useLandscape, useTouchDevice } from './useLandscape';
import Welcome from './Welcome';
import Credits from './Credits';
import Terminal from './Terminal';
import ShipYard from './ShipYard';
import BaseView from './BaseView';
import Wrist from './Wrist';
import MenuScreens from './MenuScreens';
import PadNav from '@/components/input/PadNav';
import HoloStyles from './HoloStyles';
import CharacterScreen from './CharacterScreen';
import UiSounds from './UiSounds';
import { ThemeProvider } from '@chakra-ui/react';
import appTheme from '@/app/theme/theme';
import { flyTheme } from '@/lib/fly/ui/theme';
const THEME = flyTheme(appTheme);
import { loadSettings } from '@/lib/fly/settings';
import { loadGame, saveGame } from '@/lib/fly/game/store';
import { unlockFleet } from '@/lib/fly/game/unlock';
import { requestVaultStart } from '@/lib/fly/base/walker';
import { clearSpot, isImmersive, loadSpot, nearEarth, requestResume, setImmersive } from '@/lib/fly/game/resume';
import { toEarthFixed } from '@/lib/fly/sim/spaceflight';
import NewGameSteps from './NewGameSteps';
import { setHandoff } from '@/lib/fly/sim/handoff';
import { ORBIT_KM } from '@/lib/fly/game/ownstation';
import { jdFromUnixMs } from '@/lib/astro/julian';

type Mode = 'hangar' | 'arena' | 'earth' | 'vault' | 'space' | 'yard' | 'base' | 'land';

/**
 * /fly shows the hangar (inspect the ship), the test arena, or the real Earth (`?mode=earth`, optionally `&place=` or `&lat=&lon=`).
 * The whole page is a landscape, fullscreen experience: on phones the first tap enters fullscreen and locks landscape (where the browser
 * allows it), a portrait screen shows a "turn your phone" cover, and everywhere there is a fullscreen button (and F11).
 */
/** The Earth is the space scene standing on the ground: one scene from the pad to deep space. It starts at the chosen place (the Vault's pick, else home). */
function EarthInSpace({ onBack }: { onBack: () => void }) {
  useStateEIS(() => {
    const pl = placeById(new URLSearchParams(window.location.search).get('place') ?? '') ?? placeById(loadSettings().homeHub) ?? placeById('zurich')!;
    setHandoff({ kind: 'ground', lat: pl.lat, lon: pl.lon, jd: jdFromUnixMs(Date.now()) });
    return null;
  });
  return <SpaceFlight onBack={onBack} onEarth={() => undefined} />;
}

export default function FlyApp() {
  useEffect(() => startLagLog(), []);
  // null until the address has been read; a plain visit goes straight into the world
  const [mode, setMode] = useState<Mode | null>(null); const [arrival, setArrival] = useState(false);
  const [newGame, setNewGame] = useState(false), [booting, setBooting] = useState(false), [onFoot, setOnFoot] = useState(false);
  useEffect(() => { const h = (e: Event) => setOnFoot(!!(e as CustomEvent).detail); window.addEventListener('fly:onFoot', h); return () => window.removeEventListener('fly:onFoot', h); }, []);
  // Earth <-> space: the scene you are leaving stays on top, still flying, until the next one has drawn; then it fades and is thrown away.
  const [leaving, setLeaving] = useState<Mode | null>(null), [fading, setFading] = useState(false);
  useEffect(() => { const ready = () => { setBooting(false); setFading(true); }; window.addEventListener('fly:worldReady', ready); return () => window.removeEventListener('fly:worldReady', ready); }, []);
  const [load, setLoad] = useState<{ pct: number; step: string }>({ pct: 0, step: 'Waking up' });
  useEffect(() => { const h = (e: Event) => setLoad((e as CustomEvent<{ pct: number; step: string }>).detail); window.addEventListener('fly:loading', h); return () => window.removeEventListener('fly:loading', h); }, []);
  useEffect(() => { if (!leaving) return; const t = window.setTimeout(() => { setLeaving(null); setFading(false); }, fading ? (leaving === 'earth' ? 3000 : 700) : 20000); return () => window.clearTimeout(t); }, [leaving, fading]);
  const [wakeN, setWakeN] = useState(0);
  const [full, setFull] = useState(false);
  const [home, setHome] = useState(false); useEffect(() => { try { if (new URLSearchParams(window.location.search).get('screen') === 'home') setHome(true); } catch { /* ignore */ } }, []);
  const [welcome, setWelcome] = useState(false); // first launch: no home hub chosen yet
  useEffect(() => { try { if (!loadSettings().homeHub && !new URLSearchParams(window.location.search).has('place')) setWelcome(true); } catch { /* ignore */ } }, []);
  // The corner button only matters when you reach for it: it fades out a few seconds after the pointer stops (any pointer movement or touch brings it back).
  const [awake, setAwake] = useState(true);
  useEffect(() => {
    let t = 0;
    const wake = () => { setAwake(true); window.clearTimeout(t); t = window.setTimeout(() => setAwake(false), 3500); };
    wake();
    window.addEventListener('pointermove', wake); window.addEventListener('pointerdown', wake);
    return () => { window.clearTimeout(t); window.removeEventListener('pointermove', wake); window.removeEventListener('pointerdown', wake); };
  }, []);
  const isTouch = useTouchDevice();
  const { portrait, goLandscape } = useLandscape(isTouch);

  useEffect(() => {
    const m = new URLSearchParams(window.location.search).get('mode');
    if (m === 'hangar' || m === 'arena' || m === 'earth' || m === 'space' || m === 'yard' || m === 'base' || m === 'land') { setMode(m); return; }
    // the game itself: you carry on exactly where you were, or wake in the Vault; this is the one loading screen
    setImmersive(true); setBooting(true);
    if (new URLSearchParams(window.location.search).has('allships')) { const g = loadGame(); if (unlockFleet(g)) saveGame(g); }
    if (new URLSearchParams(window.location.search).get('launch') === 'station' && loadGame().station) { setHandoff({ kind: 'start', body: 'Earth', altKm: ORBIT_KM, jd: jdFromUnixMs(Date.now()), own: true }); setMode('space'); return; } // the Start menu shortcut: straight out of your own station
    let spot = loadSettings().homeHub ? loadSpot() : null;
    if (spot?.scene === 'space') spot = nearEarth(spot, toEarthFixed({ ref: 'Earth', pos: spot.pos, vel: spot.vel, jd: spot.jd } as Parameters<typeof toEarthFixed>[0])) ?? spot;
    if (spot) { requestResume(spot); setMode(spot.scene); return; }
    requestVaultStart(); setMode('earth');
  }, []);

  const toggleFull = useCallback(async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else { await document.documentElement.requestFullscreen?.({ navigationUI: 'hide' } as FullscreenOptions); if (isTouch) await (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.('landscape').catch(() => {}); }
    } catch { /* the browser refused (iOS Safari on iPhone has no page fullscreen): nothing to do */ }
  }, [isTouch]);

  useEffect(() => {
    const on = () => setFull(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', on);
    const key = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.ctrlKey || e.metaKey || e.altKey || (t && /^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName))) return;
      if (e.key === 'F11') { e.preventDefault(); void toggleFull(); } /* F is the guns */
    };
    window.addEventListener('keydown', key);
    return () => { document.removeEventListener('fullscreenchange', on); window.removeEventListener('keydown', key); };
  }, [toggleFull]);

  // On a phone, the first touch anywhere is the gesture the browser needs to allow fullscreen + orientation lock.
  useEffect(() => {
    if (!isTouch) return;
    const once = () => { void goLandscape(); };
    window.addEventListener('pointerdown', once, { once: true });
    return () => window.removeEventListener('pointerdown', once);
  }, [isTouch, goLandscape]);

  const go = (m: Mode) => { setMode(m); void (isTouch ? goLandscape() : Promise.resolve()); try { const u = new URL(window.location.href); if (isImmersive()) { /* the address stays plain, so a reload resumes */ } else if (m === 'hangar') { u.search = ''; } else u.searchParams.set('mode', m); window.history.replaceState(null, '', u); } catch { /* ignore */ } };

  const isLegacy = () => { try { return new URLSearchParams(window.location.search).get('scene') === 'legacy'; } catch { return false; } };
  const cross = (next: Mode) => { if (isLegacy()) { setFading(false); setLeaving(mode); } go(next); };
  // a crash out in space: you wake at home
  useEffect(() => { const h = () => { if (new URLSearchParams(window.location.search).get('scene') === 'legacy') { setFading(false); setLeaving('space'); } setWakeN((n) => n + 1); /* a crash wakes you in the Vault: the one flight scene is rebuilt at home (the only time it is) */ setMode('earth'); }; window.addEventListener('fly:wake', h); return () => window.removeEventListener('fly:wake', h); }, []);
  const scene = (m: Mode) => m === 'land' ? <ShipYard landing onBack={() => go('hangar')} onLaunch={() => go('space')} onArrive={() => setArrival(true)} /> : m === 'base' ? <BaseView onBack={() => go('hangar')} onLaunch={() => go('yard')} /> : m === 'yard' ? <ShipYard onBack={() => go('hangar')} onLaunch={() => go('space')} /> : m === 'space' ? <SpaceFlight onBack={() => go('hangar')} onEarth={() => cross('earth')} /> : m === 'earth' ? (new URLSearchParams(window.location.search).get('scene') === 'legacy' ? <EarthFlight onBack={() => go('hangar')} onSpace={() => cross('space')} /> : <EarthInSpace onBack={() => go('hangar')} />) : m === 'arena' ? <FlightArena onBack={() => go('hangar')} /> : m === 'vault' ? <Terminal onYard={() => go('yard')} onBack={() => go('hangar')} onFly={(id) => { try { const u = new URL(window.location.href); u.searchParams.set('place', id); window.history.replaceState(null, '', u); } catch { /* ignore */ } go('earth'); }} onFlyTo={(site) => { setHandoff({ kind: 'start', body: 'Earth', altKm: 400, jd: Date.now() / 86400000 + 2440587.5, dest: site }); go('space'); }} /> : <Hangar onFly={() => go('arena')} onEarth={() => go('earth')} onVault={() => go('vault')} />;

  return (
    <ThemeProvider theme={THEME}>
      <HoloStyles />
      <UiSounds /><CharacterScreen />
      <Credits awake={awake} />
      <PadNav />
      <MenuScreens mode={mode === 'earth' || mode === 'space' ? mode : 'other'} />
      {mode !== 'vault' && !isImmersive() && !arrival && !onFoot && !booting && !newGame && !welcome && <TutorialOverlay landed={mode === 'base'} />}
      <MapScreen onCourse={(d) => window.dispatchEvent(new CustomEvent('fly:cmd', { detail: { kind: 'course', dest: bodyOf(d) } }))} />
      {arrival && <ArrivalPanel onDone={() => { setArrival(false); go('base'); }} />}
      <Wrist cmd={{ onLaunchStation: () => { if (isLegacy()) { setLeaving(mode); setFading(false); } setMode('space'); }, mode: mode === 'base' ? 'base' : mode === 'space' ? 'space' : 'yard', onLaunch: () => { if (mode !== 'earth') go('space'); }, onRaiseLift: () => { if (mode !== 'earth' && !isImmersive()) go('yard'); }, onSelectShip: () => undefined, onSetCourse: (d) => window.dispatchEvent(new CustomEvent('fly:cmd', { detail: { kind: 'course', dest: d } })), onEngage: (on) => window.dispatchEvent(new CustomEvent('fly:cmd', { detail: { kind: 'engage', on } })) }} />
      {home && <HomeScreen onStation={() => { setHome(false); go('space'); }} onContinue={() => setHome(false)} onEarth={() => { setHome(false); go('earth'); }} onNew={() => { clearSpot(); try { localStorage.removeItem('fly.save.v2'); localStorage.removeItem('fly.tutorial.v1'); const o = JSON.parse(localStorage.getItem('fly.settings.v1') ?? '{}'); delete o.homeHub; localStorage.setItem('fly.settings.v1', JSON.stringify(o)); } catch { /* ignore */ } window.location.href = '/fly'; }} />}
      {welcome && <Welcome onDone={() => { clearSpot(); setWelcome(false); setNewGame(true); }} />}
      {newGame && <NewGameSteps onDone={() => setNewGame(false)} />}
      {booting && !welcome && !newGame && !home && <Flex position="fixed" inset={0} zIndex={35} align="center" justify="center" direction="column" gap={2} bg="#040b14" data-testid="boot"><Text className="holo-text" fontSize="xl" fontWeight={800}>2185</Text><Text fontSize="sm" color="content.muted" data-testid="boot-step">{load.step}…</Text><Box w="min(60vw, 320px)" h="6px" borderRadius="full" bg="whiteAlpha.200" overflow="hidden" role="progressbar" aria-label="Loading" aria-valuemin={0} aria-valuemax={100} aria-valuenow={load.pct}><Box h="100%" w={`${load.pct}%`} bg="cyan.300" transition="width .3s" /></Box><Text fontSize="xs" color="content.muted">{load.pct}%</Text></Flex>}
      {(mode === null || welcome || newGame ? [] : leaving && leaving !== mode ? [mode, leaving] : [mode]).map((m) => <Box key={m === 'earth' || m === 'space' ? 'fly' + wakeN : m} position="fixed" inset={0} zIndex={m === leaving ? 2 : 1} opacity={m === leaving && fading ? 0 : 1} style={m === leaving && leaving === 'earth' ? { transitionDuration: '2.8s', transitionTimingFunction: 'ease-in-out' } : undefined} pointerEvents={m === leaving && leaving !== mode ? 'none' : 'auto'} transition="opacity 0.6s">{scene(m)}</Box>)}
      <IconButton
        position="fixed" zIndex={30} size="sm" variant="glass" onClick={toggleFull} aria-pressed={full} aria-label={full ? 'Exit fullscreen (F11)' : 'Enter fullscreen (F11)'} title={full ? 'Exit fullscreen (F)' : 'Fullscreen (F)'} data-testid="fullscreen-button"
        icon={full ? <FiMinimize2 aria-hidden="true" /> : <FiMaximize2 aria-hidden="true" />}
        top="10px" right="10px" minW="32px" h="32px" borderRadius="full"
        opacity={awake ? 0.75 : 0} pointerEvents={awake ? 'auto' : 'none'} transition="opacity 0.4s" _hover={{ opacity: 1 }} _focusVisible={{ opacity: 1, pointerEvents: 'auto' }}
      />
      {isTouch && portrait && (
        <Flex position="fixed" inset={0} zIndex={2000} bg="rgba(8,10,20,0.97)" direction="column" align="center" justify="center" gap={4} px={8} textAlign="center" data-testid="rotate-overlay">
          <Text fontSize="4xl" aria-hidden="true">⟳</Text>
          <Text fontWeight={700}>Turn your phone sideways to fly</Text>
          <Text fontSize="sm" color="content.secondary">Flying is a landscape, fullscreen experience.</Text>
          <Button colorScheme="orange" onClick={() => void toggleFull()} data-testid="go-landscape">Go landscape (fullscreen)</Button>
        </Flex>
      )}
    </ThemeProvider>
  );
}
