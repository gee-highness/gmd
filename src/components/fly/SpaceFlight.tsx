// src/components/fly/SpaceFlight.tsx
// The deep-space half of the seamless flight: renders whichever world rules the ship (sphere + procedural terrain patch near the ground, atmosphere, sky),
// every other body and the Sun at their true angular size, and carries the cockpit (destination autopilot, time warp, attitude hold, ETA, fuel). It runs
// the continuous solar-system simulation (sim/spaceflight.ts) and hands the ship to/from the detailed Earth scene without any loading screen.
'use client';

import { gfx } from '@/lib/fly/menu/settings';
import ArcGauges from './ArcGauges';
import CrashPanel from './CrashPanel';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FlightAudio, sfx as playClip } from '@/lib/fly/audio';
import { loadSettings as loadFlightSettings } from '@/lib/fly/settings';
import { type MapPath, orbitPath, type Node as ManNode, burnTime, dvOf, flyNode, nodeVector, planNode, presetRaise, orbitInfo } from '@/lib/fly/sim/maneuver';
import { BODY_MULT, EXPERIMENTS, met, newScience, runExperiment, situationOf, valueOf } from '@/lib/fly/game/science';
import { buildSatModel, disposeSat } from '@/lib/fly/ship/satmodels';
import { canGrapple, newSalvage, take as takeDebris } from '@/lib/fly/game/salvage';
import { debrisField, debrisNearRadius, debrisState, kindName, impactDamage as debrisDamage } from '@/lib/fly/worlds/debris';
import { type RoutePlan, planRoute } from '@/lib/fly/sim/route';
import { type Placed, placedFor, stateOf } from '@/lib/fly/worlds/placement';
import { type Approach, approach, matchVelocity, rendezvous } from '@/lib/fly/sim/rendezvous';
import { type ScoopState, SCOOP_BODIES, scoop } from '@/lib/fly/sim/scoop';
import { FEATURE_NAME, featuresOf, launchProbe, newScan, scanCeiling, stepScan } from '@/lib/fly/game/scan';
import { discover, newCodex } from '@/lib/fly/game/codex';
import { landingViolation } from '@/lib/fly/law/zones';
import { ExplosionFx } from '@/lib/fly/fx/ExplosionFx';
import { shipExplosionEnergy } from '@/lib/fly/fx/explosion';
import { impactDamage } from '@/lib/fly/physics/collision';
import { PhysicsWorld } from '@/lib/fly/physics/world';
import { massProps, shipMasses, stepBody, type Body, type Q as PQ } from '@/lib/fly/physics/rigidbody';
import { stepCrates, cratePoints, type Crate } from '@/lib/fly/physics/cargo';
import { sloshMass, stepSlosh, type Slosh } from '@/lib/fly/physics/slosh';
import { consciousness, stepCabin, type Cabin } from '@/lib/fly/physics/pressure';
import { allocate, netForceTorque, spoolTo, standardLayout } from '@/lib/fly/physics/thrusters';
import { attitudeTorque, gainsFor, rateTorque } from '@/lib/fly/physics/attitude';
import { Governor, tierById } from '@/lib/fly/quality';
import { hit as sysHit, quadOf, newSystems, stepSystems, engineFactor, repair, type Systems } from '@/lib/fly/ship/systems';
import { rosterById as rosterOf } from '@/lib/fly/ships/roster';
import { lookOf } from '@/lib/fly/ship/primitives';
import { deTile } from '@/lib/fly/gfx/detile';
import { buildStation, stationColliders, stationFor, type StationDef } from '@/lib/fly/ship/stations';
import { has as ownHas } from '@/lib/fly/game/ownstation';
import { sharedTextures } from '@/lib/fly/gfx/pbr';
import { setupLook } from '@/lib/fly/gfx/env';
import { createSpaceWalk, type OutMode } from './spaceWalk';
import { Dust } from '@/lib/fly/earth/dust';
import OrbitGlobe, { type GlobeData } from './OrbitGlobe';
import { paintReadouts } from '@/lib/fly/ship/readouts';
import { padHub } from '@/lib/input/hub';
import * as rumble from '@/lib/fly/rumble';
import { perfStage } from '@/lib/fly/perf/governor';
import { timed } from '@/lib/fly/perf/trace';
import { padKeyFor, padSticks, PAD_HELP, type PadSticks } from '@/lib/fly/padMap';
import { flatSpot, slopeAt } from '@/lib/fly/sim/touchdown';
import { clearSpot, isImmersive, saveSpot, takeResume } from '@/lib/fly/game/resume';
import JunoBar, { type JunoState } from './JunoBar';
import { createTouchRing } from './touchRing';
import { createSpaceOps, type OpsView } from './spaceOps';
import OpsPanel, { type OpsActions } from './OpsPanel';
import { SERVICES, refuel as buyFuel, repairCost } from '@/lib/fly/game/stations';
import { CABIN, CABIN_START, buildCabin, cabinSpecFor, cabinStep, type CabinPos, type CabinSpec } from '@/lib/fly/ship/cabin';
import HoloMap, { type HoloShip } from './HoloMap';
import GameMap from './GameMap';
import { describe as describeWeather } from '@/lib/fly/space/weather';
import { climbNeeded, steerRound } from '@/lib/fly/sim/avoid';
import WeaponBar from './WeaponBar';
import { load as loadMind } from '@/lib/fly/wrist/junoMind';
import type { JunoOrder } from './JunoMenu';
import { createMemory } from '@/lib/fly/game/rewind';
import { makeSafe } from '@/lib/fly/sim/safeRewind';
import { autoAimOn, pickTarget, setAutoAim } from '@/lib/fly/sim/autoaim';
import { PlantGovernor } from '@/lib/fly/space/plantGov';
import { setPlantBudget } from '@/lib/fly/space/vegetation';
import { alive as foeAlive, burst, droneAim, firstHit, hurt, makeFoe, newVitals, nextShot, recover, segmentHit, wave, wound, DRONE_SHOT, type Foe } from '@/lib/fly/game/foes';
import { armOf, loaded, pull, reload as reloadArm, scatter, tick as tickArm, type Trigger } from '@/lib/fly/game/arsenal';
import { isRelaxed } from '@/lib/fly/game/ease';
import { orbitView } from '@/lib/fly/hud/orbitGlobe';
import { requestVaultStart } from '@/lib/fly/base/walker';
import { loadShipModel } from '@/lib/fly/ship/models';
import { CyberFx } from './CyberFx';
import { attachLook, ViewControl } from '@/lib/fly/viewControl';
import { spawnContacts, stepLock, applyHit, nearest, detected, type Contact } from '@/lib/fly/sim/contacts';
import { installErrorLog } from '@/lib/fly/errorlog';
import { LOD_DETAIL, SPHERE_LODS, lodBias, lodCache, lodFor } from '@/lib/fly/perf/lod';
import TouchControls from './TouchControls';
import PlaceSearch from './PlaceSearch';
import CompassTape from './CompassTape';
import { useTouchDevice } from './useLandscape';
import { NO_INPUT, type FlightInput } from '@/lib/fly/sim/flight';
import { gearDown, hoverActive } from '@/lib/fly/sim/lowflight';
import { driveAccel, driveEngaged, driveStep, jumpFloor, noseOf as driveNose, orbitAlt, type World as DriveWorld } from '@/lib/fly/sim/ascent';
import ToolWheel from './ToolWheel';
import FlightExtras from './FlightExtras';
import { ONBOARDING_DONE, ONBOARDING_STEPS, ONBOARDING_STEPS_TOUCH, nextOnboardingStep } from '@/lib/fly/onboarding';
import { loadSettings as loadPrefs } from '@/lib/fly/settings';
import { WHEEL, itemAt, wheelSlot, wheelSlotFromPointer, type HeldId } from '@/lib/fly/game/loadout';
import { appendLogEntry, nearestPlace } from '@/lib/fly/log';
import { recordLanding as recordPlaceLanding, recordTick } from '@/lib/fly/achievements';
import * as gameCareer from '@/lib/fly/game/career';
import { sonic } from '@/lib/fly/fx/sonic';
import { createPlume, createVapourCone } from '@/lib/fly/fx/plume';
import { resolveReducedMotion, updateSettings } from '@/lib/fly/settings';
import { PLACES } from '@/lib/fly/earth/places';
import { Box, Button, Flex, Input, Text } from '@chakra-ui/react';
import dynamic from 'next/dynamic';
import { computeWarnings } from '@/lib/fly/warnings';
const Minimap = dynamic(() => import('./Minimap'), { ssr: false });
import { BODIES, type BodyId, airDensity, bodyById } from '@/lib/fly/worlds/bodies';
import { autoLand, matchVelocity as matchVel, speedLimiter } from '@/lib/fly/sim/assists';
import { type V3, bodyFrame, helioPos, norm, radiusOf, relState, unit, muOf, dot } from '@/lib/fly/worlds/frames';
import { SITES, siteById, sitesOn } from '@/lib/fly/worlds/sites';
import { loadEarthGlobe, loadRealMap } from '@/lib/fly/worlds/realMaps';
import { heightAt } from '@/lib/fly/worlds/terrain';
import '@/lib/fly/earth/procWorld'; /* registers the city and dock grounds that the Earth's heights keep level */
import { WARPS, bodyTexture, bodyTextureJob, upscaleInto, etaSeconds, latLonSphere, placeFar, terrainPatch, warpLimit } from '@/lib/fly/worlds/render';
import { kepler, type SpaceEvent, type SpaceState, EARTH_HANDOVER_DOWN, G0, fromEarthFixed, shipMass, stepSpace, suggestDt, surfaceOf, setRoofQuery, surfacePoint, toEarthFixed, groundVelocity, groundAround, isWater } from '@/lib/fly/sim/spaceflight';
import { insertion } from '@/lib/fly/sim/insertion';
import { type Target, circularise, autopilot, distanceToGo, maxAccelOf, targetState } from '@/lib/fly/sim/autopilot';
import { newSkin, skinFlux, skinWarning, stepSkin } from '@/lib/fly/sim/reentry';
import { buildEarthFx } from '@/lib/fly/worlds/earthfx';
import { damageHazards, hazardText, newHazards, stepHazards } from '@/lib/fly/ship/hazards';
import { passTime } from '@/lib/fly/game/warp';
import { PING_COOLDOWN, PING_SECONDS, hail, ping, pingRange } from '@/lib/fly/sim/comms';
import { guide, type Guidance } from '@/lib/fly/sim/padguide';
import { careerDo, loadGame, logEvent, saveGame } from '@/lib/fly/game/store';
import { ACHIEVEMENTS, bump as cBump, fly as cFly, visit as cVisit } from '@/lib/fly/game/progress';
import HudRoot from './HudRoot';
import { contextFrom, layoutFor, newProfile, PRESET_IDS, presetLayout } from '@/lib/fly/hud/layout';
import type { Tele } from '@/lib/fly/hud/telemetry';
import { afterTrip, completeLoyalty, payWages, perks as crewPerks } from '@/lib/fly/game/crew';
import { deepSpaceShip, setHandoff, takeHandoff } from '@/lib/fly/sim/handoff';
import { carryLanding, easyLanding } from '@/lib/fly/sim/easy';
import { approachNose, approachPose, approachTo } from '@/lib/fly/sim/approach';
import { approachFrame, type Jump, destinationById, jumpHeading, jumpRefusal, startJump, stepJump, SPOOL_S } from '@/lib/fly/sim/quantum';
import * as juMem from '@/lib/fly/wrist/junoMemory';
import * as ghostRec from '@/lib/fly/game/ghosts';
import { stormOn, sunThrough } from '@/lib/fly/space/dustStorm';
import { dayOfYear, newStreak, showerOn, spawnRate, type Streak } from '@/lib/fly/fx/meteors';
import { eclipseFraction } from '@/lib/fly/sim/eclipse';
import { gustAt, windAccel, windAtHeight } from '@/lib/fly/sim/wind';
import { craftAt } from '@/lib/fly/sim/stationTraffic';
import { hurt as hurtLevel, lampLevel, sparkDue, sparkSound, sputter } from '@/lib/fly/ship/damageFx';
import { blackout, createEntryFx, createEntryRoar, entryIntensity } from '@/lib/fly/ship/entryFx';
import { beacon, clampSound, cutoffSound, ignitionSound } from '@/lib/fly/ship/burnFx';
import { CabinMotion, buffet, properAccel } from '@/lib/fly/ship/motionFx';
import { arrivalSound, createFlash, createStreaks, jumpEnvelope, quantumSound } from '@/lib/fly/ship/quantumFx';
import { ClipDirector } from '@/lib/fly/clips/director';
import ClipStudio from './ClipStudio';
import { hazeDensity, hazeOnly } from '@/lib/fly/space/haze';
import { camPrefs, createChase, setFixedCamera } from '@/lib/fly/camera/follow';
import { geodeticToEcef, rad } from '@/lib/fly/earth/geo';
import QuantumMenu from './QuantumMenu';
import { jdFromUnixMs } from '@/lib/astro/julian';
import { takeVaultStart } from '@/lib/fly/base/walker';
import { nearestHub } from '@/lib/fly/earth/hubs';
import Terminal from './Terminal';
import type { LifeView } from './onFoot';

type Sas = 'free' | 'prograde' | 'retro' | 'radial' | 'target';
interface Hud {
  route: { stops: string[]; plan: RoutePlan | null; idx: number; on: boolean; names: string[] };
  aids: { threat: null | { name: string; tca: number; miss: number; rel: number }; salv: null | { name: string; range: number; rel: number; ok: boolean; reason: string; total: number }; debris: number; near: null | { name: string; kind: string; range: number; rel: number }; rdv: string; app: Approach | null; scoop: (ScoopState & { on: boolean; fuel: number }) | null; scan: null | { cov: number; probes: number; inRange: boolean; ceiling: number; found: string[] } };
  map: null | { cur: MapPath; after: MapPath | null; node: [number, number] | null; rBody: number };
  node: null | { inS: number; dv: number; burn: number; pro: number; nor: number; rad: number; apo: number; peri: number; period: number; exec: boolean; enough: boolean; apoNow: number; periNow: number };
  quad: [number, number, number, number]; ref: string; alt: number; speed: number; vspeed: number; fuel: number; dv: number; throttle: number; warp: number; warpMax: number; auto: boolean; sas: Sas;
  pad?: (Guidance & { name: string }) | null; mode: 'SCM' | 'NAV'; spool: number; pending: boolean; power: [number, number, number]; gforce: number; rcs: number; hazards?: string; cabinKpa: number; crewTimer: number; cargoSecured: boolean; cargoLoose: number; heat: number; shield: number; hull: number; overheated: boolean; contacts: { id: string; name: string; dist: number; lock: number; locked: boolean; hostile: boolean; hull: number; sel: boolean }[]; fireReady: boolean; stationName: string; stn: { d: number; v: number } | null; dist: number; eta: number; phase: string; landed: string | null; crashed: string | null; toast: string; date: string; lowFuel: boolean;
}
const num = (v: string | null, d: number) => { const n = v === null ? NaN : Number(v); return Number.isFinite(n) ? n : d; };
export const fmtDist = (m: number) => !Number.isFinite(m) ? '—' : Math.abs(m) < 1e4 ? `${m.toFixed(0)} m` : Math.abs(m) < 1e7 ? `${(m / 1000).toFixed(1)} km` : Math.abs(m) < 1.5e10 ? `${(m / 1e6).toFixed(1)} Mm` : `${(m / 1.495978707e11).toFixed(2)} AU`;
export const fmtSpeed = (v: number) => Math.abs(v) < 1e4 ? `${v.toFixed(1)} m/s` : `${(v / 1000).toFixed(1)} km/s`;
export const fmtTime = (s: number) => !Number.isFinite(s) ? '—' : s < 90 ? `${s.toFixed(0)} s` : s < 5400 ? `${(s / 60).toFixed(0)} min` : s < 172800 ? `${(s / 3600).toFixed(1)} h` : `${(s / 86400).toFixed(1)} days`;
const targetOf = (id: string): Target | null => { if (id.startsWith('body:')) { const b = id.slice(5) as BodyId, R = bodyById(b).radiusKm * 1000; return { kind: 'body', id: b, standoffM: Math.max(300_000, 0.15 * R) }; } if (id.startsWith('site:') && siteById(id.slice(5))) return { kind: 'site', siteId: id.slice(5) }; return null; };

export default function SpaceFlight({ onBack, onEarth }: { onBack: () => void; onEarth: () => void }) {
  // held in a ref: these are new functions on every redraw of the app shell, and the scene must never restart because of that
  const onEarthRef = useRef(onEarth); onEarthRef.current = onEarth;
  const landStrip = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null), brk = useRef<HTMLDivElement>(null), pro = useRef<HTMLDivElement>(null);
  const [hud, setHud] = useState<Hud | null>(null);
  const [globe, setGlobe] = useState<GlobeData | null>(null);
  const [juno, setJuno] = useState<JunoState | null>(null);
  const isTouch = useTouchDevice(), touchIn = useRef<FlightInput>({ ...NO_INPUT }), touchOn = useRef(false); touchOn.current = isTouch; /* touch sticks feed the same analogue path the gamepad uses */
  const [compass, setCompass] = useState<number | null>(null);
  const [veil, setVeil] = useState(false), veilSince = useRef(0); /* after a jump to new coordinates: the ground streams in behind this, not in front of you */
  const offlineRef = useRef(false);
  const [extras, setExtras] = useState<'log' | 'assists' | null>(null), showRef = useRef({ buildings: true, imagery: true, hover: true }); /* the logbook and the assists panel; what they switch */
  const [onboard, setOnboard] = useState<number>(() => { try { return loadPrefs().firstFlightDone ? ONBOARDING_DONE : 0; } catch { return ONBOARDING_DONE; } }), onboardShown = useRef<number | null>(null), viewSwitched = useRef(false), onboardRef = useRef(onboard); onboardRef.current = onboard;
  const cdRef = useRef<ClipDirector | null>(null); if (!cdRef.current) cdRef.current = new ClipDirector(); const [studio, setStudio] = useState(false); const [photo, setPhoto] = useState(false), [photoFov, setPhotoFov] = useState(0), photoRef = useRef({ on: false, fov: 0 }); photoRef.current = { on: photo, fov: photoFov }; /* photo mode: no HUD, your own field of view */
  const [minimapOn, setMinimapOn] = useState(() => { try { return loadFlightSettings().minimapOn; } catch { return false; } }), [where, setWhere] = useState<{ lat: number; lon: number; agl: number } | null>(null), trailRef = useRef<[number, number][]>([]);
  const [coords, setCoords] = useState(''), [coordError, setCoordError] = useState('');
  const [wheel, setWheel] = useState({ open: false, hover: -1 }), [ammo, setAmmo] = useState(''), [held, setHeld] = useState<HeldId>('hands'), heldRef = useRef<HeldId>('hands'); heldRef.current = held; /* the item wheel (on foot) and what is in your hand */
  const [holo, setHolo] = useState(false), [closeUp, setCloseUp] = useState(false); /* the map: the /stars Solar System first, the surface and orbit map from there */
  useEffect(() => { if (!holo) setCloseUp(false); }, [holo]);
  useEffect(() => { const h = () => setHolo(true); window.addEventListener('fly:gamemap', h); return () => window.removeEventListener('fly:gamemap', h); }, []);
  const [afoot, setAfoot] = useState(false);
  const [lifeView, setLifeView] = useState<LifeView>({ stage: 'fly', prompt: '', ready: true }), [panel, setPanel] = useState<string | null>(null), [lifeNote, setLifeNote] = useState('');
  const lifeAct = useRef<() => void>(() => {}), panelRef = useRef<string | null>(null); panelRef.current = panel;
  useEffect(() => { window.dispatchEvent(new CustomEvent('fly:onFoot', { detail: lifeView.stage !== 'fly' })); }, [lifeView.stage]);
  const [opsView, setOpsView] = useState<OpsView | null>(null);
  const [out, setOut] = useState<{ mode: OutMode; prompt: string }>({ mode: 'none', prompt: '' });
  const immersive = isImmersive();
  const [dest, setDest] = useState('');
  const [qMenu, setQMenu] = useState(false), [qOn, setQOn] = useState(''); // the quantum map, and what the drive is doing
  const quantum = useRef<(id: string) => void>(() => {});
  const pausedRef = useRef(false); const [paused, setPausedS] = useState(false); const setPaused = (v: boolean) => { pausedRef.current = v; setPausedS(v); };
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented) setPaused(!pausedRef.current); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, []);
  const [perf, setPerf] = useState<{ fps: number; ms: number; calls: number; tris: number; tier: string } | null>(null); const perfOn = useRef(false); const [help, setHelp] = useState(false); const [perfShown, setPerfShown] = useState(false);
  const act = useRef<{ juno: (o: JunoOrder) => string; standUp: () => void; holo: () => HoloShip; plan: (at: 'apo' | 'peri', radius: number) => void; ops: OpsActions; moments: () => { at: number; state: unknown }[]; rewind: () => void; mode: (m: 'SCM' | 'NAV') => void; pips: (i: 0 | 1 | 2) => void; engage: (on: boolean) => void; sas: (m: Sas) => void; throttle: (v: number) => void; warp: (d: number) => void; restart: () => void; teleport: (lat: number, lon: number) => void; setDest: (id: string) => void; routeAdd: (id: string) => void; routeClear: () => void; routeFly: () => void } | null>(null);
  const options = useMemo(() => BODIES.filter((b) => b.id !== 'Earth' || true).map((b) => ({ b, sites: sitesOn(b.id) })), []);
  useEffect(() => { act.current?.setDest(dest); }, [dest]);
  // Wren (the Band) drives the autopilot through window events: { kind: 'course', dest } | { kind: 'engage', on } | { kind: 'warp', dir }
  useEffect(() => { const h = (e: Event) => { const d = (e as CustomEvent<{ kind: string; dest?: string; on?: boolean; dir?: number }>).detail; if (d.kind === 'course' && d.dest) setDest(d.dest); else if (d.kind === 'engage') window.setTimeout(() => act.current?.engage(!!d.on), 50); else if (d.kind === 'warp') act.current?.warp(d.dir ?? 1); }; window.addEventListener('fly:cmd', h); return () => window.removeEventListener('fly:cmd', h); }, []);
  useEffect(() => { try { return installErrorLog(window.localStorage); } catch { return undefined; } }, []);

  useEffect(() => {
    const el = host.current; if (!el) return; let dispose = () => {}; let dead = false;
    void (async () => {
      const THREE = await import('three'); if (dead) return; let alive = true; /* declared before the first await below: the async look/physics loaders read it */
      const params = new URLSearchParams(window.location.search), legacyEarth = params.get('scene') === 'legacy'; /* the old separate Earth scene, kept behind this switch */
      /* the one-time set-up below is cut into slices: each await lets a frame (and the loading screen) breathe, so no single task runs long */
      const yieldFrame = () => new Promise<void>((r) => { let d = false; const f = () => { if (!d) { d = true; r(); } }; requestAnimationFrame(f); window.setTimeout(f, 50); });
      const canvas = document.createElement('canvas'); canvas.style.cssText = 'width:100%;height:100%;display:block;touch-action:none'; el.appendChild(canvas);
      const renderer = new THREE.WebGLRenderer({ canvas, antialias: perfStage() < 1, logarithmicDepthBuffer: true, powerPreference: 'high-performance' });
      renderer.setPixelRatio(gfx(window.devicePixelRatio || 1).pr); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
      const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(55, 1, 0.5, 1e9);
      const haze = new THREE.FogExp2(0x000000, 0); scene.fog = haze; let hazeAt = 0; /* from the start, so no material is rebuilt later */
      let envH: { dispose(): void } | null = null; void setupLook(THREE, renderer, scene, { intensity: 0.25, exposure: 1.1 }).then((h) => { if (alive) envH = h; else h.dispose(); });
      const cd = cdRef.current!; let clipDriven = false, clipJp: { phase: 'spool' | 'jump'; t: number; d: number } | null = null; /* the clip editor (F4 panel, F10 record): src/lib/fly/clips */
      const fit = () => { if (cd.sizeApplied) return; const r = el.getBoundingClientRect(); renderer.setSize(Math.max(1, r.width), Math.max(1, r.height), false); camera.aspect = r.width / Math.max(1, r.height); camera.updateProjectionMatrix(); };
      fit(); const ro = new ResizeObserver(fit); ro.observe(el); const gone = () => { if (!dead) return false; alive = false; try { ro.disconnect(); renderer.dispose(); canvas.remove(); } catch { /* already gone */ } return true; }; /* unmounted during the sliced set-up: free what exists so far */
      for (const ms of [800, 3500, 9000]) window.setTimeout(() => { try { void (renderer as unknown as { compileAsync?: (s: unknown, c: unknown) => Promise<unknown> }).compileAsync?.(scene, camera)?.catch?.(() => {}); } catch { /* not supported */ } }, ms); // shaders are built while it loads, not on first sight


      // ── state ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
      let shipId = 'kestrel', crewP = crewPerks([]); try { const g0 = loadGame(); shipId = g0.hangar.selected; crewP = crewPerks(g0.crew ?? []); } catch { /* default ship */ }
      cd.shipId = shipId; try { cd.load(localStorage); } catch { /* no storage */ } const TORCH_SHIP = deepSpaceShip(shipId), ship = { ...TORCH_SHIP };
      await loadRealMap('Earth'); if (dead) return; /* the Earth's picture first: the ground heights come from it, so nothing is placed on a flat Earth and then moved */
      const fromEarth = takeHandoff('space'), startH = takeHandoff('start'), fromGround = takeHandoff('ground');
      let jumpFromEarth = fromEarth?.jump ?? '';
      const resumed = fromEarth || startH || fromGround ? null : takeResume('space');
      const startAt = (body: BodyId, altKm: number, jd: number): SpaceState => { const r = radiusOf(body) + altKm * 1000, vc = Math.sqrt(muOf(body) / r), sd = unit(helioPos(body, jd).map((x) => -x) as V3), side = unit([-sd[1], sd[0], 0]); // start over the sunlit side, moving along the terminator
        const rd = unit([sd[0] * 0.8 + side[0] * 0.6, sd[1] * 0.8 + side[1] * 0.6, 0.15]), vd = unit([-rd[1], rd[0], 0]); return { jd, ref: body, pos: [rd[0] * r, rd[1] * r, rd[2] * r], vel: [vd[0] * vc, vd[1] * vc, 0], ship: { ...TORCH_SHIP }, landed: null }; };
      const nowJd = () => jdFromUnixMs(Date.now());
      const bodyParam = params.get('at') as BodyId | null;
      const initial = (): SpaceState => fromGround ? ((): SpaceState => { const pos = surfacePoint('Earth', fromGround.jd, fromGround.lat, fromGround.lon, heightAt('Earth', fromGround.lat, fromGround.lon)); return { jd: fromGround.jd, ref: 'Earth', pos, vel: groundVelocity('Earth', fromGround.jd, pos), ship: { ...TORCH_SHIP }, landed: { lat: fromGround.lat, lon: fromGround.lon } }; })() : resumed ? { jd: resumed.jd, ref: resumed.ref as SpaceState['ref'], pos: [...resumed.pos], vel: [...resumed.vel], ship: { ...TORCH_SHIP, fuelKg: resumed.fuelKg }, landed: resumed.landed } : fromEarth ? fromEarthFixed(fromEarth.pos, fromEarth.vel, fromEarth.jd, ship) : startH ? startAt(startH.body as BodyId, startH.altKm, startH.jd) : startAt(bodyParam && BODIES.some((b) => b.id === bodyParam) ? bodyParam : 'Earth', num(params.get('alt'), 400), nowJd());
      const s: SpaceState = initial(); if (resumed?.savedAt && resumed.stage === 'fly' && !resumed.landed && s.ref !== 'Sun') { // the ship went on round its orbit while you were away
        const away = Math.max(0, (Date.now() - resumed.savedAt) / 1000), mu = muOf(s.ref), o = orbitView(s.pos, s.vel, mu, radiusOf(s.ref), 4); if (away > 2 && o.clear && o.high !== null && o.low > 10_000) { const k = kepler(mu, s.pos, s.vel, away); s.pos = [...k.r] as V3; s.vel = [...k.v] as V3; s.jd += away / 86400; } }
      let spawn0 = { ref: s.ref, pos: [...s.pos] as V3, vel: [...s.vel] as V3 };
      let target: Target | null = targetOf(startH?.dest ? 'site:' + startH.dest : params.get('dest') ? 'site:' + params.get('dest') : ''); let auto = params.get('auto') === '1' && !!target;
      if (target) setDest(target.kind === 'site' ? 'site:' + target.siteId : 'body:' + target.id);
      let mode: 'SCM' | 'NAV' = params.get('auto') === '1' ? 'NAV' : 'SCM', spool = mode === 'NAV' ? 1 : 0, pendingAuto = false, bHeld = 0, bDone = false; const power: [number, number, number] = [2, 2, 2];
      const rship = rosterOf(shipId) ?? rosterOf('kestrel')!; const e0Cargo = rship.cargoT; let sys: Systems = newSystems(rship); const phys: { world: PhysicsWorld | null } = { world: null }; void PhysicsWorld.create().then((w) => { if (!alive) { w.dispose(); return; } w.addStatic('station', stationColliders(stnDef.kind)); w.addDynamic('ship', { pos: [0, 0, 0], mass: 5000, shape: { kind: 'box', h: [3.2, 2.6, 8] }, restitution: 0.3 }); phys.world = w; });
      const fx = new ExplosionFx(THREE, scene); let exploded = false, boomSeed = 1, boomAge = 99; // boomAge: seconds since the last big explosion, drives a short slow-motion so the blast can be seen
      const boom = (pos: V3, vel: V3, energy: number, mass: number) => { const sf = s.ref === 'Sun' ? null : surfaceOf(s); const rho = s.ref === 'Sun' || !sf ? 0 : airDensity(bodyById(s.ref as BodyId), Math.max(0, sf.agl)); fx.spawn(pos, vel, energy, mass, rho, ++boomSeed * 7919); boomAge = 0; };
      const rcs = (() => { const mp0 = massProps(shipMasses(16, s.ship.dryKg, s.ship.fuelKg)), a0 = 1.3 / (1 + 0.7 * (rship.size ?? 1)); return standardLayout(16, 1, (Math.max(mp0.inertia[0], mp0.inertia[4], mp0.inertia[8]) * a0) / (8 * 0.15 * 16 * 0.6)); })(); const rcsMain = rcs.filter((t) => t.group === 'rcs'); let rcsActive = 0;
      const crates: { list: Crate[] } = { list: Array.from({ length: 4 }, (_, i) => ({ id: `c${i}`, mass: Math.max(40, (e0Cargo * 1000) / 4), x: (i % 2 ? 1 : -1) * 0.8, z: (i < 2 ? 1 : -1) * 1.2, secured: true, vx: 0, vz: 0 })) }; let cargoSecured = true;
      let cabin: Cabin = { volume: 6 + 8 * (rship.size ?? 1), pressure: 101325, temperature: 293, hole: 0 }, crewT = Infinity, slosh: Slosh = { theta: 0, omega: 0 };
      let routeQ: string[] = [], routeI = 0, routeOn = false, routePlan: RoutePlan | null = null, routeKey = ''; let ctCd = 0, mapOn = false, rdv = 0, scoopOn = false, stnRp: V3 | null = null, stnRv: V3 | null = null, scoopS: ScoopState | null = null, scanSave = 0, scanCache: { key: string; st: ReturnType<typeof newScan> } | null = null; let circ = false; let nd: ManNode | null = null, ndExec = false, ndDone = 0; let sloshTau = 0; const wCmd = [0, 0, 0], bodyW = [0, 0, 0]; let attTarget: import('three').Quaternion | null = null; const shipLen = 16; let enemyCd = 3, padA = false, padB = false, padX = false, padY = false; let stnD = NaN, stnV = NaN; let contacts: Contact[] = spawnContacts(Math.floor(s.jd) % 9973, [0, 0, 0], 5), sel = '', fireCd = 0;
      const cgroup = new THREE.Group(); scene.add(cgroup); const cmesh = new Map<string, import('three').Object3D>(); const cmodel = new Set<string>();
      /* what other ships look like from the seat: a glow that never shrinks below a readable dot, the real hull once close, and a bolt for every shot they fire */
      const glowTex = (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d')!, gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.7)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(cv); return t; })();
      const hostileShots: { m: import('three').Mesh; t: number; from: import('three').Vector3 }[] = [];
      const fireBolt = (from: V3) => { const f = new THREE.Vector3(...C(from)), m = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 1, 6), new THREE.MeshBasicMaterial({ color: 0xff3a2a, transparent: true, opacity: 1, depthTest: false })); m.renderOrder = 20; scene.add(m); hostileShots.push({ m, t: 0, from: f }); window.dispatchEvent(new Event('fly:glitch')); playClip('laserSmall_001', 0.5, 0.85); };
      // Co-orbiting station (primitives): a ring, hub and spokes 6 km ahead on the starting orbit; dock within 80 m and 3 m/s to refuel and repair.
      const stn = { on: s.ref !== 'Sun' && !!s.pos, ref: s.ref, jd0: s.jd, r0: norm(s.pos), h: unit([s.pos[1] * s.vel[2] - s.pos[2] * s.vel[1], s.pos[2] * s.vel[0] - s.pos[0] * s.vel[2], s.pos[0] * s.vel[1] - s.pos[1] * s.vel[0]] as V3), p0: [...s.pos] as V3, n: Math.sqrt(muOf(s.ref as BodyId) / Math.pow(norm(s.pos), 3)), docked: false, cool: 0, hint: false, call: 0 };
      const stnOff = startH?.own ? 250 : 6000; /* launching from your own station: it is 250 m away, not 6 km */ const stnAt = (jd: number): { pos: V3; vel: V3 } => { const ph = stnOff / stn.r0 + stn.n * (jd - stn.jd0) * 86400, c = Math.cos(ph), sn = Math.sin(ph), k = stn.h, v = stn.p0; const kv = dot(k, v); const cr: V3 = [k[1] * v[2] - k[2] * v[1], k[2] * v[0] - k[0] * v[2], k[0] * v[1] - k[1] * v[0]]; const pos: V3 = [v[0] * c + cr[0] * sn + k[0] * kv * (1 - c), v[1] * c + cr[1] * sn + k[1] * kv * (1 - c), v[2] * c + cr[2] * sn + k[2] * kv * (1 - c)]; const vel: V3 = [(k[1] * pos[2] - k[2] * pos[1]) * stn.n, (k[2] * pos[0] - k[0] * pos[2]) * stn.n, (k[0] * pos[1] - k[1] * pos[0]) * stn.n]; return { pos, vel }; };
      const ownSt = (() => { try { return loadGame().station; } catch { return undefined; } })(); const defFor = (body: string): StationDef => ownSt && body === 'Earth' ? { id: 'own-station', name: ownSt.name, kind: ownSt.kind, body: 'Earth', services: ['refuel', 'repair', 'market', 'missions', 'medbay', 'hangar'], spin: ownSt.kind === 'ring' } : stationFor(body); const freeAt = (m: 'fuel' | 'repair') => stnDef.id === 'own-station' && ownHas({ station: ownSt }, m);
      let stnDef = defFor(String(s.ref)), stnGroup = buildStation(THREE, stnDef.kind); scene.add(stnGroup);
      const streaks = createStreaks(THREE); scene.add(streaks.object);
      const jumpFlash = createFlash(THREE); camera.add(jumpFlash.object); let arrivedT = 99, streakS = 0; const streakDir = new THREE.Vector3(0, 0, 1);
      let jump: Jump | null = null, stopSound = () => {};
      let pingUntil = 0, pingReady = 0;
      let haz = newHazards(), hazHull = 1, venting = false;
      let skin = newSkin(), skinSaid = '', travelDays = 0;
      let heatEase = false, eased = false; let flightT0 = performance.now(), flightMax = 0, flightKm = 0; let landAssist = false, matchOn = false, limitV = 0; let throttle = 0, sas: Sas = fromEarth ? 'prograde' : 'free', warpI = Math.max(0, WARPS.indexOf(num(params.get('warp'), 1))), toast = '', toastUntil = 0, crashed: string | null = null, landedAt: string | null = resumed?.landed ? 'Parked' : null;

      await yieldFrame(); if (gone()) return;
      // ── scene objects ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
      const SAT_SIZE: Record<string, number> = { station: 70, observatory: 14, comms: 8, navigation: 5, science: 6, relay: 10, lander: 3, probe: 4, debris: 1.5, depot: 40, shipyard: 120, mining: 60, defence: 30 }, SAT_COL: Record<string, number> = { station: 0xcfe3f0, observatory: 0xe0c070, comms: 0xb0c8e0, navigation: 0x70d0a0, science: 0xd0a0e0, relay: 0xe0e0a0, lander: 0xc0a080, probe: 0xe8d8a0, debris: 0x808080, depot: 0xa0c0ff, shipyard: 0xf0f0f0, mining: 0xc08040, defence: 0xe06060 };
      let debrisN = 0, debrisCd = 0, threat: null | { name: string; tca: number; miss: number; rel: number } = null; let removedDeb = new Set<number>(); try { removedDeb = new Set(loadGame().salvage?.removed ?? []); } catch { /* no save */ } let salvNear: { id: number; kind: import('@/lib/fly/worlds/debris').DebrisKind; mass: number; sz: number; d: number; rel: number; name: string } | null = null; let placed: Placed[] = placedFor(String(s.ref)), placedRef = s.ref, satNear: { name: string; kind: string; rp: V3; rv: V3 } | null = null;
      const satPool = Array.from({ length: 10 }, () => { const g = new THREE.Group(); g.visible = false; scene.add(g); return { g, key: '' }; });
      const dustGeo = new THREE.BufferGeometry(); dustGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(400 * 3), 3)); const dustPts = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0xffe9c0, size: 3, sizeAttenuation: false, transparent: true, opacity: 0.9 })); dustPts.frustumCulled = false; dustPts.visible = false; scene.add(dustPts);
      const bodyOfId = (id: string): BodyId | null => (id.startsWith('body:') ? (id.slice(5) as BodyId) : id.startsWith('site:') ? ((siteById(id.slice(5))?.body as BodyId) ?? null) : null);
      const routeStops = (): BodyId[] => { const first = (s.ref === 'Sun' ? 'Earth' : s.ref) as BodyId; return [first, ...routeQ.map(bodyOfId).filter((b): b is BodyId => !!b)]; };
      const replan = () => { const key = `${routeQ.join(',')}|${String(s.ref)}`; if (key === routeKey) return; routeKey = key; routePlan = routeQ.length ? planRoute(routeStops(), s.jd, { ispS: TORCH_SHIP.ispS, dryKg: TORCH_SHIP.dryKg, fuelKg: TORCH_SHIP.fuelKg, accel: TORCH_SHIP.thrustN / (TORCH_SHIP.dryKg + TORCH_SHIP.fuelKg) }) : null; };
      const nextLeg = () => { if (!routeOn) return; routeI++; if (routeI >= routeQ.length) { routeOn = false; say('Route complete'); return; } replan(); const leg = routePlan?.legs[routeI]; if (leg && s.ship.fuelKg < leg.fuelKg) { routeOn = false; say(`Route paused at ${bodyById(leg.from).name}: dock to refuel (next leg needs ${(leg.fuelKg / 1000).toFixed(1)} t), then Fly route`); return; } target = targetOf(routeQ[routeI]); if (target) { auto = true; sas = 'free'; say(`Route leg ${routeI + 1}/${routeQ.length}: ${bodyById(bodyOfId(routeQ[routeI])!).name}`); } };
      const C = (v: V3): V3 => [v[0], v[2], -v[1]]; // ecliptic (z north) → three (y north)
      const basis = (m: ArrayLike<number>) => new THREE.Matrix4().makeBasis(new THREE.Vector3(...C([m[0], m[3], m[6]])), new THREE.Vector3(...C([m[1], m[4], m[7]])), new THREE.Vector3(...C([m[2], m[5], m[8]])));
      const sunLight = new THREE.DirectionalLight(0xfff4e0, 2.3); scene.add(sunLight); const ambient = new THREE.AmbientLight(0x303848, 0.5); scene.add(ambient); let nightLift = 0; scene.add(camera); /* the hand light and the ship lamps are made the first time they are used: a light added later recompiles every material once, so by default the scene carries none */
      let hand: import('three').SpotLight | null = null, handAim: import('three').Object3D | null = null; const ensureHand = () => { if (hand) return hand; hand = new THREE.SpotLight(0xfff0d0, 0, 90, 0.42, 0.55, 1.4); handAim = new THREE.Object3D(); hand.position.set(0.18, -0.12, 0); handAim.position.set(0, 0, -8); hand.target = handAim; camera.add(hand); camera.add(handAim); return hand; };
      const cone = createVapourCone(THREE, shipLen); scene.add(cone.mesh); /* the vapour cone at the speed of sound */
      let liteMs = 16, liteOn = false;
      let shipLightsOn = false; const lampSpots: import('three').SpotLight[] = [], lampGlow: import('three').Mesh[] = []; /* 0 by day … 1 deep night under the Earth's sky: ambient and exposure rise so the ground is moonlit, never black */
      const starGeo = new THREE.BufferGeometry(), sp = new Float32Array(3600); for (let i = 0; i < 1200; i++) { const u = Math.random() * 2 - 1, a = Math.random() * 6.283, r = Math.sqrt(1 - u * u); sp[i * 3] = r * Math.cos(a) * 7e8; sp[i * 3 + 1] = u * 7e8; sp[i * 3 + 2] = r * Math.sin(a) * 7e8; }
      starGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3)); const starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, depthWrite: false, transparent: true });
      const stars = new THREE.Points(starGeo, starMat); stars.frustumCulled = false; stars.renderOrder = -10; scene.add(stars);
      const sph = latLonSphere(384, 192), sphereGeo = new THREE.BufferGeometry(); sphereGeo.setAttribute('position', new THREE.BufferAttribute(sph.pos, 3)); sphereGeo.setAttribute('uv', new THREE.BufferAttribute(sph.uv, 2)); sphereGeo.setAttribute('normal', new THREE.BufferAttribute(sph.pos, 3)); sphereGeo.setIndex(new THREE.BufferAttribute(sph.idx, 1));
      /* five levels of detail for every planet and moon, by how big it looks: shared grids, made the first time a level is needed */
      const sphereLod = lodCache((lv) => { if (lv === 0) return sphereGeo; const [nx, ny] = SPHERE_LODS[lv]!, q = latLonSphere(nx, ny), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(q.pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(q.uv, 2)); g.setAttribute('normal', new THREE.BufferAttribute(q.pos, 3)); g.setIndex(new THREE.BufferAttribute(q.idx, 1)); return g; }); const lodOf = new Map<BodyId, number>();
      const sunMesh = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), new THREE.MeshBasicMaterial({ color: 0xfff1c0 })); scene.add(sunMesh);
      const glowCv = document.createElement('canvas'); glowCv.width = glowCv.height = 128; { const g = glowCv.getContext('2d')!, gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,240,200,1)'); gr.addColorStop(0.15, 'rgba(255,220,150,.55)'); gr.addColorStop(1, 'rgba(255,200,120,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); }
      const stnBeacon = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(glowCv), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false })); stnBeacon.visible = false; stnBeacon.renderOrder = 5; scene.add(stnBeacon); /* the station's approach beacon: seen from far off, flashing faster as you close, steady green once captured */
      const entryGlow = createEntryFx(THREE, new THREE.CanvasTexture(glowCv)); scene.add(entryGlow.group); const roar = createEntryRoar(), heatFlash = createFlash(THREE); camera.add(heatFlash.object); let heatNow = 0, heatSm = 0, blackedOut = false; /* re-entry: plasma sheath and tail, a warm flicker in the glass, the roar of the air */
      const trafficN = 4, traffic = new THREE.Group(); traffic.visible = false; scene.add(traffic); /* other ships coming and going at the station */
      { const hull = new THREE.MeshStandardMaterial({ color: 0x9aa3ad, metalness: 0.6, roughness: 0.45 }); for (let i = 0; i < trafficN; i++) { const c = new THREE.Group(), body = new THREE.Mesh(new THREE.ConeGeometry(3.2, 13, 7), hull), wing = new THREE.Mesh(new THREE.BoxGeometry(11, 0.5, 3.5), hull); body.rotation.x = Math.PI / 2; wing.position.z = -3; c.add(body, wing); const lamp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(glowCv), color: i % 2 ? 0xff5040 : 0x50ff80, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false })); lamp.scale.setScalar(9); lamp.position.set(5.5, 0, -3); c.add(lamp); traffic.add(c); } }
      const memKey = 'fly.junomem.v1'; const mem = juMem.fromJSON((() => { try { return localStorage.getItem(memKey); } catch { return null; } })()); const saveMem = () => { try { localStorage.setItem(memKey, juMem.toJSON(mem)); } catch { /* storage unavailable */ } }; let memAt = 0, flightClock = 0, dustSaid = false; const records = ghostRec.load((() => { try { return localStorage; } catch { return null; } })());
      const siteNow = (): string => { try { const lg = s.ref === 'Earth' ? surfaceOf(s) : null; return (lg && nearestPlace(lg.lat, lg.lon, PLACES)) || String(s.ref); } catch { return String(s.ref); } };
      let wasEclipsed = false, meteorAnn = '', meteorAt = 0; const meteorPool: Streak[] = [], meteorGeo = new THREE.BufferGeometry(), meteorPos = new Float32Array(24 * 6); meteorGeo.setAttribute('position', new THREE.BufferAttribute(meteorPos, 3));
      const meteorLines = new THREE.LineSegments(meteorGeo, new THREE.LineBasicMaterial({ color: 0xfff0d0, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); meteorLines.frustumCulled = false; meteorLines.visible = false; scene.add(meteorLines); /* meteor showers: a few nights a year, from the ground or from orbit */
      const sfx = () => (heard.audioMuted ? 0 : heard.audioVolume);
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(glowCv), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); scene.add(glow);
      // Planet textures: a small preview at once, the sharp version painted a few milliseconds per frame (never a freeze).
      let earthMapPending = false; /* the loading screen waits for the real map of the Earth */
      const textures = new Map<string, import('three').DataTexture>(); const painting: { id: BodyId; tex: import('three').DataTexture; job: ReturnType<typeof bodyTextureJob>; shownAt: number; small: boolean }[] = [];
      const texFor = (id: BodyId) => {
        let t = textures.get(id);
        if (!t) {
          const w = 512, h = 256, buf = new Uint8ClampedArray(w * h * 4); upscaleInto(bodyTexture(id, 48, 24), 48, 24, buf, w, h);
          t = new THREE.DataTexture(new Uint8Array(buf.buffer), w, h, THREE.RGBAFormat); t.colorSpace = THREE.SRGBColorSpace; t.flipY = true; /* rows run north to south, the sphere's v runs south to north */ t.wrapS = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; textures.set(id, t);
          // the job writes into the same memory the texture reads
          // a quarter-size pass first (a fraction of a second), then the full one over the top
          painting.push({ id, tex: t, job: bodyTextureJob(id, 128, 64), shownAt: performance.now(), small: true }, { id, tex: t, job: bodyTextureJob(id, w, h, new Uint8ClampedArray(t.image.data!.buffer)), shownAt: performance.now(), small: false });
          // a real map downloaded for this world replaces the painted one
          const own = t; if (id === 'Earth') earthMapPending = true; void (id === 'Earth' ? loadEarthGlobe().then((m) => m ?? loadRealMap(id)) : loadRealMap(id)).then((map) => {
            if (id === 'Earth') earthMapPending = false;
            if (!map || textures.get(id) !== own) return;
            for (let i = painting.length - 1; i >= 0; i--) if (painting[i].id === id) painting.splice(i, 1);
            own.dispose(); own.image = map as never; if (id === 'Earth') { own.generateMipmaps = true; own.minFilter = THREE.LinearMipmapLinearFilter; own.magFilter = THREE.LinearFilter; own.anisotropy = 8; } own.needsUpdate = true; if (id === 'Earth') earthFx.setMap(own);
          });
        }
        return t;
      };
      // every small pass comes before any full one, and the world you are at before the others
      const paintTextures = (now: number, here: string) => {
        const p = painting.find((q) => q.small && q.id === here) ?? painting.find((q) => q.small) ?? painting.find((q) => q.id === here) ?? painting[0]; if (!p) return;
        const done = p.job.step(6);
        if (p.small) { if (done) { upscaleInto(p.job.pixels, 128, 64, new Uint8ClampedArray(p.tex.image.data!.buffer), 512, 256); p.tex.needsUpdate = true; } }
        else if (done || now - p.shownAt > 700) { p.tex.needsUpdate = true; p.shownAt = now; }
        if (done) painting.splice(painting.indexOf(p), 1);
      };
      const atmMat = (col: number[]) => new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { col: { value: new THREE.Color(col[0], col[1], col[2]) }, sunV: { value: new THREE.Vector3(1, 0, 0) } },
        vertexShader: '#include <common>\n#include <logdepthbuf_pars_vertex>\nvarying vec3 vN; varying vec3 vV;\nvoid main(){ vN = normalize(normalMatrix*normal); vec4 mv = modelViewMatrix*vec4(position,1.0); vV = mv.xyz; gl_Position = projectionMatrix*mv;\n#include <logdepthbuf_vertex>\n}',
        fragmentShader: '#include <common>\n#include <logdepthbuf_pars_fragment>\nuniform vec3 col; uniform vec3 sunV; varying vec3 vN; varying vec3 vV;\nvoid main(){\n#include <logdepthbuf_fragment>\n float f = pow(1.0-abs(dot(normalize(vN), normalize(-vV))), 3.2); float lit = clamp(dot(normalize(vN), sunV)*0.8+0.25,0.0,1.0); vec3 c = mix(col, vec3(0.30,0.52,1.0), 0.55); gl_FragColor = vec4(c*f*lit*3.2, f*lit); }',
      });
      interface BodyObj { mesh: import('three').Mesh; atm: import('three').Mesh | null; textured: boolean }
      const objs = new Map<BodyId, BodyObj>();
      const earthFx = buildEarthFx(THREE);
      for (const b of BODIES) {
        if (objs.size % 3 === 2) { await yieldFrame(); if (gone()) return; }
        const col = new THREE.Color(b.colour), mesh = new THREE.Mesh(sphereGeo, new THREE.MeshStandardMaterial({ color: col, roughness: 1, metalness: 0 })); scene.add(mesh);
        let atm: import('three').Mesh | null = null; if (b.pressurePa > 2e3 || b.id === 'Pluto') { atm = new THREE.Mesh(new THREE.SphereGeometry(1, 256, 128), atmMat(b.sky[0] + b.sky[1] + b.sky[2] > 0 ? b.sky : [0.4, 0.5, 0.7])); scene.add(atm); atm.userData.base = (atm.material as import('three').ShaderMaterial).uniforms.col.value.clone(); }
        objs.set(b.id, { mesh, atm, textured: false });
      }
      const grains = new Map<string, { normal: import('three').Texture; rough: import('three').Texture }>();
      const grainFor = (kind: 'rock' | 'regolith') => { let g = grains.get(kind); if (!g) { const dt = sharedTextures(THREE, kind, { size: 512, repeat: 1 }), own = (t: import('three').Texture) => { const c = t.clone(); c.channel = 1; c.wrapS = c.wrapT = THREE.RepeatWrapping; c.anisotropy = 8; c.needsUpdate = true; return c; }; g = { normal: own(dt.normalMap), rough: own(dt.roughnessMap) }; grains.set(kind, g); } return g; };
      await yieldFrame(); if (gone()) return;
      let warned = false;
      let flat: { lat: number; lon: number } | null = null, stripAt = 0, stripSlope = 0; const dust = new Dust(), dustFloor = new THREE.Group(); dustFloor.add(dust.points); dustFloor.visible = false; scene.add(dustFloor); const ring = createTouchRing(THREE); scene.add(ring.mesh);
      let bodyLayer: import('@/lib/fly/space/bodyLayer').BodyLayer | null = null, bodyLayerLoading = false; /* the same tile pipeline for every other landable world */
      let earthLayer: import('@/lib/fly/space/earthLayer').EarthLayer | null = null, earthLayerLoading = false, vaultPending = !resumed && !legacyEarth && (takeVaultStart() || params.get('start') === 'vault'), lifeStarted = false, noteTimer = 0, hallHub = '', hubWasLanded = !!s.landed; const hubHeading = (laRad: number, loRad: number) => { const n = nearestHub(laRad * 180 / Math.PI, loRad * 180 / Math.PI); return n.km < 3 ? n.hub.heading : 0; };
      const walkKeys = new Set<string>(); /* held while walking outside: its own set, so your legs never work the ship's controls */
      const lifeOn = () => !!earthLayer?.life && earthLayer.life.stage !== 'fly'; const lifeKeys = new Set<string>(); /* the keys held while the life has the stage: kept apart so the ship never feels them */
      let patchN = 101; /* grid size of the ground patch: five levels by height, full detail near the ground and whenever you walk on it */
      let patch: { mesh: import('three').Mesh; id: BodyId; lat: number; lon: number; half: number; near: number } | null = null;
      const patchMat = deTile(THREE, new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, side: THREE.DoubleSide, vertexColors: true }), { macro: false });
      let foot = 0; const shipGroup = new THREE.Group(); let shipModel: import('@/lib/fly/ship/models').ShipModel | null = null; void loadShipModel(THREE, shipId, 16).then((m) => { if (!alive) { m.dispose(); return; } shipModel = m; foot = m.foot; m.setGear(0); shipGroup.add(m.root); /* compile its shaders now, off the first drawn frame, so showing it never hitches */ try { void (renderer as unknown as { compileAsync?: (o: unknown, c: unknown) => Promise<unknown> }).compileAsync?.(scene, camera); } catch { /* optional */ } });
      const plume = new THREE.Group(); /* (kept for the views that hide the exhaust) */ let jets: { p: ReturnType<typeof createPlume>; kind: 'main' | 'lift' | 'pod' }[] | null = null; scene.add(shipGroup); /* one plume on every engine nozzle of the model, made when the model arrives */
      // last frame's attitude, so nozzles and control surfaces follow however the ship is actually turning (stick or autopilot)
      const lastAtt = new THREE.Quaternion(), dAtt = new THREE.Quaternion(), clamp1 = (v: number) => Math.max(-1, Math.min(1, v));

      await yieldFrame(); if (gone()) return;
      // ── controls ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
      const att = new THREE.Quaternion(), keys = new Set<string>(); let camYaw = 0.4, camPitch = 0.25, camDist = 46; const chase = createChase(THREE);
      const simple = loadFlightSettings().simpleControls;
      /** Hovering close to a solid surface, throttle idle: the simple keys move the ship like a hovercraft. */
      let hoverPref = loadFlightSettings().hoverAssist, flown = false; { const p0 = loadFlightSettings(); showRef.current = { buildings: p0.buildingsOn, imagery: p0.imageryOn, hover: p0.hoverAssist }; }
      let hoverOn = loadFlightSettings().hoverAssist !== false, gearIsDown = !!s.landed; /* H toggles the hover assist; both it and the gear follow the same rules on every world (sim/lowflight.ts) */
      const lowDown = () => { if (s.ref === 'Sun') return false; const sf = surfaceOf(s); return !!sf && hoverActive(simple && hoverOn, bodyById(s.ref as BodyId).landable, throttle > 0, auto, { agl: sf.agl, speed: sf.speed, climb: sf.vertical, landed: !!s.landed }); };
      const nose = () => new THREE.Vector3(0, 0, 1).applyQuaternion(att), toEcl = (v: import('three').Vector3): V3 => [v.x, -v.z, v.y];
      /** The ship's nose and roof in the Earth-fixed frame, for a hand-over that keeps the attitude. */
      const attEcef = () => { const M = bodyFrame('Earth', s.jd), tE = (v: V3): V3 => [M[0] * v[0] + M[3] * v[1] + M[6] * v[2], M[1] * v[0] + M[4] * v[1] + M[7] * v[2], M[2] * v[0] + M[5] * v[1] + M[8] * v[2]], u = new THREE.Vector3(0, 1, 0).applyQuaternion(att); return { nose: tE(toEcl(nose())), up: tE(toEcl(u)) }; };
      const aim = (dir: V3) => { const z = new THREE.Vector3(...C(unit(dir))), hint = s.ref === 'Sun' ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(...C(unit(s.pos))), up0 = Math.abs(z.dot(hint)) > 0.98 ? new THREE.Vector3(1, 0, 0) : hint, x = new THREE.Vector3().crossVectors(up0, z).normalize(), y = new THREE.Vector3().crossVectors(z, x); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); };
      { const v0 = s.ref === 'Sun' ? s.vel : s.vel; att.copy(aim(norm(v0) > 1 ? v0 : unit(s.pos))); }
      if (resumed) att.set(...resumed.att);
      if (fromEarth?.nose && fromEarth.up) { const M = bodyFrame('Earth', s.jd), toI = (v: V3): V3 => [M[0] * v[0] + M[1] * v[1] + M[2] * v[2], M[3] * v[0] + M[4] * v[1] + M[5] * v[2], M[6] * v[0] + M[7] * v[1] + M[8] * v[2]], z = new THREE.Vector3(...C(unit(toI(fromEarth.nose)))), y0 = new THREE.Vector3(...C(unit(toI(fromEarth.up)))), x = new THREE.Vector3().crossVectors(y0, z).normalize(), y = new THREE.Vector3().crossVectors(z, x); if (x.lengthSq() > 0.5) att.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); } /* same attitude as the Earth scene */
      /** A resting ship stands level on its feet, keeping its heading. */
      /** Flat on its feet, roof up, keeping its heading. These ships lift and land level on their thrusters. */
      /** The nose turns the way a real ship's does: thrusters speed it up, hold a top rate, and slow it to stop on the heading (angular acceleration and rate are limited, nothing snaps). */
      const cabinFx = new CabinMotion(); let lastVelFx: V3 = [0, 0, 0];
      let circBurn = false, circSay = 0; let angW = 0, settleT = 0; const bump = { y: 0, v: 0 }; /* the landing legs as a spring and damper: the hull's height above its resting position, m, and its speed */
      /* The automatic turns (spooling the drive, settling after it, the landing approach) use the very same thrusters and attitude controller as the player's point-at-target hold, so they are turns you could fly yourself with the controller. */
      const turnTo = (target: import('three').Quaternion, dt: number, _wMax: number, _aMax: number): number => {
        const mp = massProps([...shipMasses(shipLen, s.ship.dryKg, s.ship.fuelKg), ...cratePoints(crates.list)]), alpha = 1.3 / (1 + 0.7 * (rship.size ?? 1)), mt: [number, number, number] = [mp.inertia[0] * alpha, mp.inertia[4] * alpha, mp.inertia[8] * alpha], gains = gainsFor(mp.inertia, mt, 1.8 + 0.45 * (rship.size ?? 1));
        const n = Math.max(1, Math.ceil(dt / 0.02)), h2 = dt / n; let b: Body = { q: [att.x, att.y, att.z, att.w] as PQ, w: [bodyW[0], bodyW[1], bodyW[2]] };
        for (let i = 0; i < n; i++) { const tau = attitudeTorque(b, [target.x, target.y, target.z, target.w], mp.inertia, gains), x = allocate(rcsMain, mp.com, [0, 0, 0], [tau[0], tau[1], tau[2]], 24); rcsMain.forEach((t, k) => spoolTo(t, x[k], h2)); const ft = netForceTorque(rcsMain, mp.com); b = stepBody(b, [ft.tau[0], ft.tau[1], ft.tau[2]], mp.inertia, h2); }
        att.set(b.q[0], b.q[1], b.q[2], b.q[3]); bodyW[0] = b.w[0]; bodyW[1] = b.w[1]; bodyW[2] = b.w[2]; angW = Math.hypot(b.w[0], b.w[1], b.w[2]); return att.angleTo(target);
      };
      const levelled = () => { const up = new THREE.Vector3(...C(unit(s.pos))), f = new THREE.Vector3(0, 0, 1).applyQuaternion(att); f.addScaledVector(up, -f.dot(up)); if (f.lengthSq() < 1e-4) { f.set(0, -1, 0).applyQuaternion(att); f.addScaledVector(up, -f.dot(up)); } f.normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(up, f), up, f)); };
      const level = () => { att.copy(levelled()); };
      const padSt: { current: PadSticks | null } = { current: null };
      /* a menu or text box that keeps the keyboard after you pick from it would swallow every flight key: give the keys back when a choice is made, or on Escape */
      const giveBack = () => { const el = document.activeElement as HTMLElement | null; if (el && el !== document.body && /^(SELECT|INPUT|BUTTON)$/.test(el.tagName)) el.blur(); };
      document.addEventListener('change', giveBack, true);
      const onKey = (e: KeyboardEvent) => {
        const t = e.target as HTMLElement | null; if (e.key === 'Escape') giveBack(); if (t && /^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName)) return; if (e.ctrlKey || e.metaKey || e.altKey) return;
        if ((e.ctrlKey || e.metaKey) && e.key.length === 1) return; // browser shortcuts (Ctrl+R, Ctrl+Shift+R...) are not game keys: Ctrl+Shift+R must only refresh the page
        let k = e.key.length === 1 ? e.key.toLowerCase() : e.key; if (k === '<') k = ','; else if (k === '>') k = '.'; /* the shifted warp keys */
        if (e.type === 'keydown' && !e.repeat && (k === 'F10' || k === 'F4')) { e.preventDefault(); if (k === 'F4') { setStudio((o) => !o); return; } if (cd.state === 'recording') { cd.stopRecording(localStorage); say(cd.note); } else if (cd.startRecording()) say('Recording: press F10 to stop'); else say('Finish or stop the clip first'); return; }
        if (e.type === 'keydown' && !e.repeat && (k === '{' || k === '}')) { s.jd += k === '{' ? -0.25 : 0.25; say(`Time ${k === '{' ? '−' : '+'}6 h`); return; } /* time of day, as in the Earth scene */
        if (e.type === 'keydown' && !e.repeat && photoRef.current.on && (k === 'Escape' || k === 'p')) { setPhoto(false); setPhotoFov(0); return; }
        if (e.type === 'keydown' && !e.repeat && k === 'p' && !(nd && !ndExec) && !lifeOn() && walkOut.mode === 'none') { setPhoto(true); setPhotoFov(0); say('Photo mode: P or Esc to leave'); return; }
        if (e.type === 'keydown' && !e.repeat && k === 'm' && !nd) { setMinimapOn((v) => !v); return; }
        if ((lifeOn() || walkOut.mode !== 'none') && k === 'k') { if (e.type === 'keydown' && !e.repeat) toggleLamps(); return; } /* the ship's lights work from outside too */
        if ((lifeOn() || walkOut.mode !== 'none') && k === 'Tab') { e.preventDefault(); if (e.type === 'keydown') { if (!e.repeat) openWheel(); } else closeWheel(true); return; }
        if ((lifeOn() || walkOut.mode !== 'none') && k === 'r' && handArm()) { if (e.type === 'keydown' && !e.repeat) { trig = reloadArm(trig, handArm()!); say('Reloading'); } return; }
        if (lifeOn()) { // the Vault, the lift or the surface walk: the keys move you, E uses what you face
          if (e.type === 'keyup') lifeKeys.delete(k); else { lifeKeys.add(k); if (!e.repeat && (k === 'e' || k === 'Enter')) lifeAct.current(); if (k === ' ' || k.startsWith('Arrow')) e.preventDefault(); }
          return;
        }
        if (walkOut.mode !== 'none') { // on foot: the keys move you, not the ship
          if (e.type === 'keyup') { walkKeys.delete(k); keys.delete(k); } else { walkKeys.add(k); if (!e.repeat && k === 'v') walkOut.toggleView(); if (!e.repeat && (k === 'e' || k === 'Enter')) { if (walkOut.board()) { walkKeys.clear(); keys.clear(); } } if (k === ' ' || k.startsWith('Arrow')) e.preventDefault(); }
          return;
        }
        if (e.type === 'keydown' && !e.repeat && k === 'o') { stepOut(); return; }
        if (e.type === 'keydown' && !e.repeat && k === 'j' && !nd) { if (jump && jump.phase !== 'jump') { jump = null; stopSound(); setQOn(''); say('Jump cancelled'); } else if (!jump) { keys.clear(); setQMenu((v) => !v); } return; }
        if (e.type === 'keydown' && k === 'Escape') setQMenu(false);
        if (jump) return; // the drive is flying
        if (e.type === 'keydown' && !e.repeat && k === '3') { venting = !venting; say(venting ? 'Venting cabin air: fires go out' : 'Vent closed'); return; }
        if (e.type === 'keydown' && !e.repeat && k === '1') { const now = performance.now(), scan = rosterOf(shipId)?.slots.scanner ?? 1; if (now < pingReady) say('Radar recharging'); else { pingReady = now + PING_COOLDOWN * 1000; pingUntil = now + PING_SECONDS * 1000; const got = ping(contacts, scan); say(got.length ? `Ping: ${got.length} contacts, nearest ${got[0].ship.name} at ${(Math.hypot(...got[0].pos) / 1000).toFixed(1)} km` : `Ping: nothing within ${pingRange(scan) / 1000} km`); } return; }
        if (e.type === 'keydown' && !e.repeat && k === '2') { const r = hail(contacts, sel); say(r ? `${r.from}: "${r.text}"` : 'No one answers'); return; }
        if (e.type === 'keydown' && !e.repeat && k === '-') { if (cabin3) sit(); else standUp(); return; }
        if (e.type === 'keydown' && !e.repeat && k === ']') { opsActions.fire(); return; }
        if (e.type === 'keydown' && !e.repeat && k === '=') { opsActions.decoy(); return; }
        if ((cabin3 || ops.inHall) && walkOut.mode === 'none') { if (e.type === 'keyup') cabinKeys.delete(k); else cabinKeys.add(k); return; } // on your feet, the keys are your legs, not the ship's
        if (e.type === 'keyup') { keys.delete(k); if (k === 'b') { bHeld = 0; bDone = false; } return; } keys.add(k);
        if (k === 'z') throttle = 1; if (k === 'x') throttle = 0; if (k === 'g') api.engage(!auto); if (k === '/') { if (!target) say('Match velocity needs a target (U to aim at it)'); else { matchOn = !matchOn; say(matchOn ? 'Match velocity ON: the ship burns to match the target' : 'Match velocity off'); } } if (k === '\\') { if (limitV > 0) { limitV = 0; say('Speed limiter off'); } else { limitV = Math.max(5, Math.round(norm(s.vel))); say(`Speed limiter ON at ${fmtSpeed(limitV)}`); } }
        if (k === 'l') { if (s.ref === 'Sun' || s.landed || !bodyById(s.ref as BodyId).landable) say('Nothing solid below to land on'); else { landAssist = !landAssist; say(landAssist ? 'Landing for you. L or any flight key takes over' : 'Land assist off'); } } if (k === 't') sas = 'prograde'; if (k === 'r') sas = 'retro'; if (k === 'y') sas = 'radial'; if (k === 'u') sas = 'target'; if (k === 'c') sas = 'free';
        if (k === 'v' && !e.repeat) cycleCamera();
        if (k === 'k' && !e.repeat && e.type === 'keydown' && !(nd && !ndExec)) { toggleLamps(); return; }
        if (k === 'h' && !e.repeat && e.type === 'keydown') { if (!simple) say('Hover assist needs the simple controls (Menu > Settings)'); else { hoverOn = !hoverOn; say(hoverOn ? 'Hover assist on' : 'Hover assist off'); } }
        if (k === 'Tab') { e.preventDefault(); setHolo(true); } if (k === 'n') { learn('node'); if (nd) { nd = null; ndExec = false; say('Maneuver node removed'); } else if (!s.landed) { try { nd = presetRaise(s, 'apo', Math.max(1, orbitInfo(muOf(s.ref), s.pos, s.vel).apo) * 1.0001); nd.prograde = 0; } catch { nd = { inS: 120, prograde: 0, normal: 0, radial: 0 }; } if (!Number.isFinite(nd.inS)) nd.inS = 120; say('Maneuver node placed'); } } if (nd && !ndExec) { const st = e.shiftKey ? 100 : 10; if (k === 'i') nd.prograde += st; if (k === 'k') nd.prograde -= st; if (k === 'l') nd.radial += st; if (k === 'j') nd.radial -= st; if (k === '8') nd.normal += st; if (k === '7') nd.normal -= st; if (k === 'p') nd.inS += e.shiftKey ? 600 : 60; if (k === ';') nd.inS = Math.max(5, nd.inS - (e.shiftKey ? 600 : 60)); } if (k === 'm' && nd) { ndExec = !ndExec; ndDone = 0; auto = false; circ = false; say(ndExec ? 'Executing maneuver node' : 'Node execution cancelled'); } if (k === '5' || k === '6') { try { const g = loadGame(), sc = (g.science ??= newScience()), b = bodyById(s.ref as BodyId), sf = surfaceOf(s), agl = sf ? sf.agl : norm(s.pos), atmo = airDensity(b, 100) > 0 ? 100_000 : 0; const sit = situationOf(!!s.landed, agl, atmo, b.radiusKm * 1000); let tot = 0; for (const x of EXPERIMENTS) tot += runExperiment(sc, x.id, b.id, sit, k === '5' ? 'recover' : 'transmit').gained; saveGame(g); say(tot > 0 ? `Science +${tot.toFixed(1)} (${sc.points.toFixed(0)} total) · ${b.name} ${sit.replace('-', ' ')}` : 'No new science here'); learn('science'); learn(`science:${b.id}`); } catch { say('Science unavailable'); } } if (k === '9') { rdv = (rdv + 1) % 3; auto = false; circ = false; say(['Rendezvous aids off', 'Match velocity with the nearest object', 'Rendezvous approach to the nearest object'][rdv]); } if (k === '3') { scoopOn = !scoopOn; say(scoopOn ? 'Fuel scoop deployed' : 'Fuel scoop retracted'); } if (k === '4') { try { if (s.ref === 'Sun') { say('No world to scan'); } else { const b = bodyById(s.ref as BodyId), g = loadGame(), sc = ((g.scans ??= {})[b.id] ??= newScan()), r = rosterOf(shipId), res = launchProbe(sc, b.id, norm(s.pos) - radiusOf(s.ref), r?.slots.scanner ?? 1); if (res.step?.revealed.length) say(`Probe found: ${res.step.revealed.map((f) => FEATURE_NAME[f.kind]).join(', ')}`); else say(res.note); if (res.step?.reward) { g.credits += res.step.reward.credits; g.earned += res.step.reward.credits; (g.science ??= newScience()).points += res.step.reward.science; say(`${b.name} fully mapped: +${res.step.reward.credits.toLocaleString()} cr, +${res.step.reward.science} science`); } saveGame(g); scanCache = null; learn(`scan:${b.id}`); } } catch { say('Scan unavailable'); } } if (k === '0') { try { const t = salvNear, ro = rosterOf(shipId); if (!t) say('No salvage target in range'); else { const gr = canGrapple(t.d, t.sz, t.rel, ro?.slots.tool ?? 0, t.kind); if (!gr.ok) say(gr.reason); else { const g = loadGame(), log = (g.salvage ??= newSalvage()), got = takeDebris(log, t.id, t.kind, t.mass); if (got) { removedDeb.add(t.id); ops.event({ type: 'salvage' }); { const cc = Math.round(got.credits * crewP.salvageMul); g.credits += cc; g.earned += cc; } if (got.science) (g.science ??= newScience()).points += got.science; saveGame(g); learn('salvage'); logEvent('salvage', t.name); careerDo((cr) => cBump(cr, 'salvaged')); say(`Salvaged ${t.name}: +${got.credits.toLocaleString()} cr${got.science ? `, +${got.science} science` : ''} (${log.total} removed)`); } } } } catch { say('Salvage unavailable'); } } if (k === 'o') { if (mode !== 'NAV') setMode('NAV'); circ = !circ; auto = false; say(circ ? 'Circularising…' : 'Circularise cancelled'); } if (k === '[') { cargoSecured = !cargoSecured; crates.list = crates.list.map((c) => ({ ...c, secured: cargoSecured })); say(cargoSecured ? 'Cargo secured' : 'Cargo released'); } if (k === 'h' || k === '?') setHelp((v) => !v); if (k === 'F3') { e.preventDefault(); perfOn.current = !perfOn.current; setPerfShown(perfOn.current); if (!perfOn.current) setPerf(null); } if (k === 't') { const n = nearest(contacts, [0, 0, 0]); sel = n ? n.id : ''; } if (k === 'f') cannon(); if (k === 'F5') { e.preventDefault(); api.pips(0); } if (k === 'F6') { e.preventDefault(); api.pips(1); } if (k === 'F7') { e.preventDefault(); api.pips(2); } if (k === '.') api.warp(1); if (k === ',') api.warp(-1); if (k === 'Escape') { /* Esc opens the pause overlay (see the effect near the top) */ };
      };
      window.addEventListener('keydown', onKey); window.addEventListener('keyup', onKey);
      /* the pad: sticks go to padSt, buttons are sent through the same key handler as the keyboard */
      const sent = new Map<string, string>(), footKeys = new Set<string>();
      let padGun = 0; /* ✕ fires the chosen gun, R3 (stick click) switches guns, L3 reloads; L1/R1 roll */
      const unPad = padHub.subscribe((fr) => { padSt.current = padSticks(fr.pad); rumble.hum(Math.abs(fr.pad.r2 - fr.pad.l2) + 0.3 * Math.hypot(fr.pad.lx, fr.pad.ly), 0); const fake = (type: string, key: string) => onKey({ type, key, repeat: false, target: null, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, preventDefault() {} } as unknown as KeyboardEvent);
        /* on your feet the sticks are your legs: left walks (all the way runs), right turns and looks, R2 jumps */
        { const foot = walkOut.mode !== 'none' || !!cabin3 || ops.inHall || lifeOn(), want = new Set<string>(); if (foot) { const p = fr.pad, T = 0.3; if (p.ly < -T) want.add('w'); if (p.ly > T) want.add('s'); if (p.lx < -T) want.add('a'); if (p.lx > T) want.add('d'); if (p.rx < -T) want.add('ArrowLeft'); if (p.rx > T) want.add('ArrowRight'); if (p.ry < -T) want.add('ArrowUp'); if (p.ry > T) want.add('ArrowDown'); if (Math.hypot(p.lx, p.ly) > 0.92) want.add('Shift'); if (p.r2 > 0.5) want.add(' '); }
          for (const k of [...footKeys]) if (!want.has(k)) { footKeys.delete(k); fake('keyup', k); } for (const k of want) if (!footKeys.has(k)) { footKeys.add(k); fake('keydown', k); } }
        if (walkOut.mode === 'none' && !cabin3 && !ops.inHall) { if (seatView) look.drag(fr.pad.rx * 700 * fr.dt, fr.pad.ry * 500 * fr.dt, true); else if (Math.abs(fr.pad.rx) + Math.abs(fr.pad.ry) > 0.12) { camYaw -= fr.pad.rx * 2.4 * fr.dt; camPitch = Math.max(-1.3, Math.min(1.3, camPitch + fr.pad.ry * 1.8 * fr.dt)); } } /* right stick: look around */
        { const foot2 = walkOut.mode !== 'none' || lifeOn(); if (foot2 && fr.pad.down.l1) { if (!padWheel) { padWheel = true; padHeld0 = performance.now(); } if (performance.now() - padHeld0 > 280) { openWheel(); const rx = fr.pad.rx, ry = fr.pad.ry, h = wheelSlot(rx, ry, WHEEL.length, 0.45, Math.hypot(rx, ry)); if (h >= 0 && h !== wheelHover) { wheelHover = h; setWheel({ open: true, hover: h }); } } } else if (padWheel) { padWheel = false; closeWheel(true); } }
        for (const c of fr.pressed) {
          if (c === 'r3' && !fr.pad.down.l1) { padGun = padGun ? 0 : 1; say(padGun ? 'Guns: free-aim (✕ fires where you point)' : 'Guns: lock cannon (target, aim until LOCK, ✕ fires)'); continue; }
          if (c === 'l3' && !fr.pad.down.l1) { ops.rearm(); say('Reloading'); continue; }
          if (c === 'cross' && !fr.pad.down.l1) { const k2 = padGun ? ']' : 'f'; sent.set(c, k2); fake('keydown', k2); continue; }
          const key = padKeyFor(c, fr.pad.down.l1); if (key) { sent.set(c, key); fake('keydown', key); } }
        for (const c of fr.released) { const key = sent.get(c); if (key) { sent.delete(c); fake('keyup', key); } } });
      /* drag turns the camera, wheel or pinch zooms, double-click puts it back: outside, in the seat and on foot */
      const look = new ViewControl(); let seatView = !!fromEarth?.seat; /* same view as the Earth scene you came from */ if (fromEarth?.fov) { camera.fov = fromEarth.fov; camera.updateProjectionMatrix(); } let settle = fromEarth ? 2.5 : 0; /* seconds of no steering after a hand-over: sticks still held from the climb must not spin the ship */
      /* the cabin: stand up and walk about while the ship flies on */
      let cabin3: import('three').Group | null = null, cabinAt: CabinPos = CABIN_START, cabinSpec: CabinSpec = CABIN; const cabinKeys = new Set<string>();
      const sit = () => { if (!cabin3) return; shipGroup.visible = !exploded; scene.remove(cabin3); cabin3.traverse((o) => { (o as import('three').Mesh).geometry?.dispose(); }); cabin3 = null; cabinKeys.clear(); look.reset(true); setAfoot(false); say('Back in the seat'); };
      const standUp = () => { if (cabin3 || walkOut.mode !== 'none' || crashed || jump || !shipModel) return; seatView = true; keys.clear(); throttle = 0; cabinSpec = cabinSpecFor(rosterOf(shipId)); cabin3 = buildCabin(THREE, ((r) => (r ? lookOf(r) : undefined))(rosterOf(shipId)), rosterOf(shipId)); scene.add(cabin3); shipGroup.visible = false; /* the cabin is the whole of the ship you can see */ cabinAt = CABIN_START; look.reset(true); setAfoot(true); say('Out of the seat. WASD walks, drag looks, - sits down'); };
      /* ── hand weapons on foot: the item wheel picks one, the left mouse button (or R2) fires, R reloads ── */
      let trig: Trigger = loaded(armOf('pistol')!), trigFor = '', pulled = false, shotSeq = 0, ammoShown = '';
      const bolts: { m: import('three').Mesh; v: import('three').Vector3; left: number; blast: boolean; dmg: number; arm: import('@/lib/fly/game/arsenal').Arm }[] = [];
      /* hostile drones: they appear while you carry a weapon on foot, weave about you, and fall to your shots */
      const drones: { foe: Foe; mesh: import('three').Mesh; base: import('three').Vector3; ph: number; cool: number }[] = [], enemyBolts: { m: import('three').Mesh; v: import('three').Vector3; left: number }[] = [], vit = newVitals(), enemyMat = new THREE.MeshBasicMaterial({ color: 0xff4040, fog: false, toneMapped: false, transparent: true, opacity: 0.95 }), flash = new THREE.PointLight(0xffc070, 0, 14), gun = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.09, 0.42), new THREE.MeshStandardMaterial({ color: 0x2a323c, metalness: 0.7, roughness: 0.4 })); let shotSince = 99, hpShown = -1, ac: AudioContext | null = null;
      /* a short synthesised crack: no sound files needed */
      const blip = (freq: number, len: number, vol = 0.12, kind: OscillatorType = 'square') => { try { ac ??= new AudioContext(); const o = ac.createOscillator(), g = ac.createGain(); o.type = kind; o.frequency.setValueAtTime(freq, ac.currentTime); o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * 0.3), ac.currentTime + len); g.gain.setValueAtTime(vol, ac.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + len); o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + len); } catch { /* no audio */ } };
      gun.position.set(0.2, -0.2, -0.55); gun.visible = false; camera.add(gun); flash.position.set(0.2, -0.15, -1.2); camera.add(flash);
      const sparks: { m: import('three').Mesh; life: number; grow: number }[] = [];
      const droneGeo = new THREE.OctahedronGeometry(1.1, 1), droneMat = () => new THREE.MeshBasicMaterial({ color: 0xff3a3a, fog: false, toneMapped: false }), sparkGeo = new THREE.SphereGeometry(1, 8, 6);
      let droneId = 0, waveNo = 0, droneWait = 3, kills = 0;
      const spark = (at: import('three').Vector3, size: number, colour: number, grow: number, life = 0.35) => { const m = new THREE.Mesh(sparkGeo, new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); m.position.copy(at); m.scale.setScalar(size); scene.add(m); sparks.push({ m, life, grow }); };
      const clearDrones = () => { for (const d of drones) { scene.remove(d.mesh); (d.mesh.material as import('three').Material).dispose(); } drones.length = 0; };
      const killDrone = (d: (typeof drones)[number]) => { spark(d.mesh.position, 2.5, 0xffa040, 9, 0.5); blip(90, 0.5, 0.2, 'sawtooth'); playClip('explosionCrunch_000', 0.8, 1.1); kills++; say(`Drone down · ${kills}`); rumble.fire(); };
      const droneHit = (d: (typeof drones)[number], at: import('three').Vector3, dmg: number) => { spark(at, 0.5, 0xfff2c0, 5, 0.18); blip(900, 0.05, 0.07, 'triangle'); if (hurt(d.foe, dmg) ) killDrone(d); };
      const droneFrame = (dt: number, t: number, armed: boolean) => {
        gun.visible = armed; gun.position.z += (-0.55 - gun.position.z) * Math.min(1, dt * 14); flash.intensity = Math.max(0, flash.intensity - dt * 60); shotSince += dt; recover(vit, dt);
        if (!armed) { if (drones.length) clearDrones(); for (const b of enemyBolts) scene.remove(b.m); enemyBolts.length = 0; droneWait = 3; vit.hp = vit.max; return; }
        if (!drones.some((d) => foeAlive(d.foe))) { clearDrones(); droneWait -= dt; if (droneWait <= 0) { waveNo++; droneWait = 12; const c = camera.position; for (const p of wave(waveNo, [c.x, c.y, c.z])) { const foe = makeFoe(++droneId, p, 60 + waveNo * 8), mesh = new THREE.Mesh(droneGeo, droneMat()); mesh.position.set(...p); scene.add(mesh); drones.push({ foe, mesh, base: mesh.position.clone(), ph: droneId * 1.7, cool: 2 + droneId % 3 }); } say('Hostile drones close'); } }
        for (const d of drones) { if (!foeAlive(d.foe)) { scene.remove(d.mesh); continue; } const a = t * 0.35 + d.ph, c = camera.position; d.base.lerp(new THREE.Vector3(c.x + Math.cos(a) * 24, c.y + 5 + Math.sin(t * 0.8 + d.ph) * 2, c.z + Math.sin(a) * 24), Math.min(1, dt * 0.4));
          d.cool -= dt; if (d.cool <= 0) { d.cool = nextShot(d.foe, ++droneId); const dir = droneAim(d.foe.pos, [camera.position.x, camera.position.y - 0.4, camera.position.z], droneId); if (dir) { const m = new THREE.Mesh(sparkGeo, enemyMat); m.scale.set(0.22, 0.22, 1.6); m.position.copy(d.mesh.position); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...dir)); scene.add(m); enemyBolts.push({ m, v: new THREE.Vector3(...dir).multiplyScalar(DRONE_SHOT.speed), left: DRONE_SHOT.range / DRONE_SHOT.speed + 0.3 }); blip(520, 0.12, 0.05, 'sawtooth'); } }
          d.mesh.position.copy(d.base); d.mesh.rotation.y += dt * 2; d.foe.pos = [d.mesh.position.x, d.mesh.position.y, d.mesh.position.z]; d.foe.flash = Math.max(0, d.foe.flash - dt);
          (d.mesh.material as import('three').MeshBasicMaterial).color.setHex(d.foe.flash > 0 ? 0xffffff : d.foe.hp < d.foe.max * 0.4 ? 0xff9a2a : 0xff3a3a); d.mesh.scale.setScalar(0.8 + 0.2 * (d.foe.hp / d.foe.max)); }
        for (let i = enemyBolts.length - 1; i >= 0; i--) { const b = enemyBolts[i]!, from = b.m.position.clone(); b.m.position.addScaledVector(b.v, dt); b.left -= dt; const c = camera.position, hit = segmentHit([from.x, from.y, from.z], [b.m.position.x, b.m.position.y, b.m.position.z], [c.x, c.y - 0.4, c.z], 0.9) >= 0;
          if (hit || b.left <= 0) { scene.remove(b.m); enemyBolts.splice(i, 1); if (hit) { shotSince = 0; rumble.fire(); blip(150, 0.25, 0.18, 'sawtooth'); playClip('impactMetal_000', 0.7); if (wound(vit, DRONE_SHOT.damage)) { say('Knocked out: the drones pull back'); clearDrones(); for (const x of enemyBolts) scene.remove(x.m); enemyBolts.length = 0; vit.hp = vit.max; droneWait = 8; } } } }
        for (let i = sparks.length - 1; i >= 0; i--) { const s = sparks[i]!; s.life -= dt; s.m.scale.addScalar(s.grow * dt); (s.m.material as import('three').MeshBasicMaterial).opacity = Math.max(0, s.life * 2.5); if (s.life <= 0) { scene.remove(s.m); (s.m.material as import('three').Material).dispose(); sparks.splice(i, 1); } }
      };
      const explode = (b: (typeof bolts)[number]) => { const at = b.m.position; spark(at, 1, 0x9dff7a, 18, 0.4); for (const f of burst(drones.map((d) => d.foe), b.arm, [at.x, at.y, at.z])) { const d = drones.find((x) => x.foe === f); if (d) killDrone(d); } for (const d of drones) if (foeAlive(d.foe)) d.foe.flash = 0.1; };
      const boltGeo = new THREE.SphereGeometry(1, 8, 6), boltMats = new Map<number, import('three').MeshBasicMaterial>();
      const handArm = () => { const a = armOf(heldRef.current); return a && (walkOut.mode !== 'none' || lifeOn()) ? a : undefined; };
      const armFrame = (dt: number) => {
        const a = handArm();
        if (a && trigFor !== a.id) { trig = loaded(a); trigFor = a.id; }
        if (a) {
          trig = tickArm(trig, a, dt);
          if (pulled && !wheelOn) { const r = pull(trig, a); trig = r.t; if (r.fired) { shotSeq++; rumble.fire(); flash.intensity = 6; playClip(a.blast ? 'laserLarge_000' : a.id === 'rail' ? 'laserLarge_000' : (shotSeq & 1 ? 'laserSmall_000' : 'laserSmall_001'), a.blast ? 0.9 : 0.55, a.blast ? 0.8 : 1); blip(a.blast ? 110 : a.id === 'rail' ? 260 : 380 + a.speed * 0.2, a.blast ? 0.3 : 0.1, 0.1); gun.position.z = -0.5; const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
            for (const d of scatter([fwd.x, fwd.y, fwd.z], a, shotSeq)) {
              let mat = boltMats.get(a.colour); if (!mat) { mat = new THREE.MeshBasicMaterial({ color: a.colour, fog: false, toneMapped: false }); boltMats.set(a.colour, mat); }
              const m = new THREE.Mesh(boltGeo, mat), v = new THREE.Vector3(...d); m.position.copy(camera.position).addScaledVector(fwd, 0.8).add(new THREE.Vector3(0.18, -0.16, 0).applyQuaternion(camera.quaternion));
              m.scale.set(a.size, a.size, a.size * (a.blast ? 1.2 : 14)); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), v); scene.add(m); bolts.push({ m, v: v.multiplyScalar(a.speed), left: a.range / a.speed, blast: a.blast, dmg: a.damage, arm: a });
            }
            if (!a.auto) pulled = false;
          } else if (pulled && trig.reloading > 0 && trig.mag <= 0) { /* empty: it reloads itself */ } }
        }
        for (let i = bolts.length - 1; i >= 0; i--) { const b = bolts[i]!, from = b.m.position.clone(); b.m.position.addScaledVector(b.v, dt); b.left -= dt;
          const h = firstHit(drones.map((d) => d.foe), [from.x, from.y, from.z], [b.m.position.x, b.m.position.y, b.m.position.z]);
          if (h) { const d = drones.find((x) => x.foe === h.foe)!, dir = b.v.clone().normalize(); b.m.position.copy(from).addScaledVector(dir, h.at); if (b.blast) explode(b); else droneHit(d, b.m.position, b.dmg); scene.remove(b.m); bolts.splice(i, 1); continue; }
          if (b.left <= 0) { if (b.blast) explode(b); scene.remove(b.m); bolts.splice(i, 1); } }
        droneFrame(dt, performance.now() / 1000, !!a);
        const txt = a ? `${a.name}  ♥ ${Math.ceil(vit.hp)}  ${trig.reloading > 0 ? 'reloading…' : `${trig.mag}/${a.mag}`}${kills ? `  ·  ${kills} down` : ''}` : '';
        if (txt !== ammoShown) { ammoShown = txt; setAmmo(txt); }
      };
      const armDown = (e: MouseEvent) => { if (e.button === 0 && handArm() && !wheelOn) pulled = true; };
      const armUp = (e: MouseEvent) => { if (e.button === 0) pulled = false; };
      window.addEventListener('mousedown', armDown); window.addEventListener('mouseup', armUp);
      /* the item wheel: hold Tab (or L1 on a pad), point at a slot with the mouse (or the right stick), let go */
      let wheelOn = false, wheelHover = -1, padWheel = false, padHeld0 = 0;
      const openWheel = () => { if (wheelOn) return; wheelOn = true; wheelHover = -1; setWheel({ open: true, hover: -1 }); };
      const closeWheel = (pick: boolean) => { if (!wheelOn) return; wheelOn = false; const it = pick ? itemAt(wheelHover) : null; setWheel({ open: false, hover: -1 }); if (it && it.id) { heldRef.current = it.id; setHeld(it.id); say(it.id === 'hands' ? 'Hands free' : `${it.name} out`); } else if (pick && it) say('Nothing in that slot yet'); };
      const onWheelMove = (e: MouseEvent) => { if (!wheelOn) return; const h = wheelSlotFromPointer(e.clientX, e.clientY, window.innerWidth / 2, window.innerHeight / 2, 190); if (h !== wheelHover) { wheelHover = h; setWheel({ open: true, hover: h }); } };
      window.addEventListener('mousemove', onWheelMove);
      const stopLook = attachLook(canvas, {
        drag: (dx, dy) => { if (lifeOn()) { earthLayer?.life?.drag(dx, dy); return; } if (walkOut.mode !== 'none') { walkOut.drag(dx, dy); return; } if (cabin3 || ops.inHall) { look.drag(dx, dy, true); return; } if (seatView) { look.drag(dx, dy, true); return; } camYaw -= dx * 0.006; camPitch = Math.max(-1.3, Math.min(1.3, camPitch + dy * 0.006)); },
        scale: (k) => { if (walkOut.mode !== 'none' || seatView) look.scale(k, true); else camDist = Math.max(12, Math.min(400, camDist * k)); /* farther than this the ship is a speck and the ground hides what you are doing */ },
        reset: () => { look.reset(true); if (!seatView && walkOut.mode === 'none') { camYaw = 0.4; camPitch = 0.25; camDist = 46; } },
      });



      const say = (m: string) => { toast = m; toastUntil = performance.now() + 5000; };
      const walkOut = createSpaceWalk({ THREE, scene, say, onView: (mode, prompt) => { setOut({ mode, prompt }); window.dispatchEvent(new CustomEvent('fly:onFoot', { detail: mode !== 'none' })); } });
      const hullSize = () => [10, 22, 40, 80, 160][rosterOf(shipId)?.size ?? 1] ?? 16;
      /** The ascent drive (docs/fly/28), ported from the Earth scene: point the nose up and hold W and the drive carries the weight, holds the air off and bends the climb into a real orbit near the top; the same on every world. Below it and above it the ordinary flight model applies. */
      let driveThrust = 0; /* the drive pushes without using the throttle lever: what the exhaust shows */
      let driving = false, driveFresh = false, driveLock = false, driveOrbitT = 0, driveSaid = '';
      const driveFrame = (h: number): boolean => {
        const off = () => { if (driving) { driving = false; say('Ascent drive off'); } return false; };
        if (!simple || s.ref === 'Sun' || auto || nd || jump || crashed || cabin3 || walkOut.mode !== 'none' || lifeOn() || ops.inHall) return off();
        const b = bodyById(s.ref as BodyId), sf = surfaceOf(s); if (!sf || !b.landable) return off();
        const world: DriveWorld = { mu: muOf(s.ref), radius: radiusOf(s.ref), rho0: airDensity(b, 0) };
        if (driveLock) { if (sf.alt < jumpFloor(world) * 0.4) driveLock = false; else return off(); }
        const up = unit(s.pos), M = bodyFrame(s.ref as BodyId, s.jd), pole: V3 = [M[2]!, M[5]!, M[8]!], east = unit([pole[1] * up[2] - pole[2] * up[1], pole[2] * up[0] - pole[0] * up[2], pole[0] * up[1] - pole[1] * up[0]] as V3), north: V3 = [up[1] * east[2] - up[2] * east[1], up[2] * east[0] - up[0] * east[2], up[0] * east[1] - up[1] * east[0]];
        const gv = groundVelocity(s.ref, s.jd, s.pos), rel: V3 = [s.vel[0] - gv[0], s.vel[1] - gv[1], s.vel[2] - gv[2]], nz = unit(toEcl(nose())), pitchNow = Math.asin(Math.max(-1, Math.min(1, dot(nz, up)))), rho = airDensity(b, Math.max(0, sf.alt));
        const st = padSt.current, want = landAssist ? { go: false, brake: false, pitch: pitchNow > -0.35 ? -1 : 0, yaw: 0 } /* landing from high up: nose down and slow until the ordinary landing can take over */ : { go: throttle > 0.5 || keys.has('w'), brake: keys.has('s') && throttle < 0.02, pitch: Math.max(-1, Math.min(1, (keys.has(' ') ? 1 : 0) - (keys.has('Shift') ? 1 : 0) - (st ? st.pitch : 0))), yaw: Math.max(-1, Math.min(1, (keys.has('d') ? 1 : 0) - (keys.has('a') ? 1 : 0) - (st ? st.yaw : 0))) };
        /* the drive is for getting up through the air and into orbit: well above the parking orbit the ordinary flight model has the ship */
        const launch = !driving && !landAssist && (keys.has('w') || throttle > 0.5) && keys.has(' ') && sf.agl > 150; /* W and Space together, off the ground: the hover assist keeps the nose level, so the drive takes the nose up itself */
        const next = sf.alt < orbitAlt(world) * 1.15 && driveEngaged(driving, want, { pitch: launch ? Math.max(pitchNow, 0.6) : pitchNow, speed: norm(rel), alt: sf.alt, agl: sf.agl, rho, landed: !!s.landed, landing: landAssist }, world);
        if (!next) return off();
        if (!driving) { driving = true; driveFresh = true; driveOrbitT = 0; say('Ascent drive on: nose up and hold W to climb, release to hold height'); }
        s.landed = null; landedAt = null; driveThrust = want.go ? 1 : 0.25;
        const mass = shipMass(s.ship), n = Math.max(1, Math.ceil(h / 0.05)), hh = h / n; let phase = '';
        for (let i = 0; i < n; i++) {
          const sf2 = surfaceOf(s)!, up2 = unit(s.pos), g2 = groundVelocity(s.ref, s.jd, s.pos), r2: V3 = [s.vel[0] - g2[0], s.vel[1] - g2[1], s.vel[2] - g2[2]];
          const f2 = unit(toEcl(nose())), pitch = Math.max(driveFresh && i === 0 ? 0.6 : -9, Math.asin(Math.max(-1, Math.min(1, dot(f2, up2))))), heading = Math.atan2(dot(f2, east), dot(f2, north));
          const env = { up: up2, east, north, spin: g2, r: norm(s.pos), alt: sf2.alt, agl: sf2.agl, rho: airDensity(b, Math.max(0, sf2.alt)), accel: driveAccel(mass, world), world };
          const r = driveStep({ vel: r2, pitch, heading }, want, env, hh);
          const g3 = groundVelocity(s.ref, s.jd, s.pos); s.vel = [r.vel[0] + g3[0], r.vel[1] + g3[1], r.vel[2] + g3[2]];
          s.pos = [s.pos[0] + s.vel[0] * hh, s.pos[1] + s.vel[1] * hh, s.pos[2] + s.vel[2] * hh]; s.jd += hh / 86400;
          const z = new THREE.Vector3(...C(unit(r.nose))), yv = new THREE.Vector3(...C(up2)), x = new THREE.Vector3().crossVectors(yv, z).normalize(), y = new THREE.Vector3().crossVectors(z, x); if (x.lengthSq() > 0.5) att.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
          phase = r.phase;
        }
        driveFresh = false; bodyW[0] = bodyW[1] = bodyW[2] = 0; attTarget = null;
        if (phase !== driveSaid) { driveSaid = phase; if (phase === 'insertion') say('Bending into orbit'); }
        driveOrbitT = phase === 'orbit' ? driveOrbitT + h : 0;
        if (driveOrbitT > 2.5) { driving = false; driveLock = true; throttle = 0; say(`In orbit round ${bodyById(s.ref as BodyId).name}: the drive hands over to the ordinary flight model`); }
        return true;
      };
      const toggleLamps = () => { shipLightsOn = !shipLightsOn; if (shipLightsOn) buildLamps(); say(shipLightsOn ? 'Ship lights on (K)' : 'Ship lights off'); };
      const buildLamps = () => { if (lampSpots.length) return; /* ship lights: two headlamps and a landing light, toggled with K */ const hs = hullSize(), lamps = new THREE.Group(); lamps.name = 'ship-lights'; shipGroup.add(lamps); const glowMat = new THREE.MeshBasicMaterial({ color: 0xf4fbff }); const mk = (x: number, y: number, z: number, d: [number, number, number], full: number) => { const l = new THREE.SpotLight(0xe8f4ff, 0, hs * 16, 0.5, 0.5, 1.2), t = new THREE.Object3D(); l.position.set(x, y, z); t.position.set(x + d[0] * 12, y + d[1] * 12, z + d[2] * 12); l.target = t; l.userData.full = full; lamps.add(l); lamps.add(t); lampSpots.push(l); const g = new THREE.Mesh(new THREE.SphereGeometry(Math.max(0.12, hs * 0.012), 10, 8), glowMat); g.position.set(x, y, z); g.visible = false; lamps.add(g); lampGlow.push(g); }; mk(-hs * 0.12, -hs * 0.02, hs * 0.42, [0, -0.1, 1], 1500); mk(hs * 0.12, -hs * 0.02, hs * 0.42, [0, -0.1, 1], 1500); mk(0, -hs * 0.08, hs * 0.3, [0, -1, 0.12], 700); };
      /** The one on-foot controller on Earth: the same life the Vault uses walks you out of a landed ship onto the real tiles and buildings (other worlds use the surface walk below). */
      /* the drawn buildings, once the Earth layer is up: flat roofs are ground to the physics (sim setRoofQuery) */
      type Solids = { roofAt(latRad: number, lonRad: number, hMax: number): number | null };
      const solids = () => (earthLayer as unknown as { buildings?: { solids: Solids } } | null)?.buildings?.solids ?? null;
      setRoofQuery((la, lo, hMax) => (s.ref === 'Earth' ? solids()?.roofAt((la * Math.PI) / 180, (lo * Math.PI) / 180, hMax) ?? null : null));
      /** A spot within reach where the ship fits: no building under or around it (or one flat roof under all of it). */
      const clearSpotNear = (lat: number, lon: number, r: number, reach: number): { lat: number; lon: number; over: number } | null => {
        const so = solids(); if (!so) return null; const perDeg = radiusOf('Earth') * Math.PI / 180, kx = perDeg * Math.max(0.05, Math.cos(lat * Math.PI / 180));
        const roofAt = (e: number, n: number) => so.roofAt(((lat + n / perDeg) * Math.PI) / 180, ((lon + e / kx) * Math.PI) / 180, 1e5);
        for (let d = 0; d <= reach; d += r) for (let i = 0; i < (d ? 16 : 1); i++) {
          const a = (i / 16) * 2 * Math.PI, e = d * Math.sin(a), n = d * Math.cos(a), at = [roofAt(e, n), roofAt(e + r, n), roofAt(e - r, n), roofAt(e, n + r), roofAt(e, n - r)];
          if (at.every((h) => h === null) || (at.every((h) => h !== null) && Math.max(...(at as number[])) - Math.min(...(at as number[])) < 0.6)) return { lat: lat + n / perDeg, lon: lon + e / kx, over: Math.max(0, ...at.map((h) => h ?? 0)) };
        }
        return null;
      };
      const ensureLife = () => { if (!earthLayer) return null; const life = earthLayer.startLife({ shipId: loadGame().hangar.selected ?? 'kestrel', onView: (v) => setLifeView(v), onScreen: (tab) => setPanel(tab), say: (t) => { setLifeNote(t); window.clearTimeout(noteTimer); noteTimer = window.setTimeout(() => setLifeNote(''), 4000); } }); lifeAct.current = () => life.interact(earthLayer!.localCam); return life; };
      const stepOut = () => { if (crashed) return; if (s.ref === 'Earth' && s.landed && earthLayer && earthLayer.stats.displayed > 3 && !jump) { const life = ensureLife(); if (life && life.stage === 'fly') { life.getOut(true); throttle = 0; auto = false; pendingAuto = false; warpI = 0; matchOn = false; landAssist = false; keys.clear(); lifeKeys.clear(); level(); return; } } if (walkOut.exit(s, hullSize())) { throttle = 0; auto = false; pendingAuto = false; warpI = 0; matchOn = false; landAssist = false; keys.clear(); if (s.landed) level(); } };
      if (resumed) walkOut.resume(resumed, hullSize());
      const learn = (ev: string) => { try { const g = loadGame(), c = (g.codex ??= newCodex()), ch = discover(c, ev); if (ch.length) { saveGame(g); say(`Codex: ${ch.map((e) => e.title).join(', ')}`); } } catch { /* no save */ } };
      const fuelCap = Math.max(s.ship.fuelKg, 1); learn('start'); learn(`visit:${String(s.ref)}`);
      const setMode = (m: 'SCM' | 'NAV') => { if (m === mode) return; mode = m; if (m === 'SCM') { auto = false; pendingAuto = false; warpI = 0; say('SCM: manoeuvre mode'); } else say('NAV: spooling drive…'); };
      /* ── leaving the ground: straight up until we are clear of everything standing round us, and only then away ── */
      let depart: { dest: string | null; alt: number; t: number } | null = null;
      /** The height (same datum as surfaceOf().alt) that clears the tallest thing within 250 m. */
      const clearHeight = (): number => {
        const sf = surfaceOf(s)!; let top = sf.terrain;
        const city = s.ref === 'Earth' ? solids() : null, per = (radiusOf(s.ref) * Math.PI) / 180, kx = per * Math.max(0.05, Math.cos((sf.lat * Math.PI) / 180));
        for (let e = -250; e <= 250; e += 20) for (let n = -250; n <= 250; n += 20) {
          const la = sf.lat + n / per, lo = sf.lon + e / kx;
          top = Math.max(top, city?.roofAt((la * Math.PI) / 180, (lo * Math.PI) / 180, 1e5) ?? -1e9, e % 100 === 0 && n % 100 === 0 ? heightAt(s.ref as BodyId, la, lo) : -1e9);
        }
        return Math.max(top + 70, sf.terrain + 150);
      };
      const climbOut = (dest: string | null): boolean => {
        if (s.ref === 'Sun' || !bodyById(s.ref as BodyId).landable) return false;
        const sf = surfaceOf(s); if (!sf || sf.agl > 1500) return false;
        const alt = clearHeight(); if (sf.alt >= alt - 5) return false;
        depart = { dest, alt, t: 0 }; s.landed = null; landedAt = null; auto = false; pendingAuto = false; matchOn = false; landAssist = false; circ = false; throttle = 0; warpI = 0; keys.clear();
        return true;
      };
      const departFrame = (h: number): boolean => {
        if (!depart) return false;
        if (crashed || s.ref === 'Sun' || walkOut.mode !== 'none' || keys.has('s') || keys.has('x') || keys.has('l')) { depart = null; return false; }
        const sf = surfaceOf(s)!, left = depart.alt - sf.alt; depart.t += h;
        const up = unit(s.pos), gv = groundVelocity(s.ref, s.jd, s.pos), v = Math.max(3, Math.min(70, 6 + depart.t * 22, left * 1.2 + 4));
        s.vel = [gv[0] + up[0] * v, gv[1] + up[1] * v, gv[2] + up[2] * v]; s.pos = [s.pos[0] + s.vel[0] * h, s.pos[1] + s.vel[1] * h, s.pos[2] + s.vel[2] * h]; s.jd += h / 86400; s.landed = null;
        level(); bodyW[0] = bodyW[1] = bodyW[2] = 0; attTarget = null; driveThrust = 0.7;
        if (left <= 2) { const to = depart.dest; depart = null; { const g2 = groundVelocity(s.ref, s.jd, s.pos), u2 = unit(s.pos); s.vel = [g2[0] + u2[0] * 45, g2[1] + u2[1] * 45, g2[2] + u2[2] * 45]; /* still climbing as the drive lines up: no dead stop over the city */ } if (to) quantum.current(to); else say('Clear of everything. You have the ship, or choose where to go'); }
        return true;
      };
      quantum.current = (id: string) => {
        setQMenu(false); const d = destinationById(id); if (!d || crashed || walkOut.mode !== 'none' || jump) return;
        const no = jumpRefusal(s, d); if (no) { say(no); return; }
        if (depart) { depart.dest = id; return; }
        if (climbOut(id)) { say(`Climbing clear first, then ${d.name}`); return; }
        jump = startJump(s, d); auto = false; pendingAuto = false; matchOn = false; landAssist = false; circ = false; throttle = 0; warpI = 0; landedAt = null; keys.clear();
        stopSound(); stopSound = quantumSound(heard.audioMuted ? 0 : heard.audioVolume, 1.5 + SPOOL_S, jump.duration);
        setQOn(`Lining up on ${d.name}`); say(`Quantum drive: ${d.name}. J cancels`);
      };
      /** The far end of a jump. */
      const arrive = (j: Jump) => {
        const d = j.dest; jump = null; setQOn(''); learn(`visit:${d.body}`);
        if (d.kind === 'station') {
          stn.on = true; stn.ref = s.ref; stn.jd0 = s.jd; stn.r0 = norm(s.pos); stn.p0 = [...s.pos] as V3; stn.n = Math.sqrt(muOf(d.body) / norm(s.pos) ** 3); stn.docked = false;
          stn.h = unit([s.pos[1] * s.vel[2] - s.pos[2] * s.vel[1], s.pos[2] * s.vel[0] - s.pos[0] * s.vel[2], s.pos[0] * s.vel[1] - s.pos[1] * s.vel[0]] as V3);
          const next = defFor(d.body); if (next.id !== stnDef.id) { scene.remove(stnGroup); stnDef = next; stnGroup = timed('space-station', () => buildStation(THREE, next.kind)); scene.add(stnGroup); phys.world?.addStatic('station', stationColliders(stnDef.kind)); }
          say(`Arrived near ${stnDef.name}: it is 6 km ahead`);
        } else if (legacyEarth && d.kind === 'surface' && d.body === 'Earth') { // the detailed Earth takes over above the city
          const e = toEarthFixed(s); throttle = 0; carryLanding(true); setHandoff({ kind: 'earth', pos: e.pos, vel: e.vel, jd: s.jd, seat: seatView, fov: camera.fov, ...attEcef() }); leftForEarth = true; onEarthRef.current();
        } else if (d.kind === 'surface') { landAssist = true; /* every launch hub has the same Launch Hall: you land on its pad, get out by hand (O), and once you are off the elevator it takes the ship down */ say(`Over ${d.name}. Landing for you: any flight key takes over`); }
        else say(`Arrived at ${d.name}`);
        if (d.kind === 'surface') { throttle = 0; level(); /* already nearly level: this only settles the last degree */ } else { /* the drive drops the ship out still pointing the way it flew: it swings round to its new heading under thrusters */ settleT = 6; }
      };
      const ops = createSpaceOps({ THREE, scene, say, hit: (from, damage) => { if (isRelaxed()) return; const d = new THREE.Vector3(...C(unit(from))).applyQuaternion(att.clone().invert()); sys = sysHit(sys, quadOf([d.x, d.y, d.z]), damage); } });
      const toSeat = () => { ops.leave(); shipGroup.visible = !exploded; cabinKeys.clear(); look.reset(true); };
      const dock = (fn: (g: ReturnType<typeof loadGame>) => void) => { try { const g = loadGame(); fn(g); saveGame(g); } catch { /* no save */ } };
      const opsActions: OpsActions = {
        call: () => ops.call(), hangar: () => ops.hangar(), mine: (on) => ops.mine(on), accept: (j) => ops.accept(j), drop: (id) => ops.drop(id), loadCrate: () => ops.loadCrate(), sellOre: () => ops.sellOre(), payFine: () => ops.payFine(), rearm: () => ops.rearm(), say,
        fire: () => { const t = pickTarget(contacts, sel, unit(toEcl(nose())), autoAimOn()); ops.fire(t && autoAimOn() ? { ...t, locked: true } : contacts.find((x) => x.id === sel), toEcl(nose())); },
        decoy: () => ops.decoy(nose().negate()),
        repair: () => dock((g) => { const base = repairCost(SERVICES.orbit!, sys.hull); if (!base) { say('Nothing needs repair'); return; } const cost = freeAt('repair') ? 0 : base; if (g.credits < cost) { say(`Repairs cost ${cost} cr`); return; } g.credits -= cost; sys = newSystems(rship); say(cost ? `Repaired for ${cost} cr` : 'Repaired free at your station'); }),
        refuel: () => dock((g) => { const free = freeAt('fuel'), r = buyFuel(free ? { ...SERVICES.orbit!, fuelPerKg: 0 } : SERVICES.orbit!, free ? 1e12 : g.credits, Math.max(0, fuelCap - s.ship.fuelKg)); if (r.kg < 1) { say(g.credits < 2 ? 'No credits for fuel' : 'Tanks are full'); return; } g.credits -= r.cost; s.ship.fuelKg += r.kg; say(`${Math.round(r.kg).toLocaleString()} kg of fuel aboard for ${r.cost.toLocaleString()} cr`); }),
        enter: () => { if (walkOut.mode !== 'none') { say('Board your ship first'); return; } if (cabin3) sit(); if (!ops.enter()) return; keys.clear(); cabinKeys.clear(); throttle = 0; auto = false; look.reset(true); shipGroup.visible = false; },
        leave: toSeat,
      };
      const memory = createMemory<{ ref: SpaceState['ref']; pos: V3; vel: V3; jd: number; landed: SpaceState['landed']; fuel: number; att: [number, number, number, number]; sys: typeof sys }>();
      /* ── Wren's orders (components/fly/JunoMenu): each does exactly what you would do yourself; she answers in one line ── */
      let attack = '', attackNext = 0, attackShots = 0, standCheck = 0, decoyNext = 0;
      const standing = { ...loadMind(localStorage).standing };
      /** standing orders: she acts without being asked while they are on */
      const standingFrame = (now: number) => {
        if (now < standCheck) return; standCheck = now + 700;
        if (crashed || walkOut.mode !== 'none' || ops.inHall) return;
        const v = ops.view();
        if (standing.decoys && v.incoming > 0 && now > decoyNext) { decoyNext = now + 4000; opsActions.decoy(); tell('Missile incoming: decoys away.'); }
        if (standing.defend && !attack && !s.landed && !jump) { const foe = contacts.find((c) => c.hostile && c.hull > 0 && Math.hypot(...c.pos) < 8000); if (foe) { attack = foe.id; sel = foe.id; attackShots = 0; attackNext = 0; tell(`Enemy close: ${foe.ship.name}. Defending.`); } }
        if (standing.maintain && s.landed && v.tower && now > decoyNext) { decoyNext = now + 30_000; if (s.ship.fuelKg < fuelCap * 0.9) opsActions.refuel(); if (sys.hull < 0.99) opsActions.repair(); }
      };
      const tell = (text: string) => window.dispatchEvent(new CustomEvent('fly:junosay', { detail: { text } }));
      const pressKey = (key: string, shift = false) => { for (const t of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(t, { key, shiftKey: shift, bubbles: true, cancelable: true })); };
      const summon = (): string => {
        if (walkOut.mode === 'walk') { const c = walkOut.centre; if (!c || s.ref === 'Sun') return 'I cannot find a place for it here.'; s.landed = { lat: c.lat, lon: c.lon }; s.pos = surfacePoint(s.ref, s.jd, c.lat, c.lon, heightAt(s.ref as BodyId, c.lat, c.lon)); s.vel = groundVelocity(s.ref, s.jd, s.pos); walkOut.summon(); return 'Your ship is here.'; }
        if (walkOut.mode === 'eva') { walkOut.summon(); return 'Your ship is here.'; }
        const life = earthLayer?.life, g = life?.walkerGeo;
        if (life && life.stage !== 'fly') { if (!g) return 'Your ship is waiting on the lift.'; const lat = (g.lat * 180) / Math.PI, lon = (g.lon * 180) / Math.PI; s.landed = { lat, lon }; s.pos = surfacePoint('Earth', s.jd, lat, lon, heightAt('Earth', lat, lon)); s.vel = groundVelocity('Earth', s.jd, s.pos); life.summon(); return 'Your ship is here.'; }
        return 'You are already aboard.';
      };
      const junoOrder = (o: JunoOrder): string => {
        if (o.do === 'summon') return summon();
        if (o.do === 'cease') { attack = ''; standing.defend = false; return 'Holding fire.'; }
        if (o.do === 'standing') { standing[o.name] = o.on; if (o.name === 'defend' && !o.on) attack = ''; return o.on ? 'Standing order set. I will see to it.' : 'Standing order lifted.'; }
        const onFoot = walkOut.mode !== 'none' || lifeOn() || !!cabin3 || ops.inHall;
        if (o.do === 'dock') { if (walkOut.mode !== 'none' || lifeOn()) return 'Get in the seat first.'; if (s.landed) return 'Take off first.'; if (!stn.on || !stnRp) return 'There is no station near here. Quantum jump to one with J, then ask me again.'; if (stn.docked) return 'We are already docked. Thrust to leave.'; if (mode !== 'NAV') setMode('NAV'); auto = false; circ = false; matchOn = false; rdv = rdv === 2 ? 0 : 2; return rdv === 2 ? `Docking with ${stnDef.name}: I will fly us in and stop us at the clamps.` : 'Docking cancelled.'; }
        if (o.do === 'circularise') { if (walkOut.mode !== 'none' || lifeOn()) return 'Get in the seat first.'; if (s.landed) return 'Take off and reach orbit first.'; if (mode !== 'NAV') setMode('NAV'); circ = !circ; auto = false; return circ ? 'Circularising the orbit.' : 'Circularise cancelled.'; }
        if (o.do === 'scoop') { scoopOn = !scoopOn; return scoopOn ? 'Fuel scoop out.' : 'Fuel scoop in.'; }
        if (o.do === 'target') { target1(); return sel ? 'Targeted.' : 'Nothing to target.'; }
        if (o.do === 'camera') return cycleCamera();
        if (o.do === 'autoaim') { setAutoAim(!autoAimOn()); return autoAimOn() ? 'Auto-aim on: just fire.' : 'Auto-aim off: guns go where the nose points.'; }
        if (o.do === 'climb') { if (earthLayer?.life && earthLayer.life.stage === 'vault' && earthLayer.life.callShip()) return 'Bringing your ship up from storage: board it when the lift stops.'; /* the ship waits below until called, so Enter in the hall calls it */ if (walkOut.mode !== 'none' || lifeOn()) return 'Get in the seat first.'; return climbOut(null) ? 'Lifting off, above the rooftops.' : 'We are already up and clear.'; }
        if (o.do === 'weather') { const w = s.ref === 'Earth' ? earthLayer?.weather : null; return w ? `${describeWeather(w)}.` : 'No weather out here.'; }
        if (onFoot && !(o.do === 'key' && o.key === '-') && o.do !== 'status' && o.do !== 'station') return 'Get in the seat first.';
        if (crashed) return 'The ship is lost.';
        switch (o.do) {
          case 'key': pressKey(o.key, o.shift); return o.reply;
          case 'attack': {
            if (s.landed) return 'Lift off first.';
            const foes = contacts.filter((c) => c.hostile && c.hull > 0); if (!foes.length) return 'No enemy in range.';
            const c = foes.reduce((a, b) => (Math.hypot(...a.pos) < Math.hypot(...b.pos) ? a : b)); attack = c.id; sel = c.id; attackShots = 0; attackNext = 0; auto = false; circ = false; landAssist = false; matchOn = false;
            return `Attacking the ${c.ship.name}. Any flight key stops me.`;
          }
          case 'course': act.current?.setDest(o.dest); setDest(o.dest); return 'Course set.';
          case 'engage': if (!target) return 'Choose a course first.'; api.engage(true); return 'Autopilot on.';
          case 'disengage': api.engage(false); return 'Autopilot off.';
          case 'routeAdd': api.routeAdd(o.dest); return 'Added to the route.';
          case 'routeFly': if (!routeQ.length) return 'Add places to the route first.'; api.routeFly(); return 'Flying the route.';
          case 'routeClear': api.routeClear(); return 'Route cleared.';
          case 'rewind': api.rewind(); return 'Ten seconds back.';
          case 'repair': opsActions.repair(); return 'Seeing to the hull.';
          case 'refuel': opsActions.refuel(); return 'Seeing to the tanks.';
          case 'rearm': ops.rearm(); return 'Seeing to the racks.';
          case 'tower': ops.call(); return 'Calling the tower.';
          case 'hangar': ops.hangar(); return 'Asking for the hangar.';
          case 'hall': opsActions.enter(); return 'Going in.';
          case 'mineOn': ops.mine(true); return 'Drill running.';
          case 'mineOff': ops.mine(false); return 'Drill stopped.';
          case 'crate': ops.loadCrate(); return 'Loading.';
          case 'sellOre': ops.sellOre(); return 'Selling.';
          case 'payFine': ops.payFine(); return 'Settling it.';
          case 'status': return `Fuel ${Math.round((s.ship.fuelKg / Math.max(1, fuelCap)) * 100)} percent. Hull ${Math.round(sys.hull * 100)} percent. Heat ${Math.round(sys.heat * 100)} percent.`;
          case 'station': return stn.on && stnRp ? `The ${stnDef.name} is ${Math.round(Math.hypot(...stnRp) / 1000)} km away.` : 'No station near here.';
        }
      };
      const stopAttack = (e: KeyboardEvent) => { if (attack && e.isTrusted && ['w', 'a', 's', 'd', 'q', 'e', ' ', 'shift', 'x', 'l', 'g', 'j'].includes(e.key.toLowerCase())) { attack = ''; tell('You have the ship.'); } };
      window.addEventListener('keydown', stopAttack);
      /** One frame of an attack run: nose onto the target, cannon when locked, a missile every third shot. */
      const attackFrame = (now: number) => {
        if (!attack) return;
        const c = contacts.find((x) => x.id === attack);
        if (!c || c.hull <= 0) { attack = ''; tell('Target destroyed.'); return; }
        if (s.landed || crashed || jump || walkOut.mode !== 'none') { attack = ''; return; }
        sel = c.id; attTarget = aim(steerRound(unit(c.pos), c.pos, 150, 350)); /* break off before we ram it */
        if (c.locked && now > attackNext) { attackNext = now + 1800; attackShots++; if (attackShots % 3 === 0) ops.fire(c, unit(c.pos)); else pressKey('f'); }
      };
      /* the guns: they fire whenever you press, straight down the nose; a ship in the way (or the one locked) is hit */
      const tracers: { line: import('three').Object3D; dir: import('three').Vector3; far: number }[] = [];
      /* a bright core in a wide glow: a solid bolt that stays visible from far off, not a one-pixel line */
      const boltCore = new THREE.CylinderGeometry(0.35, 0.35, 40, 6).rotateX(Math.PI / 2), boltHalo = new THREE.CylinderGeometry(1.4, 1.4, 46, 8).rotateX(Math.PI / 2);
      const boltHot = new THREE.MeshBasicMaterial({ color: 0xfff2c0, fog: false }), boltGlow = new THREE.MeshBasicMaterial({ color: 0xff9a2a, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
      let tracerSide = 1;
      const cannon = () => {
        if (fireCd > 0 || crashed || s.landed || walkOut.mode !== 'none' || lifeOn()) return;
        const f = toEcl(nose()), range = (c: Contact) => Math.hypot(...c.pos), off = (c: Contact) => Math.acos(Math.max(-1, Math.min(1, dot(unit(c.pos), f))));
        void off; const hit = pickTarget(contacts, sel, unit(f), autoAimOn()); /* Wren lays the guns on the target: you only fire */
        fireCd = 0.18; rumble.fire();
        const dir = hit && autoAimOn() ? new THREE.Vector3(...C(unit(hit.pos))) : nose().normalize(), side = new THREE.Vector3(1, 0, 0).applyQuaternion(att);
        tracerSide = -tracerSide;
        const line = new THREE.Group(); line.add(new THREE.Mesh(boltCore, boltHot), new THREE.Mesh(boltHalo, boltGlow)); line.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
        line.position.copy(side.multiplyScalar(2.5 * tracerSide)).addScaledVector(dir, 8); line.frustumCulled = false; scene.add(line); tracers.push({ line, dir, far: hit ? range(hit) : 3000 });
        if (!hit) return;
        contacts = contacts.map((x) => (x.id === hit.id ? applyHit(x, 0.06) : x)); if (!hit.hostile) ops.offence('assault');
        const nc = contacts.find((x) => x.id === hit.id);
        if (nc && nc.hull <= 0) { ops.destroyed(nc); const ms = 4000 * (1 + nc.ship.size * 3); fx.spawn([s.pos[0] + nc.pos[0], s.pos[1] + nc.pos[1], s.pos[2] + nc.pos[2]], [...s.vel] as V3, shipExplosionEnergy(ms, ms * 0.4, 0), ms, 0, ++boomSeed * 31); say(`${nc.ship.name} destroyed`); }
      };
      const tracerFrame = (dt: number) => { for (let i = tracers.length - 1; i >= 0; i--) { const t = tracers[i]!; t.line.position.addScaledVector(t.dir, 2500 * dt); t.line.scale.setScalar(Math.max(1, t.line.position.distanceTo(camera.position) / 120)); /* wider with distance so it never thins away */ t.far -= 2500 * dt; if (t.far <= 0) { scene.remove(t.line); tracers.splice(i, 1); } } };
      /* ── looking where we are going: while Wren or an autopilot is flying, rising ground and buildings ahead are climbed over ── */
      let junoHands = false, warnedAhead = 0;
      const hands = (e: Event) => { junoHands = !!(e as CustomEvent<boolean>).detail; };
      window.addEventListener('fly:junoflying', hands);
      const lookAhead = (dt: number) => {
        if (!(auto || landAssist || attack || junoHands) || s.landed || s.ref === 'Sun' || jump || crashed) return;
        const sf = surfaceOf(s); if (!sf || sf.agl > 3000) return;
        const ref = s.ref as BodyId, gv = groundVelocity(s.ref, s.jd, s.pos), up = unit(s.pos), rel: V3 = [s.vel[0] - gv[0], s.vel[1] - gv[1], s.vel[2] - gv[2]], climb = dot(rel, up);
        const flat: V3 = [rel[0] - up[0] * climb, rel[1] - up[1] * climb, rel[2] - up[2] * climb], M = bodyFrame(ref, s.jd), city = s.ref === 'Earth' ? solids() : null;
        const ground = (t: number) => {
          const p: V3 = [s.pos[0] + flat[0] * t, s.pos[1] + flat[1] * t, s.pos[2] + flat[2] * t], b: V3 = [M[0]! * p[0] + M[3]! * p[1] + M[6]! * p[2], M[1]! * p[0] + M[4]! * p[1] + M[7]! * p[2], M[2]! * p[0] + M[5]! * p[1] + M[8]! * p[2]];
          const la = Math.asin(Math.max(-1, Math.min(1, b[2] / norm(b)))), lo = Math.atan2(b[1], b[0]);
          return Math.max(heightAt(ref, (la * 180) / Math.PI, (lo * 180) / Math.PI), city?.roofAt(la, lo, 1e5) ?? -1e9);
        };
        const need = climbNeeded(sf.alt, climb, norm(flat), ground); if (need === null) return;
        const push = (need - climb) * Math.min(1, dt * 2.5); if (push <= 0) return;
        s.vel = [s.vel[0] + up[0] * push, s.vel[1] + up[1] * push, s.vel[2] + up[2] * push];
        if (performance.now() > warnedAhead) { warnedAhead = performance.now() + 8000; say('Something ahead: climbing over it'); }
      };
      /* time warp: ask for it any time; she brings the drive up first, and says why when she cannot go faster */
      let wantWarp = 0;
      /* V goes round: relaxed outside, fixed outside, the seat */
      const cycleCamera = (): string => {
        viewSwitched.current = true; look.reset(true);
        if (seatView) { seatView = false; setFixedCamera(false); } else if (!camPrefs.fixed) setFixedCamera(true); else seatView = true;
        const what = seatView ? 'Seat view' : camPrefs.fixed ? 'Fixed camera' : 'Relaxed camera';
        say(what); return `${what}.`;
      };
      /* pick the nearest ship, without the T key's other job of turning the nose */
      const target1 = () => { const n = nearest(contacts, [0, 0, 0]); sel = n ? n.id : ''; };
      window.addEventListener('fly:target', target1);
      /* cheats from the Band or the Vault terminal that the flight itself has to honour */
      let cheats = loadGame().flags;
      const cheated = () => { cheats = loadGame().flags; };
      window.addEventListener('fly:cheat', cheated);
      const honourCheats = () => {
        if (cheats.godMode) { sys.hull = 1; }
        if (cheats.noHeat) sys.heat = 0;
        if (cheats.unlimitedFuel) s.ship.fuelKg = fuelCap;
      };
      const opsAsk = () => window.dispatchEvent(new CustomEvent('fly:ops', { detail: { v: ops.view(), a: opsActions } }));
      window.addEventListener('fly:opsask', opsAsk);
      const api = {
        juno: junoOrder,
        ops: opsActions,
        moments: () => memory.all(),
        standUp: () => (cabin3 ? sit() : standUp()),
        holo: () => ({ ref: s.ref as never, pos: [...s.pos] as V3, vel: [...s.vel] as V3, jd: s.jd, landed: !!s.landed }),
        /** Burn to move the high or low point of this orbit to `radius`. */
        plan: (at: 'apo' | 'peri', radius: number) => { if (s.landed || s.ref === 'Sun') return; try { nd = presetRaise(s, at, radius); ndDone = 0; ndExec = true; say('Wren flies the burn. Any flight key takes over'); } catch { say('That orbit cannot be reached from here'); } },
        /** Ten seconds ago, whole again. */
        rewind: () => { const m = memory.back(performance.now() / 1000, 10); if (!m) { say('Nothing to go back to yet'); return; } Object.assign(s, { ref: m.ref, pos: m.pos, vel: m.vel, jd: m.jd, landed: m.landed }); s.ship.fuelKg = m.fuel; att.set(...m.att); sys = m.sys; crashed = null; exploded = false; shipGroup.visible = true; auto = false; landAssist = false; matchOn = false; throttle = 0; warpI = 0; jump = null; setQOn(''); keys.clear();
          /* and not straight back into the same dive: stopped, level, with room, and held there */
          if (makeSafe(s)) {
            const up = new THREE.Vector3(...C(unit(s.pos))), z = new THREE.Vector3(0, 0, 1).applyQuaternion(att).projectOnPlane(up), x = new THREE.Vector3().crossVectors(up, z.normalize());
            if (x.lengthSq() > 0.5) att.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x.normalize(), up, z));
            bodyW[0] = bodyW[1] = bodyW[2] = 0; attTarget = null; sas = 'free'; nd = null; ndExec = false; driving = false; if (simple) hoverOn = true; else landAssist = true;
            say(simple ? 'Ten seconds back, stopped and hovering' : 'Ten seconds back, landing for you');
          } else say('Ten seconds back'); },
        mode: setMode,
        pips: (i: 0 | 1 | 2) => { if (power[i] >= 4) return; const j = [0, 1, 2].filter((x) => x !== i).sort((a, b) => power[b] - power[a])[0]; if (power[j] <= 0) return; power[i]++; power[j]--; },
        engage: (on: boolean) => { if (on && !target) { say('Choose a destination first'); return; } if (!on) { auto = false; pendingAuto = false; throttle = 0; return; } if (mode !== 'NAV') { setMode('NAV'); pendingAuto = true; return; } auto = true; sas = 'free'; say('Autopilot engaged'); },
        sas: (m: Sas) => { sas = m; auto = false; pendingAuto = false; circ = false; }, throttle: (v: number) => { throttle = v; auto = false; },
        warp: (d: number) => {
          if (d < 0) { wantWarp = 0; warpI = Math.max(0, warpI + d); say(`Time x${WARPS[warpI]}`); return; }
          if (mode !== 'NAV') { setMode('NAV'); wantWarp = 1; say('Warp: bringing the drive up first'); return; }
          if (spool < 1) { wantWarp++; say('Warp: the drive is still spooling'); return; }
          const sf = surfaceOf(s), lim = warpLimit(sf ? sf.agl : null, throttle > 0 || auto), next = Math.min(WARPS.length - 1, warpI + d);
          if (WARPS[next]! > lim) { say(lim === 1 ? 'No warp below 20 km: climb first (J jumps from anywhere)' : `No faster than x${lim} this close to ${bodyById(s.ref as BodyId).name}`); return; }
          warpI = next; say(`Time x${WARPS[warpI]}`);
        },
        teleport: (lat: number, lon: number) => { if (s.ref === 'Earth' && !immersive) { veilSince.current = performance.now(); setVeil(true); } if (immersive || s.ref !== 'Earth' || crashed || jump) return; s.pos = surfacePoint('Earth', s.jd, lat, lon, heightAt('Earth', lat, lon) + 400); s.vel = groundVelocity('Earth', s.jd, s.pos); s.landed = null; throttle = 0; auto = false; landAssist = false; say('Moved'); },
        restart: () => { if (immersive) { clearSpot(); crashed = null; requestVaultStart(); window.dispatchEvent(new CustomEvent('fly:wake')); return; } exploded = false; shipGroup.visible = true; sys = newSystems(rship); Object.assign(s, { ref: spawn0.ref, pos: [...spawn0.pos], vel: [...spawn0.vel], landed: null, ship: { ...TORCH_SHIP } }); crashed = null; landedAt = null; throttle = 0; auto = false; },
        setDest: (id: string) => { target = targetOf(id); if (!target) auto = false; },
        routeAdd: (id: string) => { if (!bodyOfId(id) || routeQ.length >= 8) return; routeQ.push(id); routeKey = ''; }, routeClear: () => { routeQ = []; routeI = 0; routeOn = false; routePlan = null; routeKey = ''; },
        routeFly: () => { if (!routeQ.length) { say('Add waypoints first'); return; } if (!routeOn) { if (routeI >= routeQ.length) routeI = 0; routeOn = true; replan(); target = targetOf(routeQ[routeI]); if (target) { if (mode !== 'NAV') { setMode('NAV'); pendingAuto = true; } else { auto = true; sas = 'free'; } say(`Flying route: leg ${routeI + 1}/${routeQ.length}`); } } else { routeOn = false; auto = false; throttle = 0; say('Route cancelled'); } },
      };
      act.current = api;

      // ── loop ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
      let last = performance.now(), hudAt = 0, raf = 0, patchAt = -1e9; const q = new THREE.Quaternion(), tmp = new THREE.Vector3();
      const onEvents = (evs: SpaceEvent[]) => {
        for (const e of evs) {
          /* a jump is under way: the drive's own flight is not a crash. Lift the ship clear of the ground and carry on. */
          if (e.type === 'crash' && jump && jump.phase !== 'approach' && e.cause !== 'sun') { if (s.ref !== 'Sun') { const r = radiusOf(s.ref as BodyId) + 3000; if (norm(s.pos) < r) { const u = unit(s.pos); s.pos = [u[0] * r, u[1] * r, u[2] * r]; } } s.landed = null; continue; }
          if (e.type === 'soi') { learn(`visit:${String(e.to)}`); if (e.to !== 'Sun') careerDo((c) => cVisit(c, String(e.to))); } if (e.type === 'soi') say(e.to === 'Sun' ? `Leaving ${bodyById(e.from as BodyId).name}: interplanetary space` : `Entering ${bodyById(e.to as BodyId).name}'s sphere of influence`);
          else if (e.type === 'bounce') { bump.v = -Math.min(2, 0.3 * e.speed); sys.hull = Math.max(0, sys.hull - e.damage); say(`Hard contact at ${e.speed.toFixed(1)} m/s: ${e.why}. Bounced`); }
          else if (e.type === 'landed') { bump.v = -Math.min(1.5, 0.22 * Math.max(0.5, e.down)); /* the legs take the weight: the hull dips on its springs and rises back */ if (e.damage > 0) sys.hull = Math.max(0, sys.hull - e.damage); say(e.grade === 'soft' ? 'Soft touchdown' : e.grade === 'firm' ? 'Firm touchdown' : `Hard touchdown: ${e.why}. Hull damaged`); level(); { const site = siteNow(), note = juMem.landed(mem, site, e.down), sc = ghostRec.landingScore(e.down, e.side, 0, flightClock), r = ghostRec.submit(records, site, sc, flightClock); ghostRec.save(localStorage, records); saveMem(); window.setTimeout(() => say(`${note ? note + ' ' : ''}Landing score ${sc}${r.newScore ? ': a new best here' : ''}`), 1800); flightClock = 0; } if (s.ref === 'Earth') { try { const lg = surfaceOf(s); if (lg) { const place = nearestPlace(lg.lat, lg.lon, PLACES); appendLogEntry({ date: new Date().toISOString(), kind: e.grade === 'hard' ? 'rough' : 'landed', touchdownSpeed: e.speed, fuelUsedFraction: 1 - s.ship.fuelKg / Math.max(1, ship.fuelKg), distanceKm: flightKm, flightTimeS: (performance.now() - flightT0) / 1000, place }); recordPlaceLanding(place); } } catch { /* the logbook is a keepsake: never let it break a landing */ } } try { /* the career: deliveries are paid where you set them down (as the Earth scene did at its docks) */ const lg = surfaceOf(s); const port = lg ? (s.ref === 'Earth' ? nearestPlace(lg.lat, lg.lon, PLACES.filter((pl) => pl.id.endsWith('-dock'))) : nearestPlace(lg.lat, lg.lon, SITES.filter((x) => x.body === s.ref))) : null; if (port) { const g = loadGame(), r = gameCareer.onLanding(g, port, { witnesses: 2, transponderOn: true, patrol: Math.random() < 0.3 }); saveGame(g); if (r.messages.length) say(r.messages.join(' · ')); } } catch { /* no save */ } { const secs = (performance.now() - flightT0) / 1000, spd = flightMax, km = flightKm; flightT0 = performance.now(); flightMax = 0; flightKm = 0; const un = careerDo((c) => { cBump(c, 'landings'); cVisit(c, String(s.ref)); cFly(c, secs, spd, km); }); if (un.length) say(`Achievement: ${ACHIEVEMENTS.find((a) => a.id === un[0])?.name}`); } try { const g = loadGame(); if (g.crew?.length) { const w = payWages(afterTrip(g.crew), g.credits, 1); g.crew = w.crew; g.credits = w.credits; saveGame(g); if (w.quit.length) say(`${w.quit.join(', ')} quit: unpaid wages`); } } catch { /* no save */ } const sf = surfaceOf(s)!, site = SITES.find((x) => x.body === s.ref && Math.abs(x.lat - sf.lat) < 1.5 && Math.abs(((x.lon - sf.lon + 540) % 360) - 180) < 1.5); learn(`visit:${String(s.ref)}`); if (site) learn(`land:${site.id}`); landedAt = `${site ? site.name : bodyById(s.ref as BodyId).name} · ${sf.lat.toFixed(2)}°, ${sf.lon.toFixed(2)}° · touchdown ${e.speed.toFixed(1)} m/s`; auto = false; { const z = landingViolation(String(s.ref), sf.lat, sf.lon, !!site && site.id !== 'moon-tranquility'); if (z) { learn(`fine:${z.id}`); logEvent('heritage_fine', z.id); try { const g = loadGame(); g.credits = Math.max(0, g.credits - z.fine); g.wanted.heat = Math.min(100, g.wanted.heat + z.heat); saveGame(g); } catch { /* no save */ } say(`Fined ${z.fine.toLocaleString()} cr: ${z.name}`); landedAt += ` · FINE ${z.fine.toLocaleString()} cr (${z.rule})`; } } warpI = 0; throttle = 0; nextLeg(); }
          else if (e.type === 'crash') { saveMem(); window.setTimeout(() => say(juMem.crashed(mem)), 2500); logEvent('crashed', String(e.cause)); careerDo((c) => cBump(c, 'crashes')); try { const g = loadGame(); if (g.active.length) { const c = gameCareer.onCrash(g); g.credits += c.fee; saveGame(g); say('Contracts lost with the ship'); } } catch { /* no save */ } if (isRelaxed()) window.setTimeout(() => act.current?.rewind(), 1200); crashed = e.cause === 'atmosphere' ? 'Crushed by the atmosphere' : e.cause === 'sun' ? 'Burned up near the Sun' : `Hit the ground at ${fmtSpeed(e.speed)}`; auto = false; warpI = 0; if (!exploded) { exploded = true; rumble.crash(1); shipGroup.visible = false; boom([...s.pos] as V3, [...s.vel] as V3, shipExplosionEnergy(s.ship.dryKg, s.ship.fuelKg, Math.min(e.speed, 300)), s.ship.dryKg + s.ship.fuelKg); } }
          else if (e.type === 'liftoff') { landedAt = null; say(stn.on && stnD < 20_000 ? 'Lift-off. Traffic control: you are clear to depart' : 'Lift-off'); bump.v = Math.max(bump.v, 0.25); /* the legs unload and the ship rises on them */ }
          else if (e.type === 'out-of-fuel') { auto = false; throttle = 0; say('Out of fuel'); }
        }
      };
      const plantGov = new PlantGovernor(1, 24, 0.35), gov = new Governor(2); let tierNow = 2, msAcc = 0, nAcc = 0; const baseDpr = gfx(window.devicePixelRatio || 1).pr;
      // vacuum carries no sound: what you hear is the drive coming through the hull
      const hum = new FlightAudio(), heard = loadFlightSettings(); let humAt = 0; const wake = () => hum.resume(); wake(); window.addEventListener('keydown', wake); window.addEventListener('pointerdown', wake);
      let drawn = 0, readySent = false, leftForEarth = false, savedAt = 0;
      let shaders: 'no' | 'busy' | 'done' = 'no', loadBest = 0, loadMoved = performance.now();
      /** What is still to come in before the game is shown: the ship, the ground and its pictures, the buildings, the Vault when you wake there, and the compiled shaders. */
      /* every picture in the scene, sent to the graphics card a few at a time before you see it: 1 when none is waiting */
      const uploaded = new WeakSet<import('three').Texture>();

      const upload = (): number => {
        let all = 0, done = 0, now = 0;
        scene.traverse((o) => {
          const m = (o as import('three').Mesh).material; if (!m) return;
          for (const mat of Array.isArray(m) ? m : [m]) for (const v of Object.values(mat)) {
            const t = v as import('three').Texture | null; if (!t || !(t as { isTexture?: boolean }).isTexture) continue;
            all++; if (uploaded.has(t)) { done++; continue; }
            const im = t.image as { complete?: boolean; width?: number } | undefined; if (!im || im.complete === false || !im.width) continue;
            if (now < 24) { renderer.initTexture(t); uploaded.add(t); now++; done++; }
          }
        });
        return all && done < all * 0.99 ? (done / all) * 0.9 : 1;
      };
      const loadState = (): { pct: number; step: string } => {
        const L = legacyEarth || s.ref !== 'Earth' ? null : earthLayer, t = L?.stats, needEarth = !legacyEarth && s.ref === 'Earth' && !!surfaceOf(s) && surfaceOf(s)!.agl < 250_000;
        const parts: [string, number, number][] = [['Ship', shipModel ? 1 : 0, 2]];
        if (needEarth) {
          parts.push(['Ground', t ? Math.min(1, t.ready / 0.97) * (t.underfootReady ? 1 : 0.8) : 0, 5]);
          parts.push(['Ground pictures', t && t.imagery > 0 && t.loading === 0 ? 1 : t ? Math.min(0.9, t.imagery / 120) : 0, 2]);
          parts.push(['City', L ? (L.buildingsBusy ? 0.3 : 1) : 0, 2]);
          parts.push(['Earth from space', earthMapPending ? 0.3 : 1, 3]);
          parts.push(['Plants', L && L.plantsBusy ? 0.3 : 1, 2]);
          if (vaultPending) parts.push(['The Vault', lifeStarted ? 1 : 0, 2]);
        }
        const before = parts.every(([, v]) => v >= 1);
        if (before && shaders === 'no') { shaders = 'busy'; const c = (renderer as unknown as { compileAsync?: (o: unknown, c: unknown) => Promise<unknown> }).compileAsync; if (c) c.call(renderer, scene, camera).then(() => { shaders = 'done'; }, () => { shaders = 'done'; }); else shaders = 'done'; }
        parts.push(['Lighting and materials', shaders === 'done' ? 1 : shaders === 'busy' ? 0.5 : 0, 2]);
        parts.push(['Textures', shaders === 'done' ? upload() : 0, 2]);
        const total = parts.reduce((a, p) => a + p[2], 0), got = parts.reduce((a, p) => a + p[1] * p[2], 0), next = parts.find(([, v]) => v < 1);
        return { pct: Math.round((got / total) * 100), step: next ? next[0] : 'Ready' };
      };
      /** Keep the spot you are at, so the life carries on from here next time. */
      const remember = () => { if (drawn < 3 || leftForEarth) return; if (crashed) { clearSpot(); return; } saveSpot({ scene: 'space', ref: String(s.ref), pos: [...s.pos] as V3, vel: [...s.vel] as V3, jd: s.jd, landed: s.landed, att: [att.x, att.y, att.z, att.w], fuelKg: s.ship.fuelKg, savedAt: Date.now(), ...walkOut.snapshot() }); };
      window.addEventListener('pagehide', remember); window.addEventListener('beforeunload', remember);
      let nextRatio = 0;
      const loop = (tms: number) => {
        if (tms - humAt > 100) { humAt = tms; hum.update({ thrustFraction: throttle, speedMs: 0, density: 0, muted: heard.audioMuted || pausedRef.current, master: heard.audioVolume }); }
        raf = requestAnimationFrame(loop); const dtR = Math.min(0.1, (tms - last) / 1000), dtUi = Math.min(0.5, (tms - last) / 1000); /* dtUi: real seconds, for holds and spool-ups that must not stretch when frames are slow */ last = tms; if (!alive || pausedRef.current) return;
        if (nextRatio) { renderer.setPixelRatio(nextRatio); nextRatio = 0; }
        paintTextures(tms, s.ref);
        const drv = cd.frame(dtR);
        if (cd.wantSize && !cd.sizeApplied) { renderer.setPixelRatio(1); renderer.setSize(cd.wantSize.w, cd.wantSize.h, false); camera.aspect = cd.wantSize.w / cd.wantSize.h; camera.updateProjectionMatrix(); cd.sizeApplied = true; } else if (cd.restoreSize) { cd.restoreSize = false; cd.sizeApplied = false; renderer.setPixelRatio(gfx(window.devicePixelRatio || 1).pr); fit(); }
        clipDriven = !!drv;
        if (drv) { /* a clip plays or exports: the recording sets where the ship is and how it points */ const a = drv.sample; s.ref = a.ref as typeof s.ref; s.pos = [a.pos[0], a.pos[1], a.pos[2]]; s.vel = [a.vel[0], a.vel[1], a.vel[2]]; s.jd = a.jd; s.landed = a.landed ? { ...a.landed } : null; att.set(a.att[0], a.att[1], a.att[2], a.att[3]); throttle = a.th; jump = null; depart = null; crashed = null; exploded = false; shipGroup.visible = true; auto = false; landAssist = false; matchOn = false; warpI = 0; clipJp = a.jp ?? null; }
        else if (cd.state === 'recording' && !crashed && walkOut.mode === 'none' && !lifeOn()) cd.record(tms / 1000, () => ({ ref: s.ref, pos: [s.pos[0], s.pos[1], s.pos[2]], vel: [s.vel[0], s.vel[1], s.vel[2]], jd: s.jd, att: [att.x, att.y, att.z, att.w], th: throttle, landed: s.landed ? { ...s.landed } : null, jp: jump && (jump.phase === 'spool' || jump.phase === 'jump') ? { phase: jump.phase, t: jump.t, d: jump.duration } : null }));
        if (jumpFromEarth) { const id = jumpFromEarth; jumpFromEarth = ''; quantum.current(id); }
        if (keys.has('b') && !bDone) { bHeld += dtUi; if (bHeld > 0.6) { bDone = true; setMode(mode === 'NAV' ? 'SCM' : 'NAV'); } }
        spool = mode === 'NAV' ? Math.min(1, spool + dtUi / 2.5) : Math.max(0, spool - dtUi / 1.2); if (pendingAuto && spool >= 1 && target) { pendingAuto = false; auto = true; sas = 'free'; say('Autopilot engaged'); }
        if (walkOut.mode !== 'none') { throttle = 0; auto = false; warpI = 0; if (s.landed) level(); } // the ground turns: keep the parked ship level with it
        sys = stepSystems(sys, rship, power, throttle, dtR); const hurtN = hurtLevel(sys.engineDamage, sys.hull); s.ship.thrustN = TORCH_SHIP.thrustN * (0.6 + 0.2 * power[0]) * engineFactor(sys) * sputter(tms / 1000, hurtN); if (sparkDue(tms / 1000, dtR, hurtN)) { sparkSound(sfx()); bump.v += 0.25; }
        (stnGroup.userData.mech as import('@/lib/fly/ship/kit/mech').Mechanics).update(dtR);
        { const sa = stn.on && s.ref === stn.ref ? stnAt(s.jd) : null; if (sa) { const rp: V3 = [sa.pos[0] - s.pos[0], sa.pos[1] - s.pos[1], sa.pos[2] - s.pos[2]]; const rv: V3 = [sa.vel[0] - s.vel[0], sa.vel[1] - s.vel[1], sa.vel[2] - s.vel[2]]; stnD = norm(rp); stnV = norm(rv); stnRp = rp; stnRv = rv; stnGroup.visible = true; stnGroup.position.set(...C(rp)); stnGroup.lookAt(stnGroup.position.clone().add(new THREE.Vector3(...C(stn.h)))); { const b = beacon(tms / 1000, stnD, stn.docked), sc = Math.max(12, stnD * 0.012), m = stnBeacon.material; stnBeacon.visible = true; stnBeacon.position.copy(stnGroup.position); stnBeacon.scale.set(sc, sc, 1); m.color.setRGB(b.rgb[0], b.rgb[1], b.rgb[2]); m.opacity = b.level; }
          { traffic.visible = stnD < 25_000; if (traffic.visible) { traffic.position.copy(stnGroup.position); traffic.quaternion.copy(stnGroup.quaternion); traffic.children.forEach((ch, i) => { const k = craftAt(tms / 1000, i, trafficN); ch.position.set(k.pos[0], k.pos[1], k.pos[2]); ch.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(k.dir[0], k.dir[1], k.dir[2])); }); } } if (stnD < 80 && stnV < 3 && !s.landed && !stn.docked && s.jd > stn.cool) { stn.docked = true; rdv = 0; throttle = 0; s.ship.fuelKg = TORCH_SHIP.fuelKg; sys = repair(sys); cabin = { ...cabin, hole: 0, pressure: 101325 }; crewT = Infinity; say('Docked: soft capture, refuelled and repaired. Thrust to undock'); { const n = juMem.docked(mem); saveMem(); if (n) window.setTimeout(() => say(n), 2500); } clampSound(sfx(), true); bump.v = -0.35; } if (stnD > 400) stn.docked = false;
          if (stnD < 25_000 && !stn.hint) { stn.hint = true; say(`${stnDef.name} ahead. To dock: 9 matches its speed, 9 again flies you in (or ask Wren to dock). Inside 80 m and under 3 m/s you are captured`); } if (stnD > 60_000) stn.hint = false;
          { /* the station talks you in */ const c = stn.docked ? 4 : stnD < 150 ? 3 : stnD < 1200 ? 2 : stnD < 6000 ? 1 : 0; if (c > stn.call || (stnD > 12_000 && stn.call > 0)) { if (c > stn.call) say(['', `${stnDef.name}: you are cleared to dock. Keep your closing speed low`, `${stnDef.name}: approach lane clear, bring it in under 10 m/s`, `${stnDef.name}: final, under 3 m/s and hold your line`, `${stnDef.name}: capture confirmed, welcome aboard`][c]!); stn.call = stnD > 12_000 ? 0 : c; } }
          { const w = phys.world; if (w && stnD < 300 && warpI === 0 && !jump) { // Rapier: the ship is a dynamic box, the station a set of solids, both in ship-centred three coordinates
              const sq = stnGroup.quaternion, rvT = C([-rv[0], -rv[1], -rv[2]]), bw = new THREE.Vector3(bodyW[0], bodyW[1], bodyW[2]).applyQuaternion(att);
              w.setPose('station', C(rp), [sq.x, sq.y, sq.z, sq.w]); w.set('ship', { pos: [0, 0, 0], vel: rvT, w: [bw.x, bw.y, bw.z], q: [att.x, att.y, att.z, att.w] });
              const dv = w.step(dtR, 'ship'), o = w.get('ship'); const dp = toEcl(new THREE.Vector3(...o.pos)), dvv = toEcl(new THREE.Vector3(...o.vel));
              s.pos = [s.pos[0] + dp[0], s.pos[1] + dp[1], s.pos[2] + dp[2]]; s.vel = [sa.vel[0] + dvv[0], sa.vel[1] + dvv[1], sa.vel[2] + dvv[2]];
              if (dv > 0.2) { const nb = new THREE.Vector3(...o.w).applyQuaternion(att.clone().invert()); bodyW[0] = nb.x; bodyW[1] = nb.y; bodyW[2] = nb.z; }
              if (dv > 3) { sys = sysHit(sys, 'front', impactDamage(dv, 1000, 5000) * 1000); say(`Collision with ${stnDef.name}: ${dv.toFixed(1)} m/s`); } } }
        } else { traffic.visible = false; stnBeacon.visible = false; stnGroup.visible = false; stnD = NaN; stnV = NaN; stnRp = null; stnRv = null; } }
        if (stn.docked && stnRv && !jump) { /* soft capture: the clamps take up the last drift over a second or so; any real thrust frees the ship, with a push away from the station */
          if (throttle > 0.05 || keys.has('w')) { stn.docked = false; stn.cool = s.jd + 12 / 86400; const sa2 = stnAt(s.jd), away = unit([s.pos[0] - sa2.pos[0], s.pos[1] - sa2.pos[1], s.pos[2] - sa2.pos[2]] as V3); s.vel = [s.vel[0] + away[0] * 0.6, s.vel[1] + away[1] * 0.6, s.vel[2] + away[2] * 0.6]; say('Undocked'); clampSound(sfx(), false); bump.v = 0.2; }
          else { const sa2 = stnAt(s.jd), kk = 1 - Math.exp(-dtR / 1.2); s.vel = [s.vel[0] + (sa2.vel[0] - s.vel[0]) * kk, s.vel[1] + (sa2.vel[1] - s.vel[1]) * kk, s.vel[2] + (sa2.vel[2] - s.vel[2]) * kk]; }
        }
        if (crewP.repairPerS > 0 && sys.hull > 0 && sys.hull < 1) sys.hull = Math.min(1, sys.hull + crewP.repairPerS * 0.002 * dtR); if (sys.hull <= 0 && !exploded && !crashed) { exploded = true; rumble.crash(1); crashed = 'Hull destroyed'; auto = false; warpI = 0; shipGroup.visible = false; boom([...s.pos] as V3, [...s.vel] as V3, shipExplosionEnergy(s.ship.dryKg, s.ship.fuelKg, 20), s.ship.dryKg + s.ship.fuelKg); }
        /* the last few hundred metres: what the pilot needs, in one line; and the engines lifting dust */
        { const sf = s.ref !== 'Sun' ? surfaceOf(s) : null, low = !!sf && !jump && sf.agl < 600 && !s.landed && !crashed, el = landStrip.current;
          if (low) { const up = unit(s.pos), gv = groundVelocity(s.ref, s.jd, s.pos), rel: V3 = [s.vel[0] - gv[0], s.vel[1] - gv[1], s.vel[2] - gv[2]], down = -dot(rel, up), side = Math.hypot(rel[0] + up[0] * down, rel[1] + up[1] * down, rel[2] + up[2] * down);
            if (tms - stripAt > 200) { stripAt = tms; stripSlope = slopeAt(groundAround(s.ref as never, sf!.lat, sf!.lon)); }
            { const way = new THREE.Vector3(...C(up)); ring.place(new THREE.Vector3(), way, sf!.agl + foot, Math.max(6, shipLen * 0.6), down <= 4 && side <= 4 && stripSlope <= 18); }
            if (el) { el.style.display = 'block'; el.textContent = `HEIGHT ${sf!.agl.toFixed(0)} m · ${down < -0.05 ? 'UP' : 'DOWN'} ${Math.abs(down).toFixed(1)} m/s · DRIFT ${side.toFixed(1)} m/s · SLOPE ${stripSlope.toFixed(0)}°${stripSlope > 10 ? ' (steep)' : ''}`; el.style.color = down > 4 || side > 4 || stripSlope > 18 ? '#ffb4a2' : '#e8f6ff'; }
          } else { ring.hide(); if (el) el.style.display = 'none'; }
          const gy = sf ? Math.max(0, sf.agl) : 1e9;
          if (s.ref !== 'Sun' && gy < 40 && !crashed) { const M = bodyFrame(s.ref as BodyId, s.jd), up = unit(s.pos); void M;
            dustFloor.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...C(up)).normalize()); dustFloor.position.set(...C(up)).multiplyScalar(-(gy + foot)); dustFloor.visible = true;
            const inv = dustFloor.quaternion.clone().invert(); dust.update(Math.min(dtR, 0.05), new THREE.Vector3(0, gy, 0), inv.multiply(att), -foot * 0, throttle, gy, s.ref === 'Earth' && !!sf && isWater('Earth', sf.lat, sf.lon), s.ref === 'Earth' ? 0.8 : 0.55);
          } else dustFloor.visible = false;
        }
        { if (sys.hull < 0.6) cabin = { ...cabin, hole: (0.6 - sys.hull) * 0.06 }; else cabin = { ...cabin, hole: 0 }; if (cabin.hole > 0) { cabin = stepCabin(cabin, 0, dtR); } else if (cabin.pressure < 101325) cabin = { ...cabin, pressure: Math.min(101325, cabin.pressure + 4000 * dtR) };
        { // heavy hits can start a fire or a leak; the crew fight both, and venting starves a fire
          if (hazHull - sys.hull > 0.02) haz = damageHazards(haz, hazHull - sys.hull, Math.random());
          const r = stepHazards(haz, dtR, Math.min(1, 0.25 + crewP.repairPerS * 0.2), venting), text = hazardText(r.h); if (text && !hazardText(haz)) say(text); haz = r.h; sys.hull = Math.max(0, sys.hull - r.hullLost); hazHull = sys.hull; }
          const win = consciousness(cabin.pressure); if (win === Infinity) crewT = Infinity; else { crewT = Number.isFinite(crewT) ? crewT - dtR * (15 / win) : win; if (crewT <= 0 && !exploded && !crashed) { crashed = 'Crew lost to decompression'; auto = false; warpI = 0; throttle = 0; } } }
        /* a hostile ship warns first, and never fires on you while the drive or the landing computer is flying, or once you are down */
        if (jump || s.landed || landAssist || walkOut.mode !== 'none') { enemyCd = Math.max(enemyCd, 8); warned = false; }
        { const r = ops.frame({ s, landed: !!s.landed, crashed: !!crashed, contacts, station: stn.on && stnRp ? { name: stnDef.name, rel: stnRp, docked: stn.docked } : null, foot: foot - walkOut.shift }, dtR, tms / 1000); contacts = r.contacts; }
        if (ops.inHall) enemyCd = Math.max(enemyCd, 8);
        if (isRelaxed()) { enemyCd = 8; sys.hull = crashed ? sys.hull : Math.max(sys.hull, 0.9); }
        enemyCd -= dtR; if (enemyCd <= 0) { const e = contacts.find((c) => c.hostile && c.hull > 0 && Math.hypot(...c.pos) < 8000); if (e && !warned) { warned = true; say(`${e.ship.name} is closing in: F to fire back, J to jump away`); enemyCd = 12; } else if (e && Math.random() < 0.4) { ops.incoming(e.pos, e.ship.name); fireBolt(e.pos); enemyCd = 9; } else if (e) { const d = new THREE.Vector3(...C(unit(e.pos))).applyQuaternion(att.clone().invert()); sys = sysHit(sys, quadOf([d.x, d.y, d.z]), 40 + 20 * e.ship.size); say(`Hit from ${e.ship.name}`); fireBolt(e.pos); enemyCd = 4; } else { warned = false; enemyCd = 4; } }
        fireCd = Math.max(0, fireCd - dtR); rumble.hull(Math.max(0, Math.min(1, sys.hull / 100))); { const f = toEcl(nose()); contacts = contacts.map((c) => c.id === sel ? stepLock(c, [0, 0, 0], f, dtR) : c.lock ? { ...c, lock: 0, locked: false } : c); }
        for (const c of contacts) { let m = cmesh.get(c.id); if (!m) { const grp = new THREE.Group(), police = c.id.startsWith('patrol'), sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: police ? 0x4aa0ff : c.hostile ? 0xff5050 : 0x60e0ff, transparent: true, depthTest: false, blending: THREE.AdditiveBlending })); sp.name = 'glow'; sp.renderOrder = 15; grp.add(sp); cgroup.add(grp); m = grp; cmesh.set(c.id, m);
          if (!cmodel.has(c.id)) { cmodel.add(c.id); const hull = new THREE.Group(); hull.name = 'hull'; grp.add(hull); void loadShipModel(THREE, c.ship.id, 10 + 12 * c.ship.size).then((sm) => { if (!alive) { sm.dispose(); return; } hull.add(sm.root); }).catch(() => { /* the glow still marks it */ }); } }
          { const dd = Math.hypot(...c.pos), g = m as import('three').Group, sp = g.getObjectByName('glow') as import('three').Sprite, flash = c.id.startsWith('patrol') ? (Math.floor(tms / 250) % 2 ? 0xff4040 : 0x4aa0ff) : null; if (flash !== null) (sp.material as import('three').SpriteMaterial).color.setHex(flash); sp.scale.setScalar(Math.max(60, dd * 0.02)); sp.visible = dd > 150; g.visible = c.hull > 0; g.position.set(...C(c.pos)); { const sp2 = Math.hypot(...c.vel), aim2 = sp2 > 8 ? C(c.vel) : C([-c.pos[0], -c.pos[1], -c.pos[2]]); g.lookAt(g.position.x + aim2[0], g.position.y + aim2[1], g.position.z + aim2[2]); } /* nose along its own motion, as a player's ship would point */ void tms; void pingUntil; }
        }
        for (let i = hostileShots.length - 1; i >= 0; i--) { const b = hostileShots[i]!; b.t += dtR; const k2 = b.t / 0.35; if (k2 >= 1) { scene.remove(b.m); b.m.geometry.dispose(); (b.m.material as import('three').Material).dispose(); hostileShots.splice(i, 1); continue; } const head = b.from.clone().multiplyScalar(1 - k2), tail = b.from.clone().multiplyScalar(Math.max(0, 1 - k2 - 0.04)); b.m.position.copy(head).add(tail).multiplyScalar(0.5); b.m.scale.set(1, head.distanceTo(tail), 1); b.m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), head.clone().sub(tail).normalize()); }
        // attitude: rotational dynamics (docs/fly physics): pilot stick = body-rate command, autopilot/SAS = attitude target; torque is limited by RCS authority and inertia
        wCmd[0] = wCmd[1] = wCmd[2] = 0; attTarget = null;
        const rate = 0.9 * dtR, k = keys;
        if (!auto) {
          if (simple) { // W more power · S less, then brake · A D turn · Space nose up · Shift nose down (near the ground: climb and sink)
            if (landAssist && ['w', 's', 'a', 'd', 'q', 'e', ' ', 'Shift', 'z', 'x'].some((c) => k.has(c))) { landAssist = false; say('You have control'); }
            const low = lowDown();
            wCmd[0] = low ? 0 : (k.has('Shift') ? 1 : 0) - (k.has(' ') ? 1 : 0); wCmd[1] = (k.has('a') ? 1 : 0) - (k.has('d') ? 1 : 0); wCmd[2] = (k.has('e') ? 1 : 0) - (k.has('q') ? 1 : 0);
            if (!low) { if (k.has('w')) throttle = Math.min(1, throttle + dtR * 0.8); if (k.has('s')) throttle = Math.max(0, throttle - dtR * 0.8); }
          } else {
            wCmd[0] = (k.has('w') ? 1 : 0) - (k.has('s') ? 1 : 0); wCmd[1] = (k.has('a') ? 1 : 0) - (k.has('d') ? 1 : 0); wCmd[2] = (k.has('e') ? 1 : 0) - (k.has('q') ? 1 : 0);
            if (k.has('Shift')) throttle = Math.min(1, throttle + dtR * 0.8); if (k.has('Control')) throttle = Math.max(0, throttle - dtR * 0.8);
          }
          if ('wasdqe'.split('').some((c) => k.has(c))) sas = 'free';
          // Gamepad: right stick aims, left stick rolls and trims the throttle, R2 accelerates, L2 brakes. Buttons arrive as keys (see padMap).
          { if (touchOn.current) { const t = touchIn.current; padSt.current = { pitch: -t.pitch, yaw: -t.yaw, roll: t.roll, trim: 0, accel: t.forward }; } const st = padSt.current; if (st && walkOut.mode === 'none' && !lifeOn() && !cabin3 && !ops.inHall) { const act = Math.abs(st.pitch) + Math.abs(st.yaw) + Math.abs(st.roll) > 0.02;
            if (simple) { wCmd[0] += lowDown() ? 0 : st.pitch; wCmd[1] += st.yaw; wCmd[2] -= st.roll; } else { wCmd[0] += st.pitch; wCmd[1] += st.yaw; wCmd[2] -= st.roll; }
            const dth = st.accel + st.trim * 0.6; if (dth) throttle = Math.max(0, Math.min(1, throttle + dth * dtR * 0.8)); if (act && !simple) sas = 'free'; } }
        }
        const sf0 = s.ref === 'Sun' ? null : surfaceOf(s), rel = s.ref === 'Sun' ? s.vel : sf0 ? ((): V3 => { const gv = [s.vel[0] - 0, 0, 0]; void gv; return s.vel; })() : s.vel;
        const wantDir = (): V3 | null => { if (sas === 'prograde') return rel; if (sas === 'retro') return [-rel[0], -rel[1], -rel[2]]; if (sas === 'radial') return s.ref === 'Sun' ? null : s.pos; if (sas === 'target' && target) { const ts = targetState(s, target); return [ts.pos[0] - s.pos[0], ts.pos[1] - s.pos[1], ts.pos[2] - s.pos[2]]; } return null; };
        // simulate (with time warp)
        if (wantWarp && mode === 'NAV' && spool >= 1) { const n = wantWarp; wantWarp = 0; api.warp(n); }
        const lim = mode === 'NAV' && spool >= 1 ? warpLimit(sf0 ? sf0.agl : null, throttle > 0 || auto) : 1; while (WARPS[warpI] > lim && warpI > 0) warpI--; const warp = WARPS[warpI];
        if (!jump && settleT > 0) { /* out of the drive: the ship turns, thruster by thruster, from the way it was flying to the way it is now moving (any flight key takes over) */
          settleT -= dtR; if (keys.size || crashed || s.landed || walkOut.mode !== 'none' || norm(s.vel) < 1) settleT = 0; else turnTo(aim(unit(s.vel)), dtR, 0.5, 0.4);
        }
        if (clipDriven) { /* a clip is playing: the recording moves the ship */ } else if (jump) {
          const j = jump, was = j.phase, done = stepJump(j, s, dtR);
          if (j.phase === 'jump' && was !== 'jump') contacts = []; /* the drive leaves everyone behind */
          if (was === 'jump' && (done || j.phase === 'approach')) { arrivedT = 0; arrivalSound(heard.audioMuted ? 0 : heard.audioVolume); } /* dropping out of the drive: flash, thump, the view snaps in */
          if (j.phase !== 'approach') { if (j.phase !== was) setQOn(j.phase === 'spool' ? `Spooling for ${j.dest.name}` : `Quantum jump to ${j.dest.name}`);
            const dir = unit(j.phase === 'jump' && !done && norm(s.vel) > 1 ? s.vel : jumpHeading(j, s));
            if (j.phase !== 'jump' || !done) { const left = turnTo(aim(dir), dtR, j.phase === 'jump' ? 0.5 : 0.3, j.phase === 'jump' ? 0.35 : 0.09) /* a heavy ship: it comes round slowly (17 deg/s at most, easing in and out), not a swing */; j.aligned = left < 0.035 && angW < 0.06; }
            /* the drive charging: the main engines come up to a glow before the jump, then cut as it takes hold */
            throttle = j.phase === 'spool' ? 0.45 * Math.min(1, j.t / SPOOL_S) : 0; settleT = 4;
          } else { /* the flown approach: tumble to brake, burn, pitch level, legs down */
            const p = Math.min(1, j.t / approachTo(radiusOf(j.dest.body)).seconds), f = approachFrame(j.dest, s.jd, p), pose = approachPose(p), n = approachNose(p, f.up, f.ahead);
            const side = unit([f.ahead[1] * f.up[2] - f.ahead[2] * f.up[1], f.ahead[2] * f.up[0] - f.ahead[0] * f.up[2], f.ahead[0] * f.up[1] - f.ahead[1] * f.up[0]] as V3);
            const z = new THREE.Vector3(...C(n)), y = new THREE.Vector3().crossVectors(z, new THREE.Vector3(...C(side)).negate()).normalize(), x = new THREE.Vector3().crossVectors(y, z);
            turnTo(new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)), dtR, 1.3, 1.6);
            throttle = pose.burn; setQOn(pose.says);
          }
          if (done) arrive(j);
        } else if (!crashed && !landedAt || (landedAt && (throttle > 0 || auto || landAssist || (simple && keys.has(' ')) || (s.ref === 'Earth' && !!s.landed && isWater('Earth', s.landed.lat, s.landed.lon)) /* afloat: it bobs and sails, so the physics keeps running */))) {
          let remaining = dtR * warp, guard = 0;
          { if (s.ref !== placedRef) { placed = placedFor(String(s.ref)); placedRef = s.ref; } satNear = null; debrisN = 0; threat = null; if (s.ref !== 'Sun') { const mu = muOf(s.ref), cand: { did?: number; dkind?: import('@/lib/fly/worlds/debris').DebrisKind; model: string; name: string; kind: string; sz: number; mass: number; rp: V3; rv: V3; d: number }[] = [];
            for (const pl of placed) { const st = stateOf(pl, s.jd, mu), rp: V3 = [st.pos[0] - s.pos[0], st.pos[1] - s.pos[1], st.pos[2] - s.pos[2]], d = Math.hypot(rp[0], rp[1], rp[2]); if (d < 2_000_000) cand.push({ model: pl.sat.id, name: pl.sat.name + (pl.sat.count && pl.sat.count > 1 ? ` #${pl.member + 1}` : ''), kind: pl.sat.kind, sz: SAT_SIZE[pl.sat.kind] ?? 5, mass: 5000, rp, rv: [st.vel[0] - s.vel[0], st.vel[1] - s.vel[1], st.vel[2] - s.vel[2]], d }); }
            const radarM = 40_000 * Math.max(1, rosterOf(shipId)?.slots.scanner ?? 1); if (s.ref === 'Earth') for (const db of debrisNearRadius(norm(s.pos), 120_000)) { if (removedDeb.has(db.id)) continue; const st = debrisState(db, s.jd, mu), rp: V3 = [st.pos[0] - s.pos[0], st.pos[1] - s.pos[1], st.pos[2] - s.pos[2]], d = Math.hypot(rp[0], rp[1], rp[2]); if (d < 200_000) { if (d < radarM) debrisN++; { const ap = approach(rp, [st.vel[0] - s.vel[0], st.vel[1] - s.vel[1], st.vel[2] - s.vel[2]]); if (d < radarM && ap.closing > 20 && ap.tca > 0 && ap.tca < 90 && ap.miss < 150 && (!threat || ap.tca < threat.tca)) threat = { name: `${kindName(db.kind)} #${db.id}`, tca: ap.tca, miss: ap.miss, rel: ap.relSpeed }; } cand.push({ did: db.id, dkind: db.kind, model: db.kind, name: `${kindName(db.kind)} #${db.id}`, kind: 'debris', sz: Math.max(db.sizeM, 0.3), mass: db.massKg, rp, rv: [st.vel[0] - s.vel[0], st.vel[1] - s.vel[1], st.vel[2] - s.vel[2]], d }); } }
            cand.sort((x, y) => x.d - y.d); { const dn = cand.find((c) => c.dkind && c.dkind !== 'paint-fleck'); salvNear = dn ? { id: dn.did!, kind: dn.dkind!, mass: dn.mass, sz: dn.sz, d: dn.d, rel: Math.hypot(...dn.rv), name: dn.name } : null; }
            satPool.forEach((e, i) => { const c = cand[i]; if (!c) { e.g.visible = false; return; } const sz = Math.max(c.sz, c.d * 0.006); e.g.visible = true; if (e.key !== c.model) { for (const ch of [...e.g.children]) { e.g.remove(ch); disposeSat(ch); } e.g.add(buildSatModel(THREE, c.model)); e.key = c.model; } e.g.position.set(...C(c.rp)); e.g.scale.setScalar(sz); e.g.lookAt(e.g.position.clone().add(new THREE.Vector3(...C(c.rv)))); });
            const pa = dustPts.geometry.attributes['position'] as import('three').BufferAttribute; let np = 0; for (let i = satPool.length; i < cand.length && np < 400; i++, np++) { const c = cand[i], q = C(c.rp); pa.setXYZ(np, q[0], q[1], q[2]); } pa.needsUpdate = true; dustPts.geometry.setDrawRange(0, np); dustPts.geometry.boundingSphere = null; dustPts.visible = np > 0;
            if (cand[0]) { satNear = { name: cand[0].name, kind: cand[0].kind, rp: cand[0].rp, rv: cand[0].rv }; if (!stnRp || cand[0].d < Math.hypot(stnRp[0], stnRp[1], stnRp[2])) { stnRp = cand[0].rp; stnRv = cand[0].rv; }
              if (cand[0].kind === 'debris' && !jump && cand[0].d < cand[0].sz / 2 + 9 && debrisCd <= 0) { const rel = Math.hypot(...cand[0].rv); debrisCd = 1; learn('strike:debris'); fx.spawn([...s.pos] as V3, [...s.vel] as V3, 2e6 + cand[0].mass * 2e5, 3, 0, ++boomSeed * 13); sys = sysHit(sys, 'front', debrisDamage(cand[0].mass, rel)); say(`Debris strike: ${cand[0].name} at ${(rel / 1000).toFixed(1)} km/s`); } } debrisCd -= dtR; } else satPool.forEach((e) => { e.g.visible = false; }); }
          if (s.ref !== 'Sun' && !s.landed) { const bId = s.ref as BodyId, altM = norm(s.pos) - radiusOf(s.ref), spd = norm(s.vel), ro = rosterOf(shipId), sim = dtR * warp;
            scoopS = scoopOn && SCOOP_BODIES.includes(bId) ? scoop(bId, altM, spd, shipId, ro?.slots.cooler ?? 1) : null; if (scoopS && scoopS.kgPerS > 0) { s.ship.fuelKg = Math.min(fuelCap, s.ship.fuelKg + scoopS.kgPerS * dtR); sys.heat = Math.min(1.2, sys.heat + scoopS.heatPerS * dtR); if (s.ship.fuelKg >= fuelCap) { scoopOn = false; say('Tanks full: scoop retracted'); } } else if (scoopOn && !SCOOP_BODIES.includes(bId)) { scoopOn = false; say('Nothing to scoop here: scoop retracted'); }
            try { if (!scanCache || scanCache.key !== bId) { const g = loadGame(); scanCache = { key: bId, st: ((g.scans ??= {})[bId] ??= newScan()) }; } const st = scanCache.st, step = stepScan(st, bId, altM, ro?.slots.scanner ?? 1, Math.min(sim, 600) * crewP.scanMul); if (step.revealed.length) { say(`Scan: ${step.revealed.map((f) => `${FEATURE_NAME[f.kind]} (${f.lat.toFixed(0)}°, ${f.lon.toFixed(0)}°)`).join(', ')}`); } scanSave -= dtR; if (step.reward || step.revealed.length || scanSave <= 0) { scanSave = 5; const g = loadGame(); (g.scans ??= {})[bId] = st; if (step.reward) { g.credits += step.reward.credits; g.earned += step.reward.credits; (g.science ??= newScience()).points += step.reward.science; say(`${bodyById(bId).name} fully mapped: +${step.reward.credits.toLocaleString()} cr, +${step.reward.science} science`); learn(`scan:${bId}`); } saveGame(g); } } catch { /* no save */ } }
          { const sp = norm(s.vel); flightMax = Math.max(flightMax, sp); flightKm += sp * dtR / 1000; } if ((ctCd -= dtR) <= 0) { ctCd = 2; try { if (s.ref !== 'Sun') { const g = loadGame(); if (g.contracts?.length) { const b = bodyById(s.ref as BodyId), sf = surfaceOf(s), oi = orbitInfo(muOf(s.ref), s.pos, s.vel), sc = g.science ?? newScience(); let sb = 0; for (const [key, n] of Object.entries(sc.done)) { const [eid, bd, sit] = key.split('|'), ex = EXPERIMENTS.find((x) => x.id === eid); if (ex && bd === b.id) sb += valueOf(ex, b.id, sit as never) * (1 - 0.5 ** n); } const pr = { body: b.id, landed: !!s.landed, apoM: oi.apo, periM: oi.peri, altM: sf ? sf.agl : norm(s.pos), scienceOnBody: sb, bound: oi.bound, returned: !!s.landed, salvaged: g.salvage?.total ?? 0 }; const done = g.contracts.filter((c) => met(c, pr, airDensity(b, 100) > 0 ? 100_000 : 0)); if (done.length) { for (const c of done) { g.credits += c.credits; g.earned += c.credits; (g.science ??= newScience()).points += c.science; g.doneContracts = [...(g.doneContracts ?? []), c.id]; if (g.crew) g.crew = completeLoyalty(g.crew, c.id); learn('contract'); logEvent('contract', c.id); careerDo((cr) => { cBump(cr, 'contracts'); cr.stats.creditsEarned += c.credits; }); say(`Contract complete: ${c.title} · +${c.credits.toLocaleString()} cr · +${c.science} science`); } g.contracts = g.contracts.filter((c) => !done.includes(c)); saveGame(g); } } } } catch { /* no save */ } } while (remaining > 1e-9 && guard++ < 400 && !crashed) {
            const h = Math.min(remaining, Math.max(0.02, suggestDt(s) * (warp > 1 ? 1 : 0.5))), a = maxAccelOf(s);
            if (s.landed) landAssist = false;
            if (departFrame(h)) { remaining -= h; travelDays += h / 86400; continue; }
            if (driveFrame(h)) { remaining -= h; travelDays += h / 86400; continue; }
            let cmd: { dir: V3; throttle: number; up?: V3 } = { dir: toEcl(nose()), throttle }; if (!circ) circBurn = false;
            if (nd) nd.inS -= h; if (nd && ndExec && a > 0 && !s.landed) { const f = flyNode(s, nd, ndDone); cmd = { dir: f.dir, throttle: f.throttle }; throttle = f.throttle; attTarget = aim(f.dir); if (f.throttle > 0) ndDone += a * f.throttle * h; if (f.done) { nd = null; ndExec = false; throttle = 0; say('Maneuver complete'); } } else if (rdv > 0 && stnRp && stnRv && a > 0) { const bn = rdv === 1 ? matchVelocity(stnRv, a) : rendezvous(stnRp, stnRv, a); cmd = { dir: bn.dir, throttle: bn.throttle }; throttle = bn.throttle; if (bn.throttle > 0) attTarget = aim(bn.dir); if (bn.done) { say(rdv === 1 ? 'Velocity matched' : 'Rendezvous complete'); rdv = 0; throttle = 0; } } else if (circ && a > 0 && !s.landed) { const c = insertion(s, a, circBurn); cmd = c.cmd; throttle = c.cmd.throttle; attTarget = aim(c.cmd.dir); /* coast to the high or low point, then burn centred on it (not at once, wherever the ship happens to be) */ if (c.waitS > 0) { const nowMs = performance.now(); if (nowMs > circSay) { circSay = nowMs + 20_000; const m = Math.floor(c.waitS / 60); say(`Insertion burn at the ${c.where} in ${m > 0 ? `${m} min ${Math.round(c.waitS % 60)} s` : `${Math.round(c.waitS)} s`} (${Math.round(c.dv)} m/s): . speeds time up`); } } else if (!circBurn) { circBurn = true; ignitionSound(sfx()); say(c.where === 'here' ? 'Trimming the orbit' : `Insertion burn: ${Math.round(c.dv)} m/s at the ${c.where}`); } if (c.done) { circ = false; circBurn = false; throttle = 0; cutoffSound(sfx()); say('Orbit established'); } }
            else if (auto && target && a > 0) { cmd = autopilot(s, target, a); if (s.ref !== 'Sun' && target.kind === 'body' && target.id !== s.ref) cmd = { ...cmd, dir: steerRound(cmd.dir, [-s.pos[0], -s.pos[1], -s.pos[2]], radiusOf(s.ref) * 1.02) }; if (sys.heat > 0.92) heatEase = true; else if (sys.heat < 0.75) heatEase = false; if (heatEase) { cmd = { ...cmd, throttle: cmd.throttle * 0.45 }; if (!eased) { eased = true; say('Autopilot easing the engines: heat'); } } else eased = false; throttle = cmd.throttle; attTarget = aim(cmd.dir); }
            else if (matchOn && target && a > 0 && !s.landed) { const ts = targetState(s, target), mv = matchVel(s.vel, ts.vel, a, h); if (mv.done) { matchOn = false; throttle = 0; say('Velocity matched'); } else { const ad = unit(mv.accel as V3); attTarget = aim(ad); const nz = unit(toEcl(nose())); throttle = dot(nz, ad) > 0.95 ? Math.min(1, norm(mv.accel as V3) / a) : 0; cmd = { dir: nz, throttle }; } }
            else if (landAssist && a > 0 && s.ref !== 'Sun') { const sf = surfaceOf(s)!;
              if (s.landed) { landAssist = false; throttle = 0; cmd = { dir: toEcl(nose()), throttle }; }
              else if (sf.agl > 200_000) { landAssist = false; say('Land assist off: too high'); }
              else { /* edge over to flatter ground if what is below would not take the legs */
                let toward: V3 | undefined;
                if (sf.agl < 1500 && sf.agl > 12) {
                  if (!flat || Math.hypot(sf.lat - flat.lat, sf.lon - flat.lon) * radiusOf(s.ref) * Math.PI / 180 > 600) { const clear = s.ref === 'Earth' ? clearSpotNear(sf.lat, sf.lon, shipLen * 0.7, 600) : null, f = flatSpot(groundAround(s.ref as never, sf.lat, sf.lon)), perDeg = radiusOf(s.ref) * Math.PI / 180; flat = clear ? { lat: clear.lat, lon: clear.lon } : { lat: sf.lat + f.north / perDeg, lon: sf.lon + f.east / (perDeg * Math.max(0.05, Math.cos(sf.lat * Math.PI / 180))) }; }
                  const perDeg = radiusOf(s.ref) * Math.PI / 180, de = (flat.lon - sf.lon) * perDeg * Math.cos(sf.lat * Math.PI / 180), dn = (flat.lat - sf.lat) * perDeg, far = Math.hypot(de, dn);
                  if (far > 8) { const up = unit(s.pos), M = bodyFrame(s.ref as BodyId, s.jd), pole: V3 = [M[2]!, M[5]!, M[8]!], east = unit([pole[1] * up[2] - pole[2] * up[1], pole[2] * up[0] - pole[0] * up[2], pole[0] * up[1] - pole[1] * up[0]] as V3), north: V3 = [up[1] * east[2] - up[2] * east[1], up[2] * east[0] - up[0] * east[2], up[0] * east[1] - up[1] * east[0]], v = Math.min(12, far / 8) / far; toward = [(east[0] * de + north[0] * dn) * v, (east[1] * de + north[1] * dn) * v, (east[2] * de + north[2] * dn) * v]; }
                }
                const c = easyLanding({ pos: s.pos, vel: s.vel, ground: groundVelocity(s.ref, s.jd, s.pos), agl: sf.agl, mu: muOf(s.ref), accel: a, toward }); throttle = c.throttle; attTarget = ((w) => w <= 0 ? aim(c.dir) : w >= 1 ? levelled() : aim(c.dir).slerp(levelled(), w * w * (3 - 2 * w)))(Math.max(0, Math.min(1, (1400 - sf.agl) / 1000))); /* tail first to brake up high, then the nose comes round to level smoothly between 1400 m and 400 m, not in one flip */ cmd = { dir: c.dir, throttle };
                /* moving across town to a clear spot: go over the rooftops in the way, not through them */
                const so = s.ref === 'Earth' && flat ? solids() : null; if (so && flat) { const per = radiusOf('Earth') * Math.PI / 180, kx = per * Math.max(0.05, Math.cos(sf.lat * Math.PI / 180)), de = (flat.lon - sf.lon) * kx, dn = (flat.lat - sf.lat) * per, L = Math.hypot(de, dn); if (L > 12) { let top = 0; for (const d of [0, 25, 50, 90, 140]) { if (d > L + 10) break; const h = so.roofAt(((sf.lat + (dn / L) * d / per) * Math.PI) / 180, ((sf.lon + (de / L) * d / kx) * Math.PI) / 180, 1e5); if (h !== null && h > top) top = h; } if (top && sf.alt < top + 25) { const up = unit(s.pos), gv = groundVelocity(s.ref, s.jd, s.pos), rv: V3 = [s.vel[0] - gv[0], s.vel[1] - gv[1], s.vel[2] - gv[2]], ru = dot(rv, up), tw = toward ?? ([0, 0, 0] as V3), g = muOf(s.ref) / norm(s.pos) ** 2, want = [0, 1, 2].map((i) => up[i] * (g + (10 - ru) * 0.8) + (tw[i]! - (rv[i] - up[i] * ru)) * 0.6) as V3; cmd = { dir: unit(want), throttle: Math.min(1, norm(want) / a) }; throttle = cmd.throttle; attTarget = levelled(); } } } } }
            else if (a > 0 && s.ref !== 'Sun' && lowDown()) { // near a surface: keys ask for a speed, let go and it stops
              const sf = surfaceOf(s)!, up = unit(s.pos), gv = groundVelocity(s.ref, s.jd, s.pos), rel = [s.vel[0] - gv[0], s.vel[1] - gv[1], s.vel[2] - gv[2]] as V3, g = muOf(s.ref) / norm(s.pos) ** 2;
              const f0 = unit(toEcl(nose())), fd = dot(f0, up), flat = unit([f0[0] - up[0] * fd, f0[1] - up[1] * fd, f0[2] - up[2] * fd] as V3), go = keys.has('w') ? 120 : keys.has('s') ? -20 : 0;
              const climb = keys.has(' ') ? 25 : keys.has('Shift') ? -Math.min(25, Math.max(1.2, Math.sqrt(1.6 * Math.max(0, sf.agl)))) : 0;
              /* height first: the push forward is only what is left of the engine after holding (or changing) the height, or asking for speed would sink the ship */ const relU = dot(rel, up), vertAcc = g + (climb - relU) * 0.8, horiz = [0, 1, 2].map((i) => (flat[i] * go - (rel[i] - up[i] * relU)) * 0.8), hm = norm(horiz as V3), avail = Math.sqrt(Math.max(0, (0.95 * a) ** 2 - vertAcc * vertAcc)), hk = hm > avail && hm > 0 ? avail / hm : 1, want = [0, 1, 2].map((i) => up[i] * vertAcc + horiz[i]! * hk) as V3, need = norm(want);
              /* afloat, W and S sail the ship along the water (the boat behaviour in sim/spaceflight) */ const afloat = !!s.landed && s.ref === 'Earth' && isWater('Earth', s.landed.lat, s.landed.lon); if (s.landed && climb <= 0) cmd = afloat && go ? { dir: go > 0 ? flat : [-flat[0], -flat[1], -flat[2]] as V3, throttle: go > 0 ? 0.12 : 0.05 } : { dir: up, throttle: 0 }; else cmd = { dir: unit(want), throttle: Math.min(1, need / a) };
              throttle = 0; attTarget = sf.agl < 500 && new THREE.Vector3(0, 1, 0).applyQuaternion(att).dot(new THREE.Vector3(...C(up))) < 0.995 ? levelled() : null; }
            else { const wd = wantDir(); if (wd && norm(wd) > 0) attTarget = aim(wd); }
            if (limitV > 0 && cmd.throttle > 0) { const d = unit(cmd.dir), th: V3 = [d[0] * cmd.throttle, d[1] * cmd.throttle, d[2] * cmd.throttle], o = speedLimiter(s.vel, th, limitV), om = norm(o); cmd = { dir: om > 1e-9 ? unit(o) : cmd.dir, throttle: Math.min(1, om) }; }
            if (landedAt && !(cmd.throttle > 0) && !(s.ref === 'Earth' && !!s.landed && isWater('Earth', s.landed.lat, s.landed.lon)) /* a boat still rides the swell */) break;
            cmd.up = toEcl(new THREE.Vector3(0, 1, 0).applyQuaternion(att)); /* which way the roof points: a tilted arrival lands on one leg */
            onEvents(stepSpace(s, cmd, h)); remaining -= h; travelDays += h / 86400;
            if (s.ref !== 'Sun') { // skin heating through any atmosphere (Sutton–Graves stagnation flux)
              const alt = norm(s.pos) - radiusOf(s.ref), rho = airDensity(bodyById(s.ref as BodyId), Math.max(0, alt)), flux = skinFlux(rho, norm(s.vel), !!jump); heatNow = flux;
              const next = stepSkin(skin, flux, h, Math.min(0.8, 0.2 * (rosterOf(shipId)?.slots.shield ?? 0))); if (next.hull < skin.hull) sys.hull = Math.max(0, sys.hull - (skin.hull - next.hull)); skin = next;
              const w = skinWarning(skin); if (w !== skinSaid) { skinSaid = w; if (w) say(w === 'burning' ? 'HULL BURNING: slow down or climb' : 'Skin heating'); }
            }
            if (auto && target) { const dg = distanceToGo(s, target); if (target.kind === 'body' && dg < 2000 && norm(relState(target.id, s.ref, s.jd).vel) >= 0 && norm([s.vel[0] - relState(target.id, s.ref, s.jd).vel[0], s.vel[1] - relState(target.id, s.ref, s.jd).vel[1], s.vel[2] - relState(target.id, s.ref, s.jd).vel[2]]) < 5) { auto = false; throttle = 0; warpI = 0; say(`Arrived at ${bodyById(target.id as BodyId).name}`); nextLeg(); } }
          }
        } else if (landedAt) { /* resting with the engines off: still ride the turning ground (stepSpace re-seats a landed ship), or the planet slides away underneath at hundreds of metres a second */ if (s.landed && s.ref !== 'Sun') onEvents(stepSpace(s, { dir: toEcl(nose()), throttle: 0 }, dtR * warp)); else s.jd += (dtR * warp) / 86400; }
        // travel time moves the economy and cools the law's attention
        if (travelDays > 0.04) { try { const g = loadGame(); passTime(g, travelDays); saveGame(g); } catch { /* no save */ } travelDays = 0; }
        // earth hand-back
        if (legacyEarth && s.ref === 'Earth' && !leftForEarth && !jump) { const sf = surfaceOf(s); if (sf && sf.alt < EARTH_HANDOVER_DOWN && sf.vertical < 0 && !crashed) { const e = toEarthFixed(s); carryLanding(landAssist); setHandoff({ kind: 'earth', pos: e.pos, vel: e.vel, jd: s.jd, seat: seatView, fov: camera.fov, ...attEcef() }); leftForEarth = true; onEarthRef.current(); /* keep flying until the Earth scene has drawn */ } }

        // ── draw ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
        const refH = s.ref === 'Sun' ? ([0, 0, 0] as V3) : helioPos(s.ref, s.jd), shipH: V3 = [refH[0] + s.pos[0], refH[1] + s.pos[1], refH[2] + s.pos[2]];
        { const L = shipLen, axial = s.ship.fuelKg > 0 ? (throttle * s.ship.thrustN) / (s.ship.dryKg + s.ship.fuelKg) : 0; crates.list = stepCrates(crates.list, [0, 0, axial], dtR); const mp = massProps([...shipMasses(L, s.ship.dryKg, s.ship.fuelKg), ...cratePoints(crates.list)]); { const sm = sloshMass(s.ship.fuelKg, TORCH_SHIP.fuelKg); const r = stepSlosh(slosh, axial, 3 * bodyW[1], sm, Math.min(dtR, 0.05)); slosh = r.s; sloshTau = r.force * 1.5; } const alpha = 1.3 / (1 + 0.7 * (rship.size ?? 1)); const mt: [number, number, number] = [mp.inertia[0] * alpha, mp.inertia[4] * alpha, mp.inertia[8] * alpha]; const gains = gainsFor(mp.inertia, mt, 1.8 + 0.45 * (rship.size ?? 1));
          standingFrame(tms);
          tracerFrame(dtR); armFrame(dtR);
          lookAhead(dtR);
          honourCheats();
          attackFrame(tms);
          if (settle > 0) { settle -= dtR; wCmd[0] = wCmd[1] = wCmd[2] = 0; attTarget = null; }
          if (warp > 1 && attTarget) { att.copy(attTarget); bodyW[0] = bodyW[1] = bodyW[2] = 0; } else {
            const n = Math.max(1, Math.ceil(dtR / 0.02)), h2 = dtR / n; let bq: PQ = [att.x, att.y, att.z, att.w], b: Body = { q: bq, w: [bodyW[0], bodyW[1], bodyW[2]] };
            for (let i = 0; i < n; i++) { const tau = attTarget ? attitudeTorque(b, [attTarget.x, attTarget.y, attTarget.z, attTarget.w], mp.inertia, gains) : rateTorque(b, [wCmd[0] * 0.9, wCmd[1] * 0.9, wCmd[2] * 0.9], mp.inertia, gains); const x = allocate(rcsMain, mp.com, [0, 0, 0], [tau[0] - sloshTau * 0, tau[1], tau[2]], 24); let act = 0; rcsMain.forEach((t, k) => { spoolTo(t, x[k], h2); act += t.level; }); rcsActive = act / rcsMain.length; const ft = netForceTorque(rcsMain, mp.com); b = stepBody(b, [ft.tau[0] + sloshTau, ft.tau[1], ft.tau[2]], mp.inertia, h2); }
            att.set(b.q[0], b.q[1], b.q[2], b.q[3]); bodyW[0] = b.w[0]; bodyW[1] = b.w[1]; bodyW[2] = b.w[2]; } }
        const sunRel: V3 = [-shipH[0], -shipH[1], -shipH[2]], sunDirT = new THREE.Vector3(...C(unit(sunRel)));
        sunLight.position.copy(sunDirT).multiplyScalar(1000); sunLight.target.position.set(0, 0, 0);
        { /* Juno keeps an eye on things once a second, and the Martian dust storms dim the Sun */
          flightClock += dtR; const sfm = s.ref !== 'Sun' ? surfaceOf(s) : null;
          if (tms - memAt > 1000 && !crashed && walkOut.mode === 'none') { memAt = tms; const rel = sfm ? (() => { const gv = groundVelocity(s.ref, s.jd, s.pos), r: V3 = [s.vel[0] - gv[0], s.vel[1] - gv[1], s.vel[2] - gv[2]], up = unit(s.pos), d = -dot(r, up); return { down: d, side: Math.hypot(r[0] + up[0] * d, r[1] + up[1] * d, r[2] + up[2] * d) }; })() : { down: 0, side: 0 };
            const w = juMem.warn(mem, { t: tms / 1000, fuel: s.ship.fuelKg / Math.max(1, fuelCap), hull: sys.hull, agl: sfm ? sfm.agl : 1e9, down: rel.down, drift: rel.side, speed: norm(s.vel), landed: !!s.landed, gearDown: true, inAtmosphere: false, overheated: sys.overheated }); if (w) say(w); }
          if (s.ref === 'Mars') { const st = stormOn(s.jd); sunLight.intensity = 2.3 * sunThrough(st.strength); if (st.strength > 0.3 && !dustSaid) { dustSaid = true; say(st.global ? 'A global dust storm is blanketing Mars' : 'A dust storm is passing over Mars'); } if (st.strength < 0.1) dustSaid = false; } }
        { const ecl = s.ref === 'Sun' ? 0 : eclipseFraction([-s.pos[0], -s.pos[1], -s.pos[2]], radiusOf(s.ref), unit(sunRel), Math.max(1e9, norm(sunRel))), inSh = ecl > 0.98; /* the planet's shadow: the Sun goes out and the light with it */
          sunLight.intensity = (s.ref === 'Mars' ? sunLight.intensity : 2.3) * (1 - 0.97 * ecl); if (inSh !== wasEclipsed && (norm(s.pos) - radiusOf(s.ref)) > 80_000) say(inSh ? `Entering ${s.ref}'s shadow` : 'Sunrise'); wasEclipsed = inSh; }
        const sp2 = placeFar(sunRel, 2e8); sunMesh.position.set(...C(sp2.pos)); sunMesh.scale.setScalar(Math.max(6.957e8 * sp2.k, norm(sp2.pos) * 0.0016)); glow.position.copy(sunMesh.position); glow.scale.setScalar(Math.max(sunMesh.scale.x * 6, norm(sp2.pos) * 0.04));
        const inv = new THREE.Matrix4().copy(camera.matrixWorldInverse), sunV = sunDirT.clone().transformDirection(inv);
        let rulingAgl = Infinity;
        for (const b of BODIES) {
          const o = objs.get(b.id)!, R = b.radiusKm * 1000, relPos: V3 = b.id === s.ref ? [-s.pos[0], -s.pos[1], -s.pos[2]] : ((): V3 => { const h = helioPos(b.id, s.jd); return [h[0] - shipH[0], h[1] - shipH[1], h[2] - shipH[2]]; })();
          const pl = placeFar(relPos), d = norm(pl.pos), r = Math.max(R * pl.k, d * 0.0009);
          o.mesh.position.set(...C(pl.pos)); o.mesh.visible = true;
          { const lv = lodFor(r, d, lodOf.get(b.id) ?? -1, lodBias(perfStage())); if (lv !== lodOf.get(b.id)) { lodOf.set(b.id, lv); o.mesh.geometry = sphereLod(lv); } }
          if (d < 4e9 && !o.textured && b.landable) { (o.mesh.material as import('three').MeshStandardMaterial).map = texFor(b.id); (o.mesh.material as import('three').MeshStandardMaterial).color.set(0xffffff); (o.mesh.material as import('three').MeshStandardMaterial).needsUpdate = true; o.textured = true; }
          else if (d < 4e9 && !o.textured && !b.landable) { (o.mesh.material as import('three').MeshStandardMaterial).map = texFor(b.id); (o.mesh.material as import('three').MeshStandardMaterial).color.set(0xffffff); (o.mesh.material as import('three').MeshStandardMaterial).needsUpdate = true; o.textured = true; }
          const sunk = b.id === s.ref ? 0.9996 : 1; o.mesh.scale.setScalar(r * sunk);
          if (d < 2e10 || b.id === s.ref) o.mesh.quaternion.setFromRotationMatrix(basis(bodyFrame(b.id, s.jd)));
          if (b.id === 'Earth') { if (!earthFx.group.parent) o.mesh.add(earthFx.group); earthFx.group.visible = d < 2e9 && (lodOf.get('Earth') ?? 0) <= 2; earthFx.update(tms / 1000, sunMesh.position.clone().sub(o.mesh.position)); }
          if (o.atm) { const H = Math.max(b.scaleHeightKm, 8) * 1000; o.atm.position.copy(o.mesh.position); o.atm.scale.setScalar(r + H * 13 * pl.k); o.atm.visible = d < 4e9 && (lodOf.get(b.id) ?? 0) <= 3 && LOD_DETAIL[lodOf.get(b.id) ?? 0]! > 0; const u = (o.atm.material as import('three').ShaderMaterial).uniforms.sunV.value as import('three').Vector3; u.copy(sunV); { /* one continuous glow: the limb shell fades in between 30 and 120 km as the Earth's own sky thins out, so there is no switch of atmosphere on the way up */ const base = o.atm.userData.base as import('three').Color | undefined; if (base) { const f = b.id === 'Earth' && b.id === s.ref && sf0 ? Math.min(1, Math.max(0, (sf0.agl - 30_000) / 90_000)) : 1; (o.atm.material as import('three').ShaderMaterial).uniforms.col.value.copy(base).multiplyScalar(f); } } }
          if (b.id === s.ref) rulingAgl = sf0 ? sf0.agl : Infinity;
        }
        // terrain patch under the ship
        const sf = s.ref === 'Sun' ? null : surfaceOf(s), refB = s.ref === 'Sun' ? null : bodyById(s.ref as BodyId);
        // the near-ground patch only near the ground: from high up the globe itself looks better
        if (sf && refB && refB.landable && sf.agl < refB.radiusKm * 120 && !(s.ref === 'Earth' && !legacyEarth)) { /* on Earth the real tiles are the ground: the grey rock patch of the airless worlds would only show while they load */
          const Rm = refB.radiusKm * 1000, h = Math.max(sf.agl, 0), half = Math.min(Rm * 0.6, Math.max(150_000, h * 6)), near = Math.max(3, h / 45), at = walkOut.centre ?? sf, need = !patch || patch.id !== s.ref || patch.near > near * 1.7 || patch.near < near / 1.7 || Math.hypot((at.lat - patch.lat) * Math.PI / 180 * Rm, (at.lon - patch.lon) * Math.PI / 180 * Rm * Math.cos(at.lat * Math.PI / 180)) > Math.max(60, h * 0.5);
          if (need && tms - patchAt > 250) {
            patchAt = tms; patchN = h < 8_000 || walkOut.mode !== 'none' ? 101 : h < 40_000 ? 85 : h < 150_000 ? 65 : h < 600_000 ? 47 : 33; const tp = terrainPatch(s.ref as BodyId, at.lat, at.lon, half, patchN, 0.0004, near);
            const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(tp.pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(tp.uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(tp.col, 3)); g.setAttribute('uv1', new THREE.BufferAttribute(tp.uv1, 2)); g.setIndex(new THREE.BufferAttribute(tp.idx, 1)); g.computeVertexNormals();
            if (patch) { scene.remove(patch.mesh); patch.mesh.geometry.dispose(); }
            patchMat.map = texFor(s.ref as BodyId); { const dk = s.ref === 'Mars' || s.ref === 'Mercury' || s.ref === 'Earth' ? 'rock' : 'regolith', own = grainFor(dk); patchMat.normalMap = own.normal; patchMat.roughnessMap = own.rough; /* close-up grain goes by metres (uv1): stretched over the whole globe the numbers were too coarse and it speckled */ patchMat.normalScale.set(0.8, 0.8); } patchMat.needsUpdate = true; const mesh = new THREE.Mesh(g, patchMat); mesh.frustumCulled = false; scene.add(mesh); patch = { mesh, id: s.ref as BodyId, lat: at.lat, lon: at.lon, half, near };
            (patch as unknown as { tp: typeof tp }).tp = tp;
          }
          if (patch) { /* the plain globe stays under the lowest ground drawn, or it would cover you in a basin */
            const low = (patch as unknown as { tp: ReturnType<typeof terrainPatch> }).tp.floor, here = objs.get(s.ref as BodyId), Rm = radiusOf(s.ref);
            if (here && patch.id === s.ref) here.mesh.scale.multiplyScalar((Rm + Math.min(low, 0) - Rm * 0.0004) / (Rm * 0.9996));
          }
          if (patch) {
            const tp = (patch as unknown as { tp: ReturnType<typeof terrainPatch> }).tp, M = bodyFrame(s.ref as BodyId, s.jd), mv = (v: V3): V3 => [M[0] * v[0] + M[1] * v[1] + M[2] * v[2], M[3] * v[0] + M[4] * v[1] + M[5] * v[2], M[6] * v[0] + M[7] * v[1] + M[8] * v[2]];
            walkOut.ground(s, { mesh: patch.mesh, tp, half: patch.half, n: patchN });
            const R = radiusOf(s.ref) - foot + walkOut.shift, c = mv([tp.up[0] * (R + tp.centreHeight), tp.up[1] * (R + tp.centreHeight), tp.up[2] * (R + tp.centreHeight)]);
            patch.mesh.position.set(...C([c[0] - s.pos[0], c[1] - s.pos[1], c[2] - s.pos[2]]));
            patch.mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(...C(mv(tp.east))), new THREE.Vector3(...C(mv(tp.north))), new THREE.Vector3(...C(mv(tp.up))))); patch.mesh.visible = true;
          }
        } else if (patch) patch.mesh.visible = false;
        /* above 1 km the ground is the picture itself (the Blue Marble map); the procedural close-up grain fades in over the last 700 m down */
        if (patch && sf) { const k = Math.min(1, Math.max(0, (1000 - sf.agl) / 700)) * 0.8; if (patchMat.normalScale.x !== k) patchMat.normalScale.set(k, k); }
        // haze: the ground and what stands on it fade with distance as they would to a person; nothing in space does
        {
          const air = refB && sf && !jump ? refB.id : '', wx = s.ref === 'Earth' ? earthLayer?.weather : null, high = sf ? Math.max(0, sf.agl) : 0;
          haze.density = air ? hazeDensity(air, high, wx ?? {}) : 0;
          if (haze.density > 0) {
            const lit = s.ref === 'Earth' && earthLayer ? earthLayer.lighting.fogColor : null, day = sf ? Math.min(1, Math.max(0, (dot(unit(s.pos), unit(sunRel)) + 0.1) * 3)) : 0;
            if (lit) haze.color.setRGB(lit[0], lit[1], lit[2]); else haze.color.setRGB(refB!.sky[0] * day, refB!.sky[1] * day, refB!.sky[2] * day);
          }
          if (tms - hazeAt > 500) { hazeAt = tms; hazeOnly(scene, [earthLayer?.root, bodyLayer?.root, patch?.mesh, objs.get(s.ref as BodyId)?.mesh]); }
        }
        // sky inside an atmosphere
        let skyF = 0; if (refB && sf) { const rho = airDensity(refB, Math.max(0, sf.alt)), rho0 = airDensity(refB, 0); skyF = rho0 > 0 ? Math.min(1, rho / rho0 * 3) : 0; }
        const dayF = sf ? Math.min(1, Math.max(0, (dot(unit(s.pos), unit(sunRel)) + 0.1) * 3)) : 0, skyC = refB ? refB.sky : [0, 0, 0];
        renderer.setClearColor(new THREE.Color(skyC[0] * skyF * dayF, skyC[1] * skyF * dayF, skyC[2] * skyF * dayF), 1); starMat.opacity = 1 - Math.min(1, Math.max(skyF * dayF * 1.4, refB && refB.pressurePa > 1.2e5 ? skyF : 0)); // thick air hides the stars by night too
        // ship + camera
        if (s.landed && !jump && !crashed && walkOut.mode === 'none' && s.ref !== 'Sun') att.slerp(levelled(), 1 - Math.exp(-dtR * 3)); /* resting on its feet: roof up, so the view is never rolled sideways */
        { const dtb = Math.min(dtR, 0.05); bump.v += (-70 * bump.y - 7 * bump.v) * dtb; bump.y = Math.max(-0.5, Math.min(0.3, bump.y + bump.v * dtb)); if (Math.abs(bump.y) < 1e-4 && Math.abs(bump.v) < 1e-3) { bump.y = 0; bump.v = 0; } shipGroup.position.set(0, bump.y, 0).applyQuaternion(att); }
        shipGroup.quaternion.copy(att); const thr = (driving ? driveThrust : throttle) * (s.ship.fuelKg > 0 ? 1 : 0);
        /* what the engines are doing, as the Earth scene worked it out: hovering they point down and lift (at least a third power), driving they swing aft; landed they idle; yaw and roll split the pods in the model */
        const engines = (() => { const hovering = !s.landed && !driving && lowDown(), hover = s.landed || crashed ? 0 : hovering ? Math.min(1, Math.max(0.35, 0.45 + (keys.has(' ') ? 0.4 : keys.has('Shift') ? -0.15 : 0))) : 0, main = s.ship.fuelKg <= 0 || crashed ? 0 : hovering ? (keys.has('w') ? 0.6 : 0) : thr, tilt = hover > 0 || main > 0 ? Math.atan2(main, hover) : sf && sf.alt < 600 ? 0 : Math.PI / 2; return { hover, main, tilt }; })(); if (shipModel && !jets) jets = shipModel.nozzles.map((n) => { const p = createPlume(THREE, n.r); n.anchor.add(p.group); return { p, kind: n.kind }; }); { const rho = s.ref === 'Sun' ? 0 : airDensity(bodyById(s.ref as BodyId), Math.max(0, norm(s.pos) - radiusOf(s.ref))), lift = engines.hover; for (const j of jets ?? []) j.p.update(j.kind === 'main' ? engines.main : j.kind === 'lift' ? lift : Math.max(engines.main, lift), rho, tms / 1000); }
        if (shipModel && dtR > 0) {
          dAtt.copy(lastAtt).invert().multiply(att); lastAtt.copy(att); const rate = 2 / Math.max(1e-3, dtR), near = sf ? (gearIsDown = gearDown(gearIsDown, { agl: sf.agl, speed: sf.speed, climb: sf.vertical, landed: !!s.landed })) : false;
          shipModel.update(Math.min(dtR, 0.1), { gear: jump?.phase === 'approach' ? approachPose(jump.t / approachTo(radiusOf(jump.dest.body)).seconds).gear : near ? 1 : 0, throttle: engines.main, lift: engines.hover, pitch: clamp1(-dAtt.x * rate), yaw: clamp1(-dAtt.y * rate), roll: clamp1(-dAtt.z * rate), radiator: !near && skyF < 0.05 ? 1 : 0, vtol: engines.tilt });
        }
        /* a camera that follows: late into turns, level through banks, back and wide at speed, behind you again when the mouse rests */
        const followed = chase.update(dtR, att, s.ref === 'Sun' ? null : new THREE.Vector3(...C(unit(s.pos))), sf && sf.alt < 30_000 ? 0.75 : 0, sf ? sf.speed : 0, { yaw: camYaw, pitch: camPitch }); camYaw = followed.yaw; camPitch = followed.pitch;
        const vj: { phase: string; t: number; duration: number } | null = jump ?? (clipJp ? { phase: clipJp.phase, t: clipJp.t, duration: clipJp.d } : null); /* the drive as the picture sees it: live, or from a recording */
        if (drv?.cam) { followed.yaw = camYaw = drv.cam.yaw; followed.pitch = camPitch = drv.cam.pitch; followed.dist = (drv.cam.dist * 46) / Math.max(1, camDist); } cd.live = { t: 0, yaw: camYaw, pitch: camPitch, dist: (camDist * followed.dist) / 46, fov: 0 };
        const back = new THREE.Vector3(Math.sin(camYaw) * Math.cos(camPitch), Math.sin(camPitch), -Math.cos(camYaw) * Math.cos(camPitch)).multiplyScalar(camDist * followed.dist).applyQuaternion(followed.q);
        const seated = seatView && !!shipModel && walkOut.mode === 'none';
        shipModel?.setFirstPerson(seated, 1 / lampLevel(tms / 1000, hurtLevel(sys.engineDamage, sys.hull))); if (seated) plume.visible = false;
        if (cabin3 && (walkOut.mode !== 'none' || crashed || jump || !seated)) sit();
        if (ops.inHall && (walkOut.mode !== 'none' || crashed || jump)) toSeat();
        if (ops.inHall) { const has = (...k: string[]) => (k.some((x) => cabinKeys.has(x)) ? 1 : 0), yaw = Math.PI + look.lookYaw; shipModel?.setFirstPerson(false); plume.visible = false; const you = ops.walk(yaw, has('w', 'arrowup') - has('s', 'arrowdown'), has('d', 'arrowright') - has('a', 'arrowleft'), dtR), off = ops.place(C(unit(s.pos))); camera.position.set(off[0] + you.x, off[1], off[2] + you.z); camera.quaternion.setFromEuler(new THREE.Euler(-look.lookPitch, Math.PI + yaw, 0, 'YXZ')); }
        else if (seated && cabin3) { const has = (...k: string[]) => (k.some((x) => cabinKeys.has(x)) ? 1 : 0), yaw = look.lookYaw; cabinAt = cabinStep(cabinAt, yaw, has('w', 'arrowup') - has('s', 'arrowdown'), has('d', 'arrowright') - has('a', 'arrowleft'), dtR, cabinSpec);
          const base = new THREE.Vector3(...shipModel!.eye); cabin3.position.copy(base).applyQuaternion(att); cabin3.quaternion.copy(att);
          camera.position.set(base.x + cabinAt.x, base.y + cabinSpec.eye, base.z + cabinAt.z).applyQuaternion(att); camera.quaternion.copy(att).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-look.lookPitch, Math.PI + yaw, 0, 'YXZ'))); }
        else if (seated) { camera.position.set(...shipModel!.eye).applyQuaternion(att); camera.quaternion.copy(att).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-look.lookPitch, Math.PI - look.lookYaw, 0, 'YXZ'))); }
        else { camera.position.copy(back); camera.up.set(0, 1, 0).applyQuaternion(followed.q); camera.lookAt(0, 0, 0); }
        arrivedT += dtR; const env = jumpEnvelope(vj ? (vj.phase === 'spool' ? 'spool' : vj.phase === 'jump' ? 'jump' : 'none') : arrivedT < 3 ? 'arrived' : 'none', vj ? vj.t : arrivedT, vj?.duration ?? 0); jumpFlash.set(env.flash, vj?.phase === 'jump' || arrivedT < 3 ? 0xcfeaff : 0x9fe8ff);
        const fovWant = env.fov + (drv?.cam && drv.cam.fov > 0 ? drv.cam.fov : photoRef.current.on && photoRef.current.fov > 0 ? photoRef.current.fov : vj?.phase === 'jump' ? 76 : seated ? 78 * look.lens : walkOut.mode !== 'none' ? 55 * look.lens : 55 + followed.fov) + (seated && !jump && !depart && !photoRef.current.on ? streakS * 26 + engines.main * 5 : 0); /* the view stretches with speed and the kick of the engines */
        { const wx = s.ref === 'Earth' && !s.landed && !jump ? earthLayer?.weather : null, swx = wx ? surfaceOf(s) : null; /* the wind shoves a ship that is flying low */
          if (wx && swx && swx.agl < 8000 && swx.agl > 3) { const up = unit(s.pos), M = bodyFrame('Earth', s.jd), pole: V3 = [M[2]!, M[5]!, M[8]!], east = unit([pole[1] * up[2] - pole[2] * up[1], pole[2] * up[0] - pole[0] * up[2], pole[0] * up[1] - pole[1] * up[0]] as V3), north: V3 = [up[1] * east[2] - up[2] * east[1], up[2] * east[0] - up[0] * east[2], up[0] * east[1] - up[1] * east[0]], k = windAtHeight(swx.agl), [ae, an] = windAccel(airDensity(bodyById('Earth'), Math.max(0, swx.alt)), [wx.wind[0] * k, wx.wind[1] * k], shipMass(s.ship), 40 * (1 + (rship.size ?? 1) * 0.6), gustAt(tms / 1000) * Math.min(1, (wx.rain + wx.snow + wx.fog) + (wx.kind === 'storm' ? 1 : 0)));
            s.vel = [s.vel[0] + (east[0] * ae + north[0] * an) * dtR, s.vel[1] + (east[1] * ae + north[1] * an) * dtR, s.vel[2] + (east[2] * ae + north[2] * an) * dtR]; } }
        { const sh = s.ref === 'Earth' && !jump ? showerOn(dayOfYear(s.jd)) : null, dark = s.ref === 'Earth' ? Math.max(0, Math.min(1, -dot(unit(s.pos), unit([-shipH[0], -shipH[1], -shipH[2]] as V3)) * 4)) : 0, cloud = earthLayer?.weather?.cover ?? 0;
          if (sh && meteorAnn !== sh.shower.name && dark > 0.5) { meteorAnn = sh.shower.name; say(`Meteor shower tonight: ${sh.shower.name}`); } if (!sh) meteorAnn = '';
          if (sh && meteorPool.length < 24 && Math.random() < spawnRate(sh.shower.rate * 6, sh.strength, dark, cloud) * dtR) meteorPool.push(newStreak(Math.random(), Math.random(), Math.random(), Math.random()));
          for (let i = meteorPool.length - 1; i >= 0; i--) { const m = meteorPool[i]!; m.age += dtR; if (m.age > m.life) meteorPool.splice(i, 1); }
          meteorLines.visible = meteorPool.length > 0; if (meteorLines.visible) { meteorLines.position.copy(camera.position); const up = new THREE.Vector3(...C(unit(s.pos))), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), up); meteorLines.quaternion.copy(q);
            meteorPool.forEach((m, i) => { const a = m.age / m.life, h = 0.12; meteorPos.set([m.x + m.dx * a, m.y + m.dy * a, m.z + m.dz * a, m.x + m.dx * (a - h), m.y + m.dy * (a - h), m.z + m.dz * (a - h)], i * 6); }); meteorGeo.setDrawRange(0, meteorPool.length * 2); meteorGeo.attributes['position']!.needsUpdate = true; } }
        { heatSm += (entryIntensity(heatNow) - heatSm) * (1 - Math.exp(-dtR * 3)); heatNow = 0; const gv2 = s.ref === 'Sun' ? ([0, 0, 0] as V3) : groundVelocity(s.ref, s.jd, s.pos), rv2: V3 = [s.vel[0] - gv2[0], s.vel[1] - gv2[1], s.vel[2] - gv2[2]];
          entryGlow.update(tms / 1000, heatSm, new THREE.Vector3(...C(unit(norm(rv2) > 1 ? rv2 : toEcl(nose())))), shipLen); heatFlash.set(seated && !crashed ? heatSm * (0.1 + 0.04 * Math.sin(tms * 0.04)) : 0, 0xff8a3c); roar.set(heatSm, sfx());
          const bo = blackout(heatSm); if (bo !== blackedOut) { blackedOut = bo; say(bo ? 'Plasma blackout: no radio until the heat eases' : 'Signal restored'); } }
        if (seated && bump.y !== 0 && walkOut.mode === 'none') camera.position.add(new THREE.Vector3(0, bump.y * 0.6, 0).applyQuaternion(att)); /* the cabin dips with the hull */
        { /* the cabin on its mounts: pushed into the seat by thrust, shaken by dense fast air, humming with the engines */
          const dv = norm([s.vel[0] - lastVelFx[0], s.vel[1] - lastVelFx[1], s.vel[2] - lastVelFx[2]] as V3) / Math.max(1e-3, dtR), still = jump || crashed || warp > 1 || dv > 160 || s.ref === 'Sun';
          const acc = still ? ([0, 0, 0] as V3) : properAccel(s.vel, lastVelFx, dtR, s.pos, muOf(s.ref)); lastVelFx = [s.vel[0], s.vel[1], s.vel[2]];
          const al = new THREE.Vector3(...C(acc)).applyQuaternion(att.clone().invert()), rhoB = sf && refB ? airDensity(refB, Math.max(0, sf.agl)) : 0, relV = sf ? sf.speed : 0;
          const pose = cabinFx.step(dtR, [al.x, al.y, al.z], jump ? 0 : buffet(rhoB, relV), jump || depart ? 0 : Math.min(1, engines.main * 1.5));
          if (seated && walkOut.mode === 'none' && !ops.inHall && !resolveReducedMotion(heard.reducedMotion)) { camera.position.add(new THREE.Vector3(pose.off[0], pose.off[1], pose.off[2]).applyQuaternion(att)); camera.rotateX(pose.pitch); camera.rotateY(pose.yaw); camera.rotateZ(pose.roll); }
        }
        const engShake = seated && !jump && !depart && !resolveReducedMotion(heard.reducedMotion) ? engines.main * engines.main * 0.0016 : 0, shakeAll = env.shake + engShake; if (shakeAll > 0.0005) { camera.rotateX((Math.random() - 0.5) * shakeAll); camera.rotateY((Math.random() - 0.5) * shakeAll); }
        if (Math.abs(camera.fov - fovWant) > 0.01) { camera.fov += (fovWant - camera.fov) * Math.min(1, dtR * 8); camera.updateProjectionMatrix(); }
        camera.updateMatrixWorld(); camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
        { const outside = walkOut.update(dtR, s, walkKeys, att, camera, patch ? { mesh: patch.mesh, tp: (patch as unknown as { tp: ReturnType<typeof terrainPatch> }).tp, half: patch.half, n: patchN } : null, foot, !sf || dot(unit(s.pos), unit(sunRel)) > -0.05, heard.audioMuted || pausedRef.current ? 0 : heard.audioVolume);
          const near = outside ? 0.1 : seated ? 0.05 : 0.5; if (camera.near !== near) { camera.near = near; camera.updateProjectionMatrix(); }
          if (outside) { camera.updateMatrixWorld(); camera.matrixWorldInverse.copy(camera.matrixWorld).invert(); } }
        cone.update(0, 0); if (sf && s.ref !== 'Sun' && refB) { const calm = resolveReducedMotion(loadFlightSettings().reducedMotion); const rho = airDensity(refB, Math.max(0, sf.agl)), vr = sf.speed; cone.update(0, 0); if (rho > 0.05 && vr > 40) { const nz = unit(toEcl(nose())), gv = groundVelocity(s.ref, s.jd, s.pos), rv = unit([s.vel[0] - gv[0], s.vel[1] - gv[1], s.vel[2] - gv[2]] as V3), al = Math.acos(Math.max(-1, Math.min(1, dot(nz, rv)))), sx = sonic(vr / 340, vr / 340, rho, al, vr); if (sx.cone > 0.02) { cone.update(sx.cone, tms / 1000); cone.mesh.quaternion.copy(att); cone.mesh.position.set(0, 0, -shipLen * 0.08).applyQuaternion(att); } if (sx.buffet > 0 && !calm) { camera.position.x += (Math.random() - 0.5) * sx.buffet * 0.25; camera.position.y += (Math.random() - 0.5) * sx.buffet * 0.25; } } }
        if (sf && refB && refB.landable && sf.agl < 50_000) { /* the camera never goes below the ground, whatever the view, the walk or a slope */ const Mx = bodyFrame(s.ref as BodyId, s.jd), cp = camera.position, p: V3 = [s.pos[0] + cp.x, s.pos[1] - cp.z, s.pos[2] + cp.y], e: V3 = [Mx[0] * p[0] + Mx[3] * p[1] + Mx[6] * p[2], Mx[1] * p[0] + Mx[4] * p[1] + Mx[7] * p[2], Mx[2] * p[0] + Mx[5] * p[1] + Mx[8] * p[2]], r = norm(e), lat = (Math.asin(Math.max(-1, Math.min(1, e[2] / r))) * 180) / Math.PI, lon = (Math.atan2(e[1], e[0]) * 180) / Math.PI, floor = radiusOf(s.ref) + heightAt(s.ref as BodyId, lat, lon) - foot + 1.2; if (r < floor) { const u = C(unit(p)), d = floor - r; camera.position.x += u[0] * d; camera.position.y += u[1] * d; camera.position.z += u[2] * d; camera.updateMatrixWorld(); camera.matrixWorldInverse.copy(camera.matrixWorld).invert(); } }
        { const foot = lifeOn() || walkOut.mode !== 'none', h = heldRef.current; if (hand || (foot && (h === 'torch' || h === 'lantern'))) { const hl = ensureHand(); if (foot && h === 'torch') { hl.intensity = 260; hl.angle = 0.42; hl.penumbra = 0.55; hl.distance = 90; } else if (foot && h === 'lantern') { hl.intensity = 34; hl.angle = 1.35; hl.penumbra = 1; hl.distance = 40; } else hl.intensity = 0; } const on = shipLightsOn && !exploded; for (const l of lampSpots) l.intensity = on ? (l.userData.full as number) : 0; for (const g of lampGlow) g.visible = on && shipGroup.visible; }
        stars.position.set(0, 0, 0); (stars.geometry as import('three').BufferGeometry).boundingSphere = null; stars.position.copy(camera.position);
        const vRel = s.landed || s.ref === 'Sun' ? 0 : sf ? sf.speed : norm(s.vel), low = s.landed ? 0 : sf && sf.agl < 30_000 ? Math.min(0.55, Math.max(0, vRel - 80) / 1800) : Math.min(0.35, Math.max(0, vRel - 120) / 2500); /* speed you can see: streaks rush past from about 80 m/s in the air and 120 m/s up in space */
        { const goal = vj?.phase === 'jump' ? Math.min(1, Math.min(vj.t, vj.duration - vj.t) / 0.8) : vj?.phase === 'spool' ? 0.08 * vj.t / SPOOL_S : low; /* the streaks ease in fast and die away slowly, so dropping out reads as slowing down, not a cut */ streakS += (goal - streakS) * (1 - Math.exp(-dtR * (goal > streakS ? 6 : 1.8))); if (jump || streakS < 0.05) streakDir.set(...C(unit(norm(s.vel) > 1 ? s.vel : toEcl(nose())))); streaks.update(dtR, camera.position, streakDir, streakS); }
        { /* every other landable world: the same tiles as the Earth, built while still far up, one world at a time (the geodesy is shared) */
          const want = s.ref !== 'Sun' && s.ref !== 'Earth' && !!sf && !!refB && refB.landable && sf.agl < refB.radiusKm * 1000 * 0.25 ? (s.ref as BodyId) : null;
          if (bodyLayer && bodyLayer.id !== want && !(s.ref === bodyLayer.id)) { scene.remove(bodyLayer.root); bodyLayer.dispose(); bodyLayer = null; }
          if (want && !bodyLayer && !bodyLayerLoading) { bodyLayerLoading = true; if (earthLayer && !earthLayer.life) { scene.remove(earthLayer.root); earthLayer.dispose(); earthLayer = null; earthLayerLoading = false; } void import('@/lib/fly/space/bodyLayer').then(({ BodyLayer }) => { bodyLayerLoading = false; if (dead || s.ref !== want) return; bodyLayer = new BodyLayer(want, perfStage() >= 1); scene.add(bodyLayer.root); }).catch((e) => { bodyLayerLoading = false; console.error('tile layer for ' + want, e); ((window as unknown as { __errs?: string[] }).__errs ??= []).push(String(e?.stack ?? e).slice(0, 600)); }); }
          if (bodyLayer && want === bodyLayer.id) {
            const M = bodyFrame(want, s.jd), u0 = unit(s.pos), eo = objs.get(want), toFixed = (p: V3): V3 => [M[0] * p[0] + M[3] * p[1] + M[6] * p[2], M[1] * p[0] + M[4] * p[1] + M[7] * p[2], M[2] * p[0] + M[5] * p[1] + M[8] * p[2]];
            bodyLayer.update({ M: [...M], shipI: [s.pos[0] + u0[0] * foot, s.pos[1] + u0[1] * foot, s.pos[2] + u0[2] * foot], shipFixed: toFixed(s.pos), C, camera, viewportHeight: renderer.domElement.height, t: tms });
            if (bodyLayer.stats.displayed > 3 && bodyLayer.stats.underfootReady) { if (eo) eo.mesh.visible = false; if (patch) patch.mesh.visible = false; }
          } else if (bodyLayer) bodyLayer.hide();
        }
        { /* the Earth's tiles, cities, sky and clouds hang from the ship in this same scene: no scene switch on the way up or down */
          const nearEarth = s.ref === 'Earth' && !legacyEarth && !!sf && sf.agl < 250_000;
          if (s.ref === 'Earth' && !legacyEarth && !!sf && sf.agl < 900_000 && !earthLayer && !earthLayerLoading) { /* built on the way down, long before it is drawn, so its set-up never lands in the frame that first needs it */ earthLayerLoading = true; void import('@/lib/fly/space/earthLayer').then(({ EarthLayer }) => { if (dead) return; earthLayer = new EarthLayer({ low: perfStage() >= 2, thin: perfStage() >= 1 }); scene.add(earthLayer.root); }); }
          if (earthLayer) {
            if (nearEarth) {
              const M = bodyFrame('Earth', s.jd), eo = objs.get('Earth');
              const shipE: V3 = [M[0] * s.pos[0] + M[3] * s.pos[1] + M[6] * s.pos[2], M[1] * s.pos[0] + M[4] * s.pos[1] + M[7] * s.pos[2], M[2] * s.pos[0] + M[5] * s.pos[1] + M[8] * s.pos[2]];
              earthLayer.update({ M: [...M], shipI: ((u0) => [s.pos[0] + u0[0] * foot, s.pos[1] + u0[1] * foot, s.pos[2] + u0[2] * foot] as V3)(unit(s.pos)), /* the ship's feet hang `foot` metres below its origin, which stands on the ground: draw the ground that much lower so the landing gear stands ON it, as the patch ground of the other worlds always did */ shipEcef: [M[0] * s.pos[0] + M[3] * s.pos[1] + M[6] * s.pos[2], M[1] * s.pos[0] + M[4] * s.pos[1] + M[7] * s.pos[2], M[2] * s.pos[0] + M[5] * s.pos[1] + M[8] * s.pos[2]], C, camera, jd: s.jd, agl: Math.max(0, sf!.agl), viewportHeight: renderer.domElement.height, t: tms });
              if (sf!.agl < 600 && !s.landed && !crashed) { /* the city is solid: push the ship out of a building, cancel what drove it in, and a hard hit is a bounce or a crash */
                const ecef = ((): V3 => [M[0] * s.pos[0] + M[3] * s.pos[1] + M[6] * s.pos[2], M[1] * s.pos[0] + M[4] * s.pos[1] + M[7] * s.pos[2], M[2] * s.pos[0] + M[5] * s.pos[1] + M[8] * s.pos[2]])(), hit = earthLayer.hit(ecef, 7);
                if (hit && !(hit.roof && sf!.vertical > -14)) { /* a flat roof is ground, handled by the contact physics, not a wall */
                  const toI = (v: V3): V3 => [M[0] * v[0] + M[1] * v[1] + M[2] * v[2], M[3] * v[0] + M[4] * v[1] + M[5] * v[2], M[6] * v[0] + M[7] * v[1] + M[8] * v[2]], nI = toI(hit.normal), pI = toI(hit.push), gv = groundVelocity('Earth', s.jd, s.pos), rel: V3 = [s.vel[0] - gv[0], s.vel[1] - gv[1], s.vel[2] - gv[2]], vn = dot(rel, nI);
                  s.pos = [s.pos[0] + pI[0], s.pos[1] + pI[1], s.pos[2] + pI[2]];
                  if (vn < 0) { s.vel = [s.vel[0] - nI[0] * vn * 1.25, s.vel[1] - nI[1] * vn * 1.25, s.vel[2] - nI[2] * vn * 1.25]; if (-vn >= 14) onEvents([{ type: 'crash', speed: -vn, cause: 'ground' }]); else if (-vn >= 3) onEvents([{ type: 'bounce', speed: -vn, damage: Math.min(0.5, 0.01 * -vn), why: hit.roof ? 'roof strike' : 'building strike' }]); }
                }
              }
              { /* every launch hub has the Launch Hall: it streams in as you come near, and a landing beside one takes you into it (a saved game that resumes parked is left alone: only a fresh touchdown counts) */
                const nh = sf && s.ref === 'Earth' ? nearestHub(sf.lat, sf.lon) : null;
                if (nh && nh.km < 10 && hallHub !== nh.hub.id && !vaultPending && (!earthLayer.life || earthLayer.life.stage === 'fly')) { hallHub = nh.hub.id; const hubLife = earthLayer.life ?? earthLayer.startLife({ shipId: loadGame().hangar.selected ?? 'kestrel', onView: (v) => setLifeView(v), onScreen: (tab) => setPanel(tab), say: (tx) => { setLifeNote(tx); window.clearTimeout(noteTimer); noteTimer = window.setTimeout(() => setLifeNote(''), 4000); } }); lifeAct.current = () => hubLife.interact(earthLayer!.localCam); lifeStarted = true; hubLife.setHome(nh.hub.lat, nh.hub.lon, nh.hub.heading); }
                if (s.landed && !hubWasLanded && nh && nh.km < 1.5 && !vaultPending) say('Launch Hall pad: press O to get out. Step off the elevator and the ship goes down to storage');
                hubWasLanded = !!s.landed;
              }
              if (vaultPending && lifeStarted && earthLayer.life && earthLayer.stats.underfootReady && s.landed) { vaultPending = false; earthLayer.life.startInVault(s.landed.lat, s.landed.lon, hubHeading(s.landed.lat, s.landed.lon)); lifeKeys.clear(); throttle = 0; } /* back home by jump: into the hall */
              if (vaultPending && !lifeStarted && earthLayer.stats.underfootReady && s.landed) {
                vaultPending = false; lifeStarted = true;
                const life = earthLayer.startLife({ shipId: loadGame().hangar.selected ?? 'kestrel', onView: (v) => setLifeView(v), onScreen: (tab) => setPanel(tab), say: (t) => { setLifeNote(t); window.clearTimeout(noteTimer); noteTimer = window.setTimeout(() => setLifeNote(''), 4000); } });
                lifeAct.current = () => life.interact(earthLayer!.localCam); life.startInVault(s.landed.lat, s.landed.lon, hubHeading(s.landed.lat, s.landed.lon)); lifeKeys.clear(); throttle = 0;
              }
              if (earthLayer.life && earthLayer.life.stage !== 'fly') {
                const h = (...ks: string[]) => (ks.some((x) => lifeKeys.has(x)) ? 1 : 0);
                throttle = 0; keys.clear();
                earthLayer.life.frozen = !!panelRef.current || pausedRef.current;
                earthLayer.driveLife(dtR, tms / 1000, { fwd: h('w') - h('s'), side: h('d') - h('a'), turn: h('ArrowRight') - h('ArrowLeft') + h('e') * 0, look: h('ArrowUp') - h('ArrowDown'), run: !!h('Shift'), jump: !!h(' ') }, camera, [shipE[0], shipE[1], shipE[2]]);
              }
              { /* how dark it is: with the tiles up the Earth layer's own auto-exposure says; before that (the first seconds) the Sun's height says, so the unlit globe is moonlit and never pure black */ const sdn = dot(unit(s.pos), unit(sunRel)), sunWant = Math.min(1, Math.max(0, (0.1 - sdn) * 4)), layerWant = Math.min(1, Math.max(0, Math.log2(Math.max(0.25, earthLayer.lighting.exposure) / 1.5) / 3)), want = (earthLayer.stats.displayed > 3 ? layerWant : sunWant) * Math.min(1, Math.max(0, (250_000 - sf!.agl) / 100_000)); nightLift += (want - nightLift) * Math.min(1, dtR * 1.5); ambient.intensity = 0.5 + 2.2 * nightLift; renderer.toneMappingExposure = 1.1 + 1.6 * nightLift; }
              { /* first load: more tiles at once until the ground under you is in, then back to the gentle limits that keep frames smooth */ const o = (earthLayer as unknown as { manager: { opts: { maxConcurrent?: number; maxImageConcurrent?: number; maxBuildsPerFrame?: number; _calm?: [number, number, number] } } }).manager.opts; o._calm ??= [o.maxConcurrent ?? 6, o.maxImageConcurrent ?? 4, o.maxBuildsPerFrame ?? 2]; const boot = !earthLayer.stats.underfootReady; o.maxConcurrent = boot ? 12 : o._calm[0]; o.maxImageConcurrent = boot ? 8 : o._calm[1]; o.maxBuildsPerFrame = boot ? 5 : o._calm[2]; }
              if (earthLayer.stats.displayed > 3) { if (eo) eo.mesh.visible = false; if (patch) patch.mesh.visible = false; starMat.opacity = 0; }
            } else { earthLayer.hide(); if (nightLift > 0.001) { nightLift = 0; ambient.intensity = 0.5; renderer.toneMappingExposure = 1.1; } }
          }
        }
        boomAge += dtR; { const ts = boomAge < 8 ? 0.06 + 0.94 * Math.pow(boomAge / 8, 2) : 1; fx.update(dtR * ts, s.pos, (v) => C(v)); } renderer.render(scene, camera);
        if (cd.state === 'exporting') { const st = earthLayer?.stats; cd.afterRender(renderer.domElement, s.ref !== 'Earth' || !st || st.displayed === 0 || (st.loading === 0 && st.queued === 0)); }
        /* the loading screen stays until the ground you stand on has drawn (the Earth's tiles take a while to arrive), with a ceiling so a failed load never traps you behind it */
        if (!readySent && ++drawn >= 3 && drawn % 6 === 3) { const st = loadState(), now = performance.now(); if (st.pct > loadBest) { loadBest = st.pct; loadMoved = now; } window.dispatchEvent(new CustomEvent('fly:loading', { detail: { pct: loadBest, step: st.step } })); /* never trapped behind the screen: a part that stops moving, or a very slow machine, lets you in */ if (st.pct >= 100 || (now - loadMoved > 60_000 && now - flightT0 > 90_000) || now - flightT0 > 300_000) { readySent = true; window.dispatchEvent(new CustomEvent('fly:worldReady')); } }
        if (tms - savedAt > 2000) { savedAt = tms; remember(); }
        { msAcc += dtR * 1000; nAcc++; liteMs += (dtR * 1000 - liteMs) * 0.02; if (liteOn ? liteMs < 24 : liteMs > 34) { liteOn = !liteOn; document.documentElement.toggleAttribute('data-lite', liteOn); } /* panel blur costs a third of a slow chip's frame: dropped while it runs under about 30 fps */ const t2 = gov.sample(dtR * 1000); setPlantBudget(plantGov.sample(dtR * 1000)); if (t2 !== tierNow) { tierNow = t2; nextRatio = Math.max(0.5, Math.min(baseDpr, tierById(t2).pixelRatio)); } if (nAcc >= 30) { if (perfOn.current) setPerf({ fps: 1000 / (msAcc / nAcc), ms: msAcc / nAcc, calls: renderer.info.render.calls, tris: renderer.info.render.triangles, tier: tierById(tierNow).name }); msAcc = 0; nAcc = 0; } }
        { const place = (el: HTMLDivElement | null, w: V3 | null) => { if (!el) return; if (!w) { el.style.display = 'none'; return; } const v = new THREE.Vector3(...C(w)).normalize().multiplyScalar(1000).project(camera); const on = walkOut.mode === 'none' && v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05; el.style.display = on ? 'block' : 'none'; el.style.left = `${(v.x * 0.5 + 0.5) * 100}%`; el.style.top = `${(-v.y * 0.5 + 0.5) * 100}%`; };
          const tsb = target ? targetState(s, target) : null; place(brk.current, tsb ? [tsb.pos[0] - s.pos[0], tsb.pos[1] - s.pos[1], tsb.pos[2] - s.pos[2]] : null); const vr: V3 = sf0 ? [s.vel[0] - 0, s.vel[1], s.vel[2]] : s.vel; place(pro.current, norm(vr) > 0.5 ? vr : null); }
        // HUD
        if (tms - hudAt > 120) {
          hudAt = tms; const tgt = target, a = maxAccelOf(s), dg = tgt ? distanceToGo(s, tgt) : NaN, ts = tgt ? targetState(s, tgt) : null;
          const vc = ts ? dot([s.vel[0] - ts.vel[0], s.vel[1] - ts.vel[1], s.vel[2] - ts.vel[2]], unit([ts.pos[0] - s.pos[0], ts.pos[1] - s.pos[1], ts.pos[2] - s.pos[2]])) : 0;
          const m = shipMass(s.ship), sf2 = sf;
          setOpsView(ops.view()); opsAsk();
          if (veilSince.current) { const st = earthLayer?.stats, el = performance.now() - veilSince.current; if ((el > 800 && (!st || (st.underfootReady && st.ready >= 0.9))) || el > 15_000) { veilSince.current = 0; setVeil(false); } }
          { const pref = showRef.current; if (pref.hover !== hoverPref) { hoverPref = pref.hover; hoverOn = pref.hover; } earthLayer?.setShow(pref.buildings, pref.imagery); offlineRef.current = !!earthLayer?.stats.offline; if (onboardRef.current !== ONBOARDING_DONE && sf2) { const nowMs = performance.now(), nxt = nextOnboardingStep(onboardRef.current, { agl: sf2.agl, event: s.landed && flown ? 'landed' : '' }, viewSwitched.current, onboardShown.current, nowMs, !touchOn.current); if (sf2.agl > 50) flown = true; if (nxt !== onboardRef.current) { onboardRef.current = nxt; if (nxt === ONBOARDING_STEPS.length - 1) onboardShown.current = nowMs; setOnboard(nxt); if (nxt === ONBOARDING_DONE) { try { updateSettings({ firstFlightDone: true }); } catch { /* storage */ } } } } }
          if (sf2 && s.ref === 'Earth') { try { recordTick(sf2.speed / 340, sf2.agl, !s.landed && sf2.agl > 100_000 && sf2.speed > 7000); } catch { /* storage */ } }
          { if (sf2 && s.ref !== 'Sun' && sf2.agl < 250_000) { const M = bodyFrame(s.ref as BodyId, s.jd), pole: V3 = [M[2], M[5], M[8]], up = unit(s.pos), east = unit([pole[1] * up[2] - pole[2] * up[1], pole[2] * up[0] - pole[0] * up[2], pole[0] * up[1] - pole[1] * up[0]]), north: V3 = [up[1] * east[2] - up[2] * east[1], up[2] * east[0] - up[0] * east[2], up[0] * east[1] - up[1] * east[0]], n = toEcl(nose()); setCompass(Math.round(((Math.atan2(dot(n, east), dot(n, north)) * 180) / Math.PI + 360) % 360)); if (s.ref === 'Earth') { setWhere({ lat: sf2.lat, lon: sf2.lon, agl: sf2.agl }); const tr = trailRef.current, la = tr[tr.length - 1]; if (!la || Math.hypot(la[0] - sf2.lat, la[1] - sf2.lon) > 0.0005) { tr.push([sf2.lat, sf2.lon]); if (tr.length > 400) tr.shift(); } } else setWhere(null); } else { setCompass(null); setWhere(null); } } /* heading tape: only near a surface */
          if (!crashed && !jump && s.ref !== 'Sun') memory.record(tms / 1000, () => ({ ref: s.ref, pos: [...s.pos] as V3, vel: [...s.vel] as V3, jd: s.jd, landed: s.landed, fuel: s.ship.fuelKg, att: [att.x, att.y, att.z, att.w], sys }));
          if (walkOut.mode !== 'none' || ops.inHall || crashed || s.ref === 'Sun' || !sf2) setJuno(null); else { const up = unit(s.pos), n = toEcl(nose()), o = orbitView(s.pos, s.vel, muOf(s.ref), radiusOf(s.ref), 4), sunAt = helioPos(s.ref as BodyId, s.jd), here: V3 = [sunAt[0] + s.pos[0], sunAt[1] + s.pos[1], sunAt[2] + s.pos[2]];
            const facing = BODIES.find((b) => { if (b.id === s.ref) return false; const p = helioPos(b.id, s.jd); return dot(unit([p[0] - here[0], p[1] - here[1], p[2] - here[2]]), n) > 0.996; });
            setJuno({ landed: !!s.landed, agl: sf2.agl, speed: sf2.speed, climb: sf2.vertical, inOrbit: !s.landed && o.clear && o.high !== null && o.low > 20_000, nose: dot(n, up), body: String(s.ref), facing: facing?.id ?? null, fuel: Math.min(1, s.ship.fuelKg / fuelCap), hull: sys.hull, busy: !!jump || landAssist || auto, lat: sf2.lat, lon: sf2.lon, radius: radiusOf(s.ref), day: dot(up, unit([-sunAt[0], -sunAt[1], -sunAt[2]])) > 0 }); }
          setGlobe(!jump && s.ref !== 'Sun' && sf2 && sf2.alt > radiusOf(s.ref) * 0.012 && sf2.alt < radiusOf(s.ref) * 6 ? { pos: [s.pos[0], s.pos[1], s.pos[2]], vel: [s.vel[0], s.vel[1], s.vel[2]], mu: muOf(s.ref), radius: radiusOf(s.ref), name: bodyById(s.ref as BodyId).name, sun: unit(helioPos(s.ref as BodyId, s.jd).map((v) => -v) as V3) } : null);
          if (shipModel) paintReadouts(shipModel.root, { speed: sf2 ? sf2.speed : norm(s.vel), alt: sf2 ? sf2.agl : norm(s.pos), vertical: sf2 ? sf2.vertical : 0, throttle, fuel: s.ship.fuelKg / TORCH_SHIP.fuelKg, heat: sys.heat, hull: sys.hull, mode });
          const mapD = mapOn && s.ref !== 'Sun' ? (() => { try { const mu = muOf(s.ref), cur = orbitPath(mu, s.pos, s.vel); let after: MapPath | null = null, node: [number, number] | null = null; if (nd) { const pl = planNode(s, { ...nd, inS: Math.max(0, nd.inS) }); node = orbitPath(mu, s.pos, s.vel, 4, pl.at.pos, cur.frame).ship; after = orbitPath(mu, pl.at.pos, [pl.at.vel[0] + pl.dv[0], pl.at.vel[1] + pl.dv[1], pl.at.vel[2] + pl.dv[2]], 120, undefined, cur.frame); } return { cur, after, node, rBody: radiusOf(s.ref) }; } catch { return null; } })() : null; const aidsD = (() => { const bId = s.ref === 'Sun' ? null : (s.ref as BodyId), ro = rosterOf(shipId); const sc = bId && scanCache && scanCache.key === bId ? scanCache.st : null; return { threat, salv: salvNear ? (() => { const t = salvNear as NonNullable<typeof salvNear>, gr = canGrapple(t.d, t.sz, t.rel, ro?.slots.tool ?? 0, t.kind); return { name: t.name, range: t.d, rel: t.rel, ok: gr.ok, reason: gr.reason, total: 0 }; })() : null, debris: debrisN, near: satNear ? (() => { const sn = satNear as { name: string; kind: string; rp: V3; rv: V3 }; return { name: sn.name, kind: sn.kind, range: norm(sn.rp), rel: norm(sn.rv) }; })() : null, rdv: ['off', 'match velocity', 'approach'][rdv], app: stnRp && stnRv ? approach(stnRp, stnRv) : null, scoop: scoopS ? { ...scoopS, on: scoopOn, fuel: s.ship.fuelKg / fuelCap } : scoopOn ? { kgPerS: 0, heatPerS: 0, inBand: false, note: 'Scoop deployed: no flow', on: true, fuel: s.ship.fuelKg / fuelCap } : null, scan: bId && sc ? { cov: sc.coverage, probes: sc.probes, inRange: norm(s.pos) - radiusOf(s.ref) <= scanCeiling(bId, ro?.slots.scanner ?? 1), ceiling: scanCeiling(bId, ro?.slots.scanner ?? 1), found: sc.found.map((id) => { const f = featuresOf(bId).find((x) => x.id === id); return f ? `${FEATURE_NAME[f.kind]} ${f.lat.toFixed(0)}°, ${f.lon.toFixed(0)}°` : id; }) } : null }; })(); const ndp = nd ? (() => { try { const pl = planNode(s, { ...nd, inS: Math.max(0, nd.inS) }), now = orbitInfo(muOf(s.ref), s.pos, s.vel), dv = dvOf(nd); return { inS: nd.inS, dv, burn: burnTime(s, dv), pro: nd.prograde, nor: nd.normal, rad: nd.radial, apo: pl.after.apo, peri: pl.after.peri, period: pl.after.period, exec: ndExec, enough: dv <= s.ship.ispS * G0 * Math.log(shipMass(s.ship) / s.ship.dryKg), apoNow: now.apo, periNow: now.peri }; } catch { return null; } })() : null; replan(); setHud({ route: { stops: routeQ, plan: routePlan, idx: routeI, on: routeOn, names: routeQ.map((id) => { const sid = id.startsWith('site:') ? siteById(id.slice(5))?.name : null; return sid ?? bodyById(bodyOfId(id) ?? 'Earth').name; }) }, aids: aidsD, map: mapD, node: ndp, ref: s.ref === 'Sun' ? 'Interplanetary' : bodyById(s.ref as BodyId).name, alt: sf2 ? sf2.agl : norm(s.pos), speed: sf2 ? sf2.speed : norm(s.vel), vspeed: sf2 ? sf2.vertical : 0, fuel: s.ship.fuelKg / TORCH_SHIP.fuelKg, dv: s.ship.ispS * G0 * Math.log(m / s.ship.dryKg), throttle, warp, warpMax: lim, auto, sas, mode, spool, pending: pendingAuto, power: [...power] as [number, number, number], gforce: throttle * a / 9.80665, rcs: rcsActive, cabinKpa: cabin.pressure / 1000, crewTimer: crewT, cargoSecured, cargoLoose: crates.list.filter((c) => !c.secured && Math.hypot(c.vx, c.vz) > 0.05).length, heat: sys.heat, hull: sys.hull, overheated: sys.overheated, quad: sys.shieldMax > 0 ? [sys.shield.front / sys.shieldMax, sys.shield.back / sys.shieldMax, sys.shield.left / sys.shieldMax, sys.shield.right / sys.shieldMax] : [0, 0, 0, 0], shield: sys.shieldMax > 0 ? (sys.shield.front + sys.shield.back + sys.shield.left + sys.shield.right) / (4 * sys.shieldMax) : 0, fireReady: fireCd <= 0, stationName: stnDef.name, stn: Number.isFinite(stnD) ? { d: stnD, v: stnV } : null, contacts: contacts.filter((c) => c.hull > 0 && detected(c, [0, 0, 0], 1)).map((c) => ({ id: c.id, name: c.ship.name, dist: Math.hypot(...c.pos), lock: c.lock, locked: c.locked, hostile: c.hostile, hull: c.hull, sel: c.id === sel })).sort((x, y) => x.dist - y.dist).slice(0, 4), dist: dg, eta: tgt ? etaSeconds(dg, vc, a * 0.7) : NaN,
            phase: !auto ? 'Manual' : s.ref === 'Sun' ? 'Cruise' : tgt && ((tgt.kind === 'site' && siteById(tgt.siteId)!.body === s.ref) || (tgt.kind === 'body' && tgt.id === s.ref)) ? (sf2 && sf2.agl < 40_000 ? 'Descent funnel' : 'Approach') : 'Departure',
            pad: ((): (Guidance & { name: string }) | null => { if (!sf2 || s.ref === 'Sun' || s.landed || sf2.agl > 2000) return null; const R = radiusOf(s.ref), near = sitesOn(s.ref as BodyId).map((st) => ({ st, north: ((sf2.lat - st.lat) * Math.PI / 180) * R, east: ((((sf2.lon - st.lon + 540) % 360) - 180) * Math.PI / 180) * R * Math.cos((st.lat * Math.PI) / 180) })).sort((a, b) => Math.hypot(a.east, a.north) - Math.hypot(b.east, b.north))[0];
              const close = !!near && Math.hypot(near.east, near.north) < 5000, g = guide({ agl: sf2.agl, vertical: sf2.vertical, east: close ? near.east : 0, north: close ? near.north : 0, throttle, airless: bodyById(s.ref as BodyId).pressurePa < 100 }); return { ...g, name: close ? near.st.name : '' }; })(),
            hazards: hazardText(haz), landed: landedAt, crashed, toast: tms < toastUntil ? toast : '', date: new Date((s.jd - 2440587.5) * 86400000).toISOString().slice(0, 16).replace('T', ' '), lowFuel: s.ship.fuelKg < 0.1 * TORCH_SHIP.fuelKg });
        }
        void rulingAgl;
      };
      /* the shaders are built in parallel with the Earth scene still flying on top, so the first frame does not stall */
      try { const c = (renderer as unknown as { compileAsync?: (s: unknown, c: unknown) => Promise<unknown> }).compileAsync?.(scene, camera); if (c) await Promise.race([c.catch(() => {}), new Promise((r) => window.setTimeout(r, 6000))]); } catch { /* not supported */ }
      if (dead) return;
      raf = requestAnimationFrame(loop);
      (window as unknown as { __space?: unknown }).__space = { debrisAt: (i: number) => { const d = debrisField()[i], st = debrisState(d, s.jd, muOf('Earth')); return { pos: st.pos, vel: st.vel }; }, get camDir() { const v = new THREE.Vector3(); camera.getWorldDirection(v); const r = new THREE.Vector3().crossVectors(v, camera.up).normalize(); return { f: [v.x, v.y, v.z], r: [r.x, r.y, r.z] }; }, get satView() { return satPool.filter((e) => e.g.visible).map((e) => [e.g.position.x, e.g.position.y, e.g.position.z, e.g.scale.x]); }, satAt: (id: string, dx = 0) => { const pl = placed.find((q) => q.sat.id === id); if (!pl) return null; const st = stateOf(pl, s.jd, muOf(s.ref)); return { pos: [st.pos[0] + dx, st.pos[1], st.pos[2]], vel: st.vel }; }, s, get auto() { return auto; }, groundAt: (lat: number, lon: number) => ({ flown: heightAt(s.ref as BodyId, lat, lon), drawn: earthLayer?.ground(lat, lon) ?? null }), aimCamera(yaw: number, pitch: number, dist?: number) { camYaw = yaw; camPitch = pitch; if (dist) camDist = dist; }, get scene() { return scene; }, get camera() { return camera; }, get earthLayer() { return earthLayer; }, get bodyLayer() { return bodyLayer; }, get driving() { return driving; }, get driveLock() { return driveLock; }, get throttle() { return throttle; }, stnAt, stn, get sys() { return sys; } };
      dispose = () => { roar.stop(); window.removeEventListener('fly:junoflying', hands); window.removeEventListener('mousedown', armDown); window.removeEventListener('mouseup', armUp); window.removeEventListener('fly:cheat', cheated); window.removeEventListener('fly:target', target1); window.removeEventListener('fly:opsask', opsAsk); window.removeEventListener('keydown', stopAttack); bodyLayer?.dispose(); window.removeEventListener('mousemove', onWheelMove); remember(); window.removeEventListener('pagehide', remember); window.removeEventListener('beforeunload', remember); unPad(); walkOut.dispose(); ops.dispose(); alive = false; hum.dispose(); window.removeEventListener('keydown', wake); window.removeEventListener('pointerdown', wake); fx.dispose(); phys.world?.dispose(); shipModel?.dispose(); cancelAnimationFrame(raf); ro.disconnect(); window.document.removeEventListener('change', giveBack, true); window.removeEventListener('keydown', onKey); window.removeEventListener('keyup', onKey); stopLook(); envH?.dispose(); renderer.dispose(); canvas.remove(); act.current = null; };
    })();
    return () => { dead = true; dispose(); document.documentElement.removeAttribute('data-lite'); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const glass = { className: 'holo', borderRadius: 'lg', p: 2, style: { position: 'absolute' as const } };
  const H = out.mode === 'none' ? hud : null;
  const pad = H?.pad ?? null;
  const hudCfg = useMemo(() => { try { const g = loadGame(), pre = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('hudpreset') : null; return { layout: pre && (PRESET_IDS as readonly string[]).includes(pre) ? presetLayout(pre as (typeof PRESET_IDS)[number]) : layoutFor(g.hud ?? newProfile(), g.hangar.selected), custom: !!g.hud || (typeof location !== 'undefined' && /[?&]hud=1/.test(location.search)), credits: g.credits }; } catch { return { layout: layoutFor(newProfile(), 'kestrel'), custom: false, credits: 0 }; } }, []);
  const layoutOn = hudCfg.custom;
  const warnings = H ? computeWarnings({ fuel: H.fuel, gForce: H.gforce, offline: offlineRef.current }) : [];
  const goCoords = () => { const m = coords.trim().match(/^(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)$/); if (!m) { setCoordError('Enter latitude, longitude (e.g. 46.02, 7.75)'); return; } const la = parseFloat(m[1]!), lo = parseFloat(m[2]!); if (Math.abs(la) > 90 || Math.abs(lo) > 180) { setCoordError('Latitude within ±90, longitude within ±180'); return; } setCoordError(''); act.current?.teleport(la, lo); };
  useEffect(() => { try { updateSettings({ minimapOn }); } catch { /* storage */ } }, [minimapOn]);
  useEffect(() => { try { document.body.dataset.flyPhoto = photo ? '1' : '0'; } catch { /* no document */ } return () => { try { delete document.body.dataset.flyPhoto; } catch { /* gone */ } }; }, [photo]);
  const tele: Tele | null = H ? { ref: H.ref, alt: H.alt, speed: H.speed, vspeed: H.vspeed, fuel: H.fuel, dv: H.dv, throttle: H.throttle, gforce: H.gforce, warp: H.warp, hull: H.hull, shield: H.shield, quad: H.quad, heat: H.heat, overheated: H.overheated, power: H.power, cabinKpa: H.cabinKpa, cargoSecured: H.cargoSecured, cargoLoose: H.cargoLoose, date: H.date, landed: !!H.landed, crashed: !!H.crashed, lowFuel: H.lowFuel, mode: H.mode, spool: H.spool, threat: H.aids.threat, contacts: H.contacts.map((c) => ({ name: c.name, dist: c.dist, hostile: c.hostile, hull: c.hull, sel: c.sel })), target: H.contacts.find((c) => c.sel) ? { name: H.contacts.find((c) => c.sel)!.name, dist: H.contacts.find((c) => c.sel)!.dist, hull: H.contacts.find((c) => c.sel)!.hull } : null, route: H.route.names, credits: hudCfg.credits, alerts: H.toast ? [H.toast] : [] } : null;
  const hudCtx = H ? contextFrom({ inShip: true, eva: false, docking: !!H.aids.app && H.aids.app.range < 300, landing: H.ref !== 'Interplanetary' && H.alt < 20000 && !H.landed, combat: H.contacts.some((c) => c.hostile && c.dist < 10000), cruise: H.mode === 'NAV' && H.spool > 0.5, orbit: !!H.map, map: false }) : 'flight';
  return (
    <Box position="fixed" inset={0} bg="black" data-testid="space-flight" data-photo={photo ? '1' : '0'}>
      <style>{`[data-testid="space-flight"][data-photo="1"] > *:not([data-keep]):not(:first-child){display:none !important} body[data-fly-photo="1"] [data-testid="tutorial"], body[data-fly-photo="1"] [data-testid="character-toggle"], body[data-fly-photo="1"] [data-testid="credits-button"], body[data-fly-photo="1"] [data-testid="menu-toggle"], body[data-fly-photo="1"] [data-testid="wrist-toggle"], body[data-fly-photo="1"] [data-testid="fullscreen-button"], body[data-fly-photo="1"] [data-testid="ops-toggle"]{display:none !important}`}</style>
      {photo && <Flex data-keep="1" position="fixed" bottom="14px" left="50%" zIndex={70} gap={3} align="center" px={3} py={2} borderRadius="lg" bg="rgba(8,10,20,0.72)" style={{ transform: 'translateX(-50%)' }} data-testid="photo-panel"><Text fontSize="xs">Field of view</Text><input type="range" min={20} max={110} step={1} value={photoFov || 55} onChange={(e) => setPhotoFov(Number(e.target.value))} aria-label="Field of view" /><Text fontSize="xs" w="32px">{photoFov || 55}°</Text><Button size="xs" onClick={() => { setPhoto(false); setPhotoFov(0); }}>Exit (P)</Button></Flex>}
      {!photo && minimapOn && where && <Box position="fixed" left="8px" bottom="64px" zIndex={6}><Minimap lat={where.lat} lon={where.lon} heading={compass ?? 0} agl={where.agl} glass={glass} trail={trailRef.current} onSelectPlace={isImmersive() ? () => {} : (la, lo) => act.current?.teleport(la, lo)} /></Box>}
      {warnings.length > 0 && !photo && <Flex position="fixed" top="44px" left="50%" direction="column" align="center" gap={1} pointerEvents="none" zIndex={8} style={{ transform: 'translateX(-50%)' }} data-testid="space-warnings">{warnings.map((w) => <Box key={w.id} px={3} py={1} borderRadius="full" fontSize="xs" fontWeight={700} bg={w.level === 'warning' ? 'rgba(160,30,30,.85)' : 'rgba(150,110,20,.85)'}>{w.text} · {w.action}</Box>)}</Flex>}
      <Box ref={host} position="absolute" inset={0} />
      {!photo && <CyberFx reducedMotion={isRelaxed()} />}
      <ClipStudio dir={cdRef.current!} open={studio} onClose={() => setStudio(false)} canvas={() => host.current?.querySelector('canvas') ?? null} onUi={(h) => setPhoto(h)} />
      <ToolWheel open={wheel.open} hover={wheel.hover} held={held} />
      {ammo && <Box position="fixed" bottom="72px" right="24px" zIndex={40} px={3} py={1} borderRadius="md" bg="rgba(6,14,28,.78)" border="1px solid rgba(150,200,255,.35)" pointerEvents="none"><Text fontWeight={700} fontSize="sm" color="#ffd27a">{ammo}</Text><Text fontSize="10px" color="#9fb8d0">Click fire · R reload · Tab items</Text></Box>}
      {juno && !juno.landed && !veil && <WeaponBar missiles={opsView?.missiles ?? 0} decoys={opsView?.decoys ?? 0} />}
      {veil && <Flex position="fixed" inset={0} zIndex={4} align="center" justify="center" bg="#040b14" pointerEvents="none" data-testid="ground-veil"><Text className="holo-text" fontSize="sm">Loading the ground…</Text></Flex>}
      <FlightExtras which={extras} onClose={() => setExtras(null)} onSettings={(st) => { showRef.current = { buildings: st.buildingsOn, imagery: st.imageryOn, hover: st.hoverAssist }; }} />
      {onboard !== ONBOARDING_DONE && !photo && <Box position="fixed" top="76px" left="50%" zIndex={7} px={4} py={2} borderRadius="lg" bg="rgba(8,16,30,.82)" border="1px solid rgba(110,220,255,.3)" fontSize="sm" style={{ transform: 'translateX(-50%)' }} data-testid="onboarding"><Flex gap={3} align="center"><Text>{(isTouch ? ONBOARDING_STEPS_TOUCH : ONBOARDING_STEPS)[onboard]}</Text><Button size="xs" onClick={() => { setOnboard(ONBOARDING_DONE); try { updateSettings({ firstFlightDone: true }); } catch { /* storage */ } }}>Skip</Button></Flex></Box>}
      {compass !== null && <Box position="fixed" top="8px" left="50%" zIndex={8} style={{ transform: 'translateX(-50%)', pointerEvents: 'none' }}><CompassTape heading={compass} /></Box>}
      {compass !== null && !isTouch && !isImmersive() && !photo && <Flex position="fixed" top="10px" left="60px" zIndex={8} gap={1} align="center"><PlaceSearch glass={{ bg: 'rgba(8,10,20,0.55)', borderRadius: 'md' }} onSelect={(la, lo) => act.current?.teleport(la, lo)} /><Input size="xs" w="130px" bg="rgba(8,10,20,0.55)" placeholder="lat, lon" value={coords} onChange={(e) => setCoords(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') goCoords(); e.stopPropagation(); }} aria-label="Go to latitude, longitude" aria-invalid={!!coordError} title={coordError || 'Latitude, longitude (e.g. 46.02, 7.75)'} data-testid="earth-coords" /><Button size="xs" onClick={goCoords}>Go</Button></Flex>}
      {isTouch && <TouchControls input={touchIn} actions={() => ({ view: () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'v' })), respawn: () => act.current?.restart() })} />}
      <Box ref={brk} display="none" position="absolute" w="26px" h="26px" ml="-13px" mt="-13px" border="2px solid rgba(110,235,255,.9)" borderRadius="4px" pointerEvents="none" data-testid="target-bracket" />
      <Box ref={pro} display="none" position="absolute" w="14px" h="14px" ml="-7px" mt="-7px" border="2px solid rgba(160,255,140,.9)" borderRadius="50%" pointerEvents="none" data-testid="prograde-marker" />
      {pad && pad.visibility < 0.98 && <Box position="absolute" inset={0} pointerEvents="none" data-testid="dust" style={{ opacity: 1 - pad.visibility, background: 'radial-gradient(ellipse at 50% 70%, rgba(176,150,120,.95), rgba(120,100,82,.75) 55%, rgba(90,75,62,.35))' }} />}
      {pad && pad.name && <Box {...glass} position="absolute" bottom="110px" left="50%" style={{ position: 'absolute', transform: 'translateX(-50%)' }} fontSize="xs" textAlign="center" data-testid="pad-guide"><Text className="holo-text" fontWeight={800}>{pad.name}</Text><Text color={pad.sinkCue === 'slow down' ? 'red.300' : pad.sinkCue === 'on profile' ? 'green.300' : 'yellow.300'}>Sink {pad.targetSink.toFixed(1)} m/s: {pad.sinkCue}</Text><Text>{pad.slide}</Text></Box>}
      {perfShown && perf && <Box position="absolute" bottom="2" left="2" fontSize="10px" fontFamily="mono" bg="rgba(0,0,0,.6)" px={2} py={1} borderRadius="md" data-testid="profiler" style={{ position: 'absolute', bottom: 40 }}>{perf.fps.toFixed(0)} fps · {perf.ms.toFixed(1)} ms · {perf.calls} calls · {(perf.tris / 1000).toFixed(0)}k tris · {perf.tier}</Box>}
      {help && <Box {...glass} top="50%" left="50%" style={{ position: 'absolute', transform: 'translate(-50%,-50%)' }} fontSize="xs" maxW="min(92vw, 520px)" data-testid="help">
        <Text className="holo-text" fontWeight={800} mb={1}>CONTROLS (H to close)</Text>
        <Text fontWeight={700}>W go · S slow · A D turn · Space nose up · Shift nose down · L land for me · J quantum jump</Text><Text>Near a surface with the throttle idle: Space climbs, Shift sinks, let go and you stop</Text><Text>Q/E roll · Z full power · X cut</Text><Text>V secure/release cargo · O circularise orbit · B hold: SCM/NAV drive · G autopilot · L land assist · Slash match velocity · Backslash speed limiter · , . time warp (NAV only) · T target · F fire</Text>
        <Text>1 radar ping · 2 hail the nearest ship · 3 vent the cabin (puts out fires)</Text><Text>F5/F6/F7 power engines/systems/shields · T/R/Y/U/C attitude holds · F3 profiler · Esc back</Text><Text>Gamepad: {PAD_HELP}</Text><Text>Touch: use the on-screen buttons</Text>
        <Text mt={1} opacity={0.7}>Dock at the station: under 80 m and 3 m/s. Heat above 100% halves your engines.</Text></Box>}
      {H && tele && layoutOn && !opsView?.inHall && <HudRoot layout={hudCfg.layout} ctx={hudCtx} tele={tele} vp={{ w: typeof window === 'undefined' ? 1280 : window.innerWidth, h: typeof window === 'undefined' ? 720 : window.innerHeight }} reduceMotion={false} t={performance.now() / 1000} />}
      {holo && !closeUp && <GameMap ship={() => act.current!.holo()} onJump={(id) => quantum.current(id)} onMarker={(id) => act.current?.setDest(id.startsWith('orbit:') ? 'body:' + id.slice(6) : 'site:' + id)} onDetail={() => setCloseUp(true)} onClose={() => setHolo(false)} />}
      {holo && closeUp && <HoloMap ship={() => act.current!.holo()} onJump={(id) => quantum.current(id)} onOrbit={(at, r) => act.current?.plan(at, r)} onMarker={(id) => act.current?.setDest(id.startsWith('orbit:') ? 'body:' + id.slice(6) : 'site:' + id)} onClose={() => setHolo(false)} />}
      {juno && !juno.landed && !opsView?.inHall && <Button position="fixed" left="262px" bottom="10px" zIndex={9} size="xs" className="holo-btn" onClick={() => act.current?.standUp()} data-testid="stand-up">{afoot ? 'Sit down (-)' : 'Leave seat (-)'}</Button>}
      {opsView && !holo && <OpsPanel v={opsView} a={act.current!.ops} />}
      <JunoBar scene="space" state={juno} onOrder={(o) => act.current?.juno(o) ?? 'One moment.'} onJump={(id) => quantum.current(id)} moments={() => act.current?.moments() ?? []} top="176px" />
      {globe && H && !H.landed && !opsView?.inHall && <Box position="fixed" right="8px" bottom="170px" zIndex={8} pointerEvents="none" data-testid="orbit-globe"><OrbitGlobe d={globe} /></Box>}
      {H && !opsView?.inHall && !H.landed && !H.crashed && <Box position="fixed" top="6px" left="50%" zIndex={9} style={{ transform: 'translateX(-50%)' }}><ArcGauges d={{ speed: H.speed, throttle: H.throttle, fuel: H.fuel, heat: H.heat, hull: H.hull, shield: H.shield, warp: H.warp, mode: H.mode }} /></Box>}
      {H && !opsView?.inHall && <>
        <Box ref={landStrip} {...glass} position="absolute" bottom="120px" left="50%" transform="translateX(-50%)" fontSize="sm" fontFamily="mono" whiteSpace="nowrap" display="none" data-testid="land-strip" />
        <Box {...glass} position="absolute" top={2} left={2} minW="190px" fontSize="xs" data-testid="space-hud">
          <Box display={layoutOn ? 'none' : 'block'}>
          <Text className="holo-text" fontWeight={800}>{H.ref.toUpperCase()}</Text>
          <Text>{H.landed ? 'LANDED' : H.crashed ? 'DESTROYED' : H.ref === 'Interplanetary' ? 'Distance from Sun' : 'Height'}: {fmtDist(H.alt)}</Text>
          <Text>Speed {fmtSpeed(H.speed)}{H.ref !== 'Interplanetary' ? ` · vertical ${H.vspeed.toFixed(1)} m/s` : ''}</Text>
          <Text color={H.lowFuel ? 'orange.300' : undefined}>Fuel {(H.fuel * 100).toFixed(0)}% · Δv {fmtSpeed(H.dv)}</Text>
          <Text>Throttle {(H.throttle * 100).toFixed(0)}% · {(H.gforce).toFixed(1)} g · {H.date} UT</Text>
          {H.hazards && <Text color="red.300" fontWeight={800} data-testid="hazards">{H.hazards} · 3 vents</Text>}
          <Text color={H.overheated ? 'red.300' : undefined} data-testid="systems">{H.cargoSecured ? '' : (H.cargoLoose ? 'CARGO SHIFTING · ' : 'Cargo loose · ')}RCS {(H.rcs * 100).toFixed(0)}% · Cabin {H.cabinKpa.toFixed(0)} kPa{Number.isFinite(H.crewTimer) ? ` · CREW ${Math.max(0, H.crewTimer).toFixed(0)}s` : ''} · Heat {(H.heat * 100).toFixed(0)}%{H.overheated ? ' OVERHEAT' : ''} · Shield {(H.shield * 100).toFixed(0)}% · Hull {(H.hull * 100).toFixed(0)}%</Text>
          </Box>
          <Flex gap={1} mt={1} align="center" data-testid="mode-panel">
            <Button size="xs" className="holo-btn" aria-pressed={H.mode === 'SCM'} onClick={() => act.current?.mode('SCM')}>SCM</Button>
            <Button size="xs" className="holo-btn" aria-pressed={H.mode === 'NAV'} onClick={() => act.current?.mode('NAV')}>NAV</Button>
            <Box flex={1} h="4px" bg="rgba(110,235,255,.2)" title="Quantum drive spool"><Box h="100%" w={`${H.spool * 100}%`} bg="cyan.300" /></Box>
          </Flex>
          <Flex gap={1} mt={1} align="center" aria-label="Power distribution (F5 engines, F6 weapons, F7 shields)" data-testid="power-panel">
            {(['ENG', 'SYS', 'SHD'] as const).map((n, i) => <Button key={n} size="xs" className="holo-btn" onClick={() => act.current?.pips(i as 0 | 1 | 2)} title={['Engines F5', 'Systems F6', 'Shields F7'][i]}>{n} {'▮'.repeat(H.power[i])}{'▯'.repeat(4 - H.power[i])}</Button>)}
          </Flex>
        </Box>
        {H.stn && <Box {...glass} position="absolute" bottom="64px" right={2} fontSize="xs" data-testid="station-panel"><Text className="holo-text" fontWeight={800}>{H.stationName.toUpperCase()}</Text><Text>Range {fmtDist(H.stn.d)} · closing {H.stn.v.toFixed(1)} m/s</Text><Text opacity={0.7}>Dock: under 80 m and 3 m/s</Text></Box>}
        {(H.aids.threat || H.aids.app || H.aids.scoop || H.aids.scan || H.aids.near || H.aids.debris > 0) && <Box {...glass} position="absolute" top="118px" right={2} minW="230px" maxW="260px" fontSize="xs" data-testid="aids">
          {H.aids.threat && <Text fontWeight="bold" color="red.300" data-testid="debris-warning">⚠ COLLISION WARNING: {H.aids.threat.name} in {fmtTime(H.aids.threat.tca)} · miss {fmtDist(H.aids.threat.miss)} · {fmtSpeed(H.aids.threat.rel)}</Text>}
          {H.aids.salv && <><Text fontWeight="bold" color="cyan.200">SALVAGE (0)</Text><Text>{H.aids.salv.name} · {fmtDist(H.aids.salv.range)} · rel {fmtSpeed(H.aids.salv.rel)}</Text><Text color={H.aids.salv.ok ? 'green.300' : 'gray.400'}>{H.aids.salv.ok ? 'Ready: press 0 to grapple' : H.aids.salv.reason}</Text></>}
          {H.aids.debris > 0 && <Text color="orange.300">Debris on radar: {H.aids.debris}</Text>}
          {H.aids.near && <Text color="cyan.100">Nearest: {H.aids.near.name} ({H.aids.near.kind}) · {fmtDist(H.aids.near.range)} · rel {fmtSpeed(H.aids.near.rel)}</Text>}
          {H.aids.app && <><Text fontWeight="bold" color="cyan.200">RENDEZVOUS · {H.aids.rdv} (9)</Text><Text>Range {fmtDist(H.aids.app.range)} · closing {fmtSpeed(H.aids.app.closing)}</Text><Text>Closest {fmtDist(H.aids.app.miss)} in {fmtTime(H.aids.app.tca)} · rel {fmtSpeed(H.aids.app.relSpeed)}</Text></>}
          {H.aids.scoop && <><Text fontWeight="bold" color="cyan.200" mt={1}>FUEL SCOOP (3)</Text><Text color={H.aids.scoop.inBand ? 'green.300' : 'orange.300'}>{H.aids.scoop.note} · {H.aids.scoop.kgPerS.toFixed(0)} kg/s · tanks {(H.aids.scoop.fuel * 100).toFixed(0)}%</Text></>}
          {H.aids.scan && <><Text fontWeight="bold" color="cyan.200" mt={1}>ORBITAL SCAN · {(H.aids.scan.cov * 100).toFixed(0)}% · probes {H.aids.scan.probes} (4)</Text><Text color={H.aids.scan.inRange ? 'green.300' : 'gray.400'}>{H.aids.scan.inRange ? 'Mapping the surface' : `Descend below ${fmtDist(H.aids.scan.ceiling)} to map`}</Text>{H.aids.scan.found.slice(-4).map((f) => <Text key={f}>• {f}</Text>)}</>}
        </Box>}
        {H.map && (() => { const M = H.map, all = [...M.cur.pts, ...(M.after?.pts ?? [])].filter((q) => Math.abs(q[0]) < 1e12), ext = Math.max(M.rBody * 1.2, ...all.map((q) => Math.hypot(q[0], q[1]))) || 1, sc = 130 / Math.min(ext, M.cur.bound ? ext : M.rBody * 8), P = (q: [number, number]) => `${(150 + q[0] * sc).toFixed(1)},${(150 - q[1] * sc).toFixed(1)}`; const line = (m: MapPath) => m.pts.filter((q) => Math.hypot(q[0], q[1]) * sc < 400).map(P).join(' '); return (
          <Box {...glass} position="absolute" top="50%" left="50%" transform="translate(-50%,-50%)" p={2} data-testid="orbit-map" style={{ position: 'absolute' }}>
            <Text fontSize="xs" fontWeight="bold" color="cyan.200">ORBIT MAP · Tab to close</Text>
            <svg width="300" height="300" viewBox="0 0 300 300" role="img" aria-label="Orbit map">
              <circle cx="150" cy="150" r={Math.max(2, M.rBody * sc)} fill="#1b3a5c" stroke="#6eebff" strokeWidth="1" />
              <polyline points={line(M.cur)} fill="none" stroke="#6eebff" strokeWidth="1.5" />
              {M.after && <polyline points={line(M.after)} fill="none" stroke="#ffb040" strokeWidth="1.5" strokeDasharray="4 3" />}
              <circle cx={P(M.cur.ship).split(',')[0]} cy={P(M.cur.ship).split(',')[1]} r="4" fill="#fff" />
              <text x={Number(P(M.cur.peri).split(',')[0]) + 4} y={Number(P(M.cur.peri).split(',')[1]) - 4} fontSize="9" fill="#9fe8ff">Pe {fmtDist(Math.hypot(...M.cur.peri) - M.rBody)}</text>
              {M.cur.apo && <text x={Number(P(M.cur.apo).split(',')[0]) + 4} y={Number(P(M.cur.apo).split(',')[1]) - 4} fontSize="9" fill="#9fe8ff">Ap {fmtDist(Math.hypot(...M.cur.apo) - M.rBody)}</text>}
              {M.node && <rect x={Number(P(M.node).split(',')[0]) - 4} y={Number(P(M.node).split(',')[1]) - 4} width="8" height="8" fill="#ffb040" />}
            </svg>
          </Box>); })()}
        {H.node && <Box {...glass} position="absolute" bottom="150px" left={2} minW="230px" fontSize="xs" data-testid="maneuver">
          <Text fontWeight="bold" color="cyan.200">MANEUVER NODE {H.node.exec ? '· EXECUTING' : ''}</Text>
          <Text>T-{H.node.inS > 0 ? fmtTime(H.node.inS) : 'now'} · Δv {H.node.dv.toFixed(0)} m/s · burn {fmtTime(H.node.burn)}</Text>
          <Text color="gray.300">Pro {H.node.pro} · Norm {H.node.nor} · Rad {H.node.rad}</Text>
          <Text>Apo {fmtDist(H.node.apoNow)} → {fmtDist(H.node.apo)}</Text>
          <Text>Peri {fmtDist(H.node.periNow)} → {fmtDist(H.node.peri)}</Text>
          <Text color={H.node.enough ? 'green.300' : 'red.300'}>{H.node.enough ? 'Fuel sufficient' : 'NOT ENOUGH Δv'}</Text>
          <Text color="gray.400">I/K pro · J/L rad · 7/8 norm · P/; time · M execute · N remove (Shift ×10)</Text>
        </Box>}
        {H.contacts.length > 0 && !(layoutOn && hudCfg.layout.placements.some((q) => q.id === 'radar' && q.visible)) && <Box {...glass} position="absolute" top="214px" left={2} minW="190px" fontSize="xs" data-testid="contacts">
          <Text className="holo-text" fontWeight={800}>CONTACTS <span style={{ opacity: .6 }}>(T target · F fire)</span></Text>
          {H.contacts.map((c) => <Text key={c.id} color={c.hostile ? 'red.300' : 'cyan.200'} fontWeight={c.sel ? 800 : 400}>{c.sel ? '▶ ' : ''}{c.name} · {fmtDist(c.dist)} · hull {(c.hull * 100).toFixed(0)}%{c.sel ? (c.locked ? ' · LOCKED' : ` · lock ${(c.lock * 100).toFixed(0)}%`) : ''}</Text>)}
        </Box>}
        <Box {...glass} position="absolute" top={2} right={2} w={{ base: '210px', md: '260px' }} fontSize="xs" data-testid="space-nav">
          <Text className="holo-text" fontWeight={800} mb={1}>NAVIGATION</Text>
          <select value={dest} onChange={(e) => setDest(e.target.value)} aria-label="Destination" data-testid="dest-select" style={{ width: '100%', background: 'rgba(8,24,36,.85)', color: '#bff', border: '1px solid rgba(110,235,255,.5)', padding: 4, borderRadius: 4 }}>
            <option value="">Choose destination…</option>
            {options.map(({ b, sites }) => (<optgroup key={b.id} label={b.name}><option value={`body:${b.id}`}>{b.name}: orbit</option>{sites.map((x) => <option key={x.id} value={`site:${x.id}`}>{x.name}</option>)}</optgroup>))}
          </select>
          <Flex gap={1} mt={1}><Button size="xs" className="holo-btn" flex={1} aria-pressed={H.auto} onClick={() => act.current?.engage(!H.auto)} data-testid="autopilot">{H.auto ? 'Cancel autopilot (G)' : 'Engage autopilot (G)'}</Button></Flex>
          <Flex gap={1} mt={1}><Button size="xs" className="holo-btn" flex={1} isDisabled={!dest} onClick={() => act.current?.routeAdd(dest)} data-testid="route-add">+ Add to route</Button><Button size="xs" className="holo-btn" onClick={() => act.current?.routeClear()} isDisabled={!H.route.stops.length}>Clear</Button></Flex>
          {H.route.stops.length > 0 && <Box mt={1} data-testid="route">
            <Text fontWeight="bold" color="cyan.200">ROUTE · {H.route.plan ? `${(H.route.plan.totalDv / 1000).toFixed(1)} km/s · ${fmtTime(H.route.plan.totalDays * 86400)}` : ''}</Text>
            {H.route.names.map((n, i) => { const L = H.route.plan?.legs[i]; return <Text key={i} color={L && !L.ok ? 'red.300' : i === H.route.idx && H.route.on ? 'green.300' : undefined}>{i + 1}. {n}{L ? ` · ${(L.dv / 1000).toFixed(1)} km/s · ${fmtTime(L.days * 86400)}${L.ok ? '' : ' ⚠ ' + L.note}` : ''}</Text>; })}
            <Button size="xs" className="holo-btn" mt={1} w="100%" onClick={() => act.current?.routeFly()} isDisabled={!!H.route.plan && !H.route.plan.feasible} data-testid="route-fly">{H.route.on ? 'Cancel route' : 'Fly route'}</Button>
          </Box>}
          {dest && <><Text mt={1}>Phase: {H.phase}</Text><Text>To go {fmtDist(H.dist)} · ETA {fmtTime(H.eta)}</Text></>}
        </Box>
        <Flex position="absolute" bottom={2} left="50%" transform="translateX(-50%)" gap={1} wrap="wrap" justify="center" maxW="96vw" {...glass} fontSize="xs">
          <Button size="xs" className="holo-btn" onClick={() => act.current?.warp(-1)} aria-label="Slower time warp">−</Button>
          <Text alignSelf="center" minW="64px" textAlign="center" data-testid="warp-label">Warp ×{H.warp.toLocaleString()}</Text>
          <Button size="xs" className="holo-btn" onClick={() => act.current?.warp(1)} aria-label="Faster time warp" isDisabled={H.warp >= H.warpMax}>+</Button>
          {(['free', 'prograde', 'retro', 'radial', 'target'] as Sas[]).map((m) => <Button key={m} size="xs" className="holo-btn" aria-pressed={H.sas === m && !H.auto} onClick={() => act.current?.sas(m)}>{m}</Button>)}
          {[0, 0.5, 1].map((v) => <Button key={v} size="xs" className="holo-btn" onClick={() => act.current?.throttle(v)}>{v * 100}%</Button>)}
          {!immersive && <Button size="xs" className="holo-btn" onClick={onBack}>Hangar</Button>}
        </Flex>
        {qOn && <Box position="absolute" top="30%" left="50%" transform="translateX(-50%)" color="#bff4ff" fontWeight={800} letterSpacing="0.14em" textShadow="0 0 12px #2bd8ff" data-testid="quantum-state">{qOn}</Box>}
        {qMenu && <QuantumMenu onJump={(id) => quantum.current(id)} onClose={() => setQMenu(false)} />}
        {H.toast && <Box {...glass} position="absolute" top={H.landed || H.crashed ? '176px' : '232px'} left="50%" transform="translateX(-50%)" fontSize="sm" role="status" data-testid="space-toast">{H.toast}</Box>}
        {(H.landed || H.crashed) && <Box {...glass} position="absolute" top={H.crashed ? '40%' : '96px'} left="50%" transform="translate(-50%,-50%)" textAlign="center" p={H.crashed ? 4 : 2} data-testid="space-result">
          {H.crashed ? <CrashPanel cause={H.crashed} onRestart={() => act.current?.restart()} onRewind={() => act.current?.rewind()} /> : <><Text className="holo-text" fontSize="lg" fontWeight={800}>Touchdown</Text>{H.landed && <Text fontSize="sm">{H.landed}</Text>}
          <Flex gap={2} mt={2} justify="center"><Text fontSize="xs">O to get out, or throttle up to lift off.</Text></Flex></>}
        </Box>}
        <Text position="absolute" bottom="46px" left={2} maxW="300px" fontSize="10px" color="whiteAlpha.600">W go · S slow · A D turn · Space up · Shift down · L land for me · J quantum jump · H all keys</Text>
      </>}
    
      {out.mode !== 'none' && <>
        {out.prompt && <Box {...glass} position="absolute" bottom="18%" left="50%" transform="translateX(-50%)" fontSize="sm" data-testid="foot-prompt">E · {out.prompt}</Box>}
        <Text position="absolute" bottom="40px" left={3} fontSize="10px" color="whiteAlpha.600" data-testid="foot-help">{out.mode === 'walk' ? 'WASD move · drag or arrows look · Shift run · Space jump · E board' : 'WASD thrust · Space / C up and down · X brake · drag or arrows look · E board'}</Text>
      </>}
      {lifeView.stage !== 'fly' && <>
        <Box position="absolute" top={2} left={2} zIndex={6}><Box className="holo" px={3} py={2} borderRadius="lg" fontSize="sm" data-testid="on-foot">
          <Text className="holo-text" fontWeight={800}>{lifeView.stage === 'vault' ? 'The Vault' : lifeView.stage === 'lift' ? 'Going up' : 'On foot'}</Text>
          <Text fontSize="xs" opacity={0.75}>{lifeView.stage === 'lift' ? 'Ride the lift to the surface' : 'WASD move · drag or arrows look · E use · Shift run'}</Text>
        </Box></Box>
        {!lifeView.ready && <Text position="absolute" top="45%" left="50%" transform="translateX(-50%)" className="holo-text">Waking up…</Text>}
        {lifeView.prompt && !panel && <Button className="holo-btn" position="absolute" bottom="14%" left="50%" transform="translateX(-50%)" onClick={() => lifeAct.current()} data-testid="foot-prompt">E · {lifeView.prompt}</Button>}
      </>}
      {lifeNote && <Box position="absolute" bottom="22%" left="50%" transform="translateX(-50%)" pointerEvents="none" role="status" zIndex={6}><Box className="holo" px={3} py={1} borderRadius="full" fontSize="sm" whiteSpace="nowrap">{lifeNote}</Box></Box>}
      {panel && <Box position="absolute" top="6%" bottom="6%" left="8%" right="8%" overflow="auto" bg="rgba(11,8,24,0.9)" borderRadius="14px" border="1px solid rgba(110,220,255,.45)" zIndex={25} data-testid="base-panel"><Terminal initialTab={panel} onBack={() => setPanel(null)} onFly={() => setPanel(null)} /></Box>}
      {paused && <Box position="fixed" inset={0} zIndex={55} bg="rgba(0,0,0,.6)" display="flex" alignItems="center" justifyContent="center" role="dialog" aria-label="Paused" data-testid="pause">
        <Box className="holo-panel" p={5} minW="260px" textAlign="center" style={{ background: 'linear-gradient(160deg, rgba(8,28,44,.95), rgba(4,14,26,.97))', border: '1px solid rgba(110,220,255,.45)', borderRadius: 14, color: '#d6f4ff' }}>
          <Text fontWeight={800} letterSpacing=".15em" mb={3}>PAUSED</Text>
          <Flex direction="column" gap={2}>
            <Button className="holo-btn" onClick={() => setPaused(false)} data-testid="pause-resume">Resume</Button>
            <Button className="holo-btn" onClick={() => { setPaused(false); setExtras('assists'); }} data-testid="pause-assists">Assists and display</Button>
            <Button className="holo-btn" onClick={() => { setPaused(false); setExtras('log'); }} data-testid="pause-log">Logbook</Button>
            <Button className="holo-btn" onClick={() => { setPaused(false); document.querySelector<HTMLButtonElement>('[data-testid=menu-toggle]')?.click(); }}>Settings and saves</Button>
            {!immersive && <Button className="holo-btn" onClick={() => { setPaused(false); onBack(); }}>Quit to hangar</Button>}
          </Flex>
          <Text fontSize="xs" opacity={0.7} mt={3}>Esc to resume</Text>
        </Box>
      </Box>}
</Box>
  );
}
