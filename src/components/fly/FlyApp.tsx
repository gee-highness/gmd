// src/components/fly/FlyApp.tsx
'use client';

import { bodyOf } from '@/lib/fly/game/routeplan';
import MapScreen from './MapScreen';
import HomeScreen from './HomeScreen';
import TutorialOverlay from './TutorialOverlay';
import ArrivalPanel from './ArrivalPanel';
import React, { useCallback, useEffect, useState } from 'react';
import { Button, Flex, IconButton, Text } from '@chakra-ui/react';
import { FiMaximize2, FiMinimize2 } from 'react-icons/fi';
import Hangar from './Hangar';
import FlightArena from './FlightArena';
import EarthFlight from './EarthFlight';
import SpaceFlight from './SpaceFlight';
import { useLandscape, useTouchDevice } from './useLandscape';
import Welcome from './Welcome';
import Credits from './Credits';
import Terminal from './Terminal';
import ShipYard from './ShipYard';
import BaseView from './BaseView';
import Wrist from './Wrist';
import MenuScreens from './MenuScreens';
import HoloStyles from './HoloStyles';
import { loadSettings } from '@/lib/fly/settings';
import { setHandoff } from '@/lib/fly/sim/handoff';
import { profile } from '@/data/profile';

type Mode = 'hangar' | 'arena' | 'earth' | 'vault' | 'space' | 'yard' | 'base' | 'land';

/**
 * /fly shows the hangar (inspect the ship), the test arena, or the real Earth (`?mode=earth`, optionally `&place=` or `&lat=&lon=`).
 * The whole page is a landscape, fullscreen experience: on phones the first tap enters fullscreen and locks landscape (where the browser
 * allows it), a portrait screen shows a "turn your phone" cover, and everywhere there is a fullscreen button (and the F key).
 */
export default function FlyApp() {
  const [mode, setMode] = useState<Mode>('hangar'); const [arrival, setArrival] = useState(false);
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

  useEffect(() => { const m = new URLSearchParams(window.location.search).get('mode'); if (m === 'arena' || m === 'earth' || m === 'space' || m === 'yard' || m === 'base' || m === 'land') setMode(m); }, []);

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
      if (e.key === 'f' || e.key === 'F') void toggleFull();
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

  const go = (m: Mode) => { setMode(m); void (isTouch ? goLandscape() : Promise.resolve()); try { const u = new URL(window.location.href); if (m === 'hangar') { u.search = ''; } else u.searchParams.set('mode', m); window.history.replaceState(null, '', u); } catch { /* ignore */ } };

  return (
    <>
      <HoloStyles />
      <Credits awake={awake} />
      <MenuScreens />
      {mode !== 'vault' && !arrival && <TutorialOverlay landed={mode === 'base'} />}
      <MapScreen onCourse={(d) => window.dispatchEvent(new CustomEvent('fly:cmd', { detail: { kind: 'course', dest: bodyOf(d) } }))} />
      {arrival && <ArrivalPanel onDone={() => { setArrival(false); go('base'); }} />}
      <Wrist cmd={{ mode: mode === 'base' ? 'base' : mode === 'space' ? 'space' : 'yard', onLaunch: () => go('space'), onRaiseLift: () => go('yard'), onSelectShip: () => undefined, onSetCourse: (d) => window.dispatchEvent(new CustomEvent('fly:cmd', { detail: { kind: 'course', dest: d } })), onEngage: (on) => window.dispatchEvent(new CustomEvent('fly:cmd', { detail: { kind: 'engage', on } })) }} />
      {home && <HomeScreen onContinue={() => setHome(false)} onEarth={() => { setHome(false); go('earth'); }} onNew={() => { try { localStorage.removeItem('fly.save.v2'); localStorage.removeItem('fly.tutorial.v1'); const o = JSON.parse(localStorage.getItem('fly.settings.v1') ?? '{}'); delete o.homeHub; localStorage.setItem('fly.settings.v1', JSON.stringify(o)); } catch { /* ignore */ } window.location.href = '/fly'; }} />}
      {welcome && <Welcome onDone={() => setWelcome(false)} />}
      {mode === 'land' ? <ShipYard landing onBack={() => go('hangar')} onLaunch={() => go('space')} onArrive={() => setArrival(true)} /> : mode === 'base' ? <BaseView onBack={() => go('hangar')} onLaunch={() => go('yard')} /> : mode === 'yard' ? <ShipYard onBack={() => go('hangar')} onLaunch={() => go('space')} /> : mode === 'space' ? <SpaceFlight onBack={() => go('hangar')} onEarth={() => go('earth')} /> : mode === 'earth' ? <EarthFlight onBack={() => go('hangar')} onSpace={() => go('space')} /> : mode === 'arena' ? <FlightArena onBack={() => go('hangar')} /> : mode === 'vault' ? <Terminal onYard={() => go('yard')} onBack={() => go('hangar')} onFly={(id) => { try { const u = new URL(window.location.href); u.searchParams.set('place', id); window.history.replaceState(null, '', u); } catch { /* ignore */ } go('earth'); }} onFlyTo={(site) => { setHandoff({ kind: 'start', body: 'Earth', altKm: 400, jd: Date.now() / 86400000 + 2440587.5, dest: site }); go('space'); }} /> : <Hangar onFly={() => go('arena')} onEarth={() => go('earth')} onVault={() => go('vault')} />}
      <IconButton
        position="fixed" zIndex={30} size="sm" variant="glass" onClick={toggleFull} aria-pressed={full} aria-label={full ? 'Exit fullscreen (F)' : 'Enter fullscreen (F)'} title={full ? 'Exit fullscreen (F)' : 'Fullscreen (F)'} data-testid="fullscreen-button"
        icon={full ? <FiMinimize2 aria-hidden="true" /> : <FiMaximize2 aria-hidden="true" />}
        top="10px" right="10px" minW="32px" h="32px" borderRadius="full"
        opacity={awake ? 0.75 : 0} pointerEvents={awake ? 'auto' : 'none'} transition="opacity 0.4s" _hover={{ opacity: 1 }} _focusVisible={{ opacity: 1, pointerEvents: 'auto' }}
      />
      {/* Only on the standalone /fly deployment (docs/plan-fly-standalone-deploy.md) - on the main portfolio
          itself, a "back to my site" link while already on the site would be redundant. */}
      {process.env.NEXT_PUBLIC_FLY_STANDALONE === '1' && (
        <Button
          as="a" href={profile.portfolioUrl} variant="glass" size="sm"
          position="fixed" zIndex={30} bottom="10px" right="10px" fontWeight={500}
          opacity={awake ? 0.75 : 0} pointerEvents={awake ? 'auto' : 'none'} transition="opacity 0.4s" _hover={{ opacity: 1 }} _focusVisible={{ opacity: 1, pointerEvents: 'auto' }}
          data-testid="fly-portfolio-link"
        >
          {profile.name} →
        </Button>
      )}
      {isTouch && portrait && (
        <Flex position="fixed" inset={0} zIndex={2000} bg="rgba(8,10,20,0.97)" direction="column" align="center" justify="center" gap={4} px={8} textAlign="center" data-testid="rotate-overlay">
          <Text fontSize="4xl" aria-hidden="true">⟳</Text>
          <Text fontWeight={700}>Turn your phone sideways to fly</Text>
          <Text fontSize="sm" color="content.secondary">Flying is a landscape, fullscreen experience.</Text>
          <Button colorScheme="orange" onClick={() => void toggleFull()} data-testid="go-landscape">Go landscape (fullscreen)</Button>
        </Flex>
      )}
    </>
  );
}
