// src/components/fly/EarthFlight.tsx
'use client';

import { attachLook } from '@/lib/fly/viewControl';
import { flightModel } from '@/lib/fly/ship/flightModel';
import CompassTape from './CompassTape';
import { gfx } from '@/lib/fly/menu/settings';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { Box, Button, Checkbox, Flex, HStack, Input, Select, Slider, SliderFilledTrack, SliderThumb, SliderTrack, Stack, Text, VisuallyHidden } from '@chakra-ui/react';
import { FiArrowLeft, FiPause } from 'react-icons/fi';
import { usePadFrames } from '@/components/input/usePad';
import { paintReadouts } from '@/lib/fly/ship/readouts';
import ArcGauges from './ArcGauges';
import { createStreaks } from '@/lib/fly/ship/quantumFx';
import OrbitGlobe, { type GlobeData } from './OrbitGlobe';
import { createLife, type LifeView } from './onFoot';
import { clearSpot, isImmersive, saveSpot, takeResume } from '@/lib/fly/game/resume';
import Terminal from './Terminal';
import { takeVaultStart } from '@/lib/fly/base/walker';
import { ExplosionFx } from '@/lib/fly/fx/ExplosionFx';
import { shipExplosionEnergy } from '@/lib/fly/fx/explosion';
import { buttonName } from '@/lib/input/gamepad';
import * as rumble from '@/lib/fly/rumble';
import { Budget } from '@/lib/fly/stream/budget';
import { CameraRig, type ViewMode } from '@/lib/fly/camera';
import { podTargets } from '@/lib/fly/ship/pods';
import { KESTREL, KESTREL_FAST } from '@/lib/fly/ships/specs';
import { NO_INPUT, type FlightInput } from '@/lib/fly/sim/flight';
import { PLACES, placeById } from '@/lib/fly/earth/places';
import { trailDistanceDeg } from '@/lib/fly/earth/geo';
import * as gameCareer from '@/lib/fly/game/career';
import { loadGame, saveGame } from '@/lib/fly/game/store';
import { loadSettings, resolveReducedMotion, updateSettings } from '@/lib/fly/settings';
import { computeWarnings } from '@/lib/fly/warnings';
import { ONBOARDING_DONE, ONBOARDING_STEPS, ONBOARDING_STEPS_TOUCH, nextOnboardingStep } from '@/lib/fly/onboarding';
import { FlightAudio } from '@/lib/fly/audio';
import { type FlightLogEntry, appendLogEntry, loadLog, nearestPlace } from '@/lib/fly/log';
import { type Badge, computeBadges, loadAchievements, recordLanding, recordTick } from '@/lib/fly/achievements';
import { setHandoff, takeHandoff } from '@/lib/fly/sim/handoff';
import { easyEarth, takeLanding } from '@/lib/fly/sim/easy';
import { destinationById } from '@/lib/fly/sim/quantum';
import { FOOT_OFFSET } from '@/lib/fly/sim/flight';
import QuantumMenu from './QuantumMenu';
import JunoBar, { type JunoState } from './JunoBar';
import OpsPanel, { type OpsActions } from './OpsPanel';
import { createEarthOps } from './earthOps';
import type { OpsView } from './spaceOps';
import { SERVICES, refuel as buyFuel } from '@/lib/fly/game/stations';
import { greatCircle, rad } from '@/lib/fly/earth/geo';
import { createTouchRing } from './touchRing';
import HoloMap, { type HoloShip } from './HoloMap';
import { fromEarthFixed } from '@/lib/fly/sim/spaceflight';
import { createMemory } from '@/lib/fly/game/rewind';
import { isRelaxed } from '@/lib/fly/game/ease';
import { orbitView } from '@/lib/fly/hud/orbitGlobe';
import { EARTH_WORLD, coastOrbit, driveAccel, driveEngaged, driveStep, jumpFloor, noseOf, type Phase } from '@/lib/fly/sim/ascent';
import { deepSpaceShip } from '@/lib/fly/sim/handoff';
import TouchControls from './TouchControls';
import { useTouchDevice } from './useLandscape';
import PlaceSearch from './PlaceSearch';

const Minimap = dynamic(() => import('./Minimap'), { ssr: false });

interface Hud {
  lat: number; lon: number; msl: number; agl: number; speed: number; vs: number; heading: number; mach: number; fuel: number; mass: number;
  hullHeat: number; pressure: number; temperature: number; q: number; heat: number; sunElev: number; utc: string; event: string;
  terrainReady: number; underfoot: boolean; offline: boolean; imagery: number; tiles: number; buildings: number; estimated: number; buildingsLoading: boolean; buildingsFailed: boolean; space: boolean; flight: boolean; throttle: number; pitch: number; warp: number; warpMax: number; ap: number | null; pe: number; vOrb: number; vCirc: number; inOrbit: boolean; gForce: number;
}
const EVENT_TEXT = { landed: 'Landed.', rough: 'Rough landing: slow your descent and level out.', crash: 'Hard impact. Back at your last takeoff point.' } as const;

const num = (v: string | null, d: number) => { const n = v === null ? NaN : parseFloat(v); return Number.isFinite(n) ? n : d; };

export default function EarthFlight({ onBack, onSpace }: { onBack: () => void; onSpace?: () => void }) {
  const onSpaceRef = useRef(onSpace); onSpaceRef.current = onSpace;
  const immersive = isImmersive(); // the game itself: no menu exits or teleports
  const host = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<ViewMode>('third');
  const [hud, setHud] = useState<Hud | null>(null);
  const [globe, setGlobe] = useState<GlobeData | null>(null);
  const [hideUi, setHideUi] = useState(false);
  // on foot: in the Vault, riding the lift, or walking around a landed ship (components/fly/onFoot.ts)
  const [lifeView, setLifeView] = useState<LifeView>({ stage: 'fly', prompt: '', ready: true }), [panel, setPanel] = useState<string | null>(null), [lifeNote, setLifeNote] = useState('');
  // the fleet screen may have changed which ship is yours: swap it where it stands
  useEffect(() => { if (panel === null) lifeRef.current?.setShip(loadGame().hangar.selected ?? 'kestrel'); }, [panel]);
  useEffect(() => { window.dispatchEvent(new CustomEvent('fly:onFoot', { detail: lifeView.stage !== 'fly' })); }, [lifeView.stage]);
  const lifeRef = useRef<ReturnType<typeof createLife> | null>(null), useRefAct = useRef<() => void>(() => {}), panelRef = useRef<string | null>(null); panelRef.current = panel;
  // Initial values come from the last saved settings (docs/plan-fly-game-ux.md Phase 1); the lazy initializer runs
  // once, before paint, so there's no flash of the hard-coded defaults before a saved preference "jumps in" later.
  const [settings] = useState(loadSettings);
  const [hoverAssist, setHoverAssist] = useState(settings.hoverAssist);
  const [levelAssist, setLevelAssist] = useState(settings.levelAssist);
  const [buildingsOn, setBuildingsOn] = useState(settings.buildingsOn);
  const [imageryOn, setImageryOn] = useState(settings.imageryOn);
  const [labelsOn, setLabelsOn] = useState(settings.labelsOn);
  const [minimapOn, setMinimapOn] = useState(settings.minimapOn);
  const [reducedMotionPref, setReducedMotionPref] = useState(settings.reducedMotion);
  const [reality, setReality] = useState(settings.reality);
  const [audioMuted, setAudioMuted] = useState(settings.audioMuted);
  const [audioVolume, setAudioVolume] = useState(settings.audioVolume);
  const [voiceVolume, setVoiceVolume] = useState(settings.voiceVolume ?? 0.6);
  const [photoMode, setPhotoMode] = useState(false);
  const [photoFov, setPhotoFov] = useState(0); // 0 = use the view's normal FOV
  const [onboardingStep, setOnboardingStep] = useState(settings.firstFlightDone ? ONBOARDING_DONE : 0);
  const viewSwitchedRef = useRef(false);
  const finalStepShownAtRef = useRef<number | null>(null);
  const [logbookOpen, setLogbookOpen] = useState(false);
  const [logEntries, setLogEntries] = useState<FlightLogEntry[]>([]);
  const [badges, setBadges] = useState<Badge[]>([]);
  const openLogbook = () => { setLogEntries(loadLog().slice().reverse()); setBadges(computeBadges(loadAchievements())); setLogbookOpen(true); };
  const [paused, setPaused] = useState(false);
  const [juno, setJuno] = useState<JunoState | null>(null), [opsView, setOpsView] = useState<OpsView | null>(null), opsAct = useRef<OpsActions | null>(null);
  const [holo, setHolo] = useState(false);
  const [crashInfo, setCrashInfo] = useState<{ speed: number; maxVz: number } | null>(null);
  const [trail, setTrail] = useState<[number, number][]>([]);

  // Persist every toggle on change, in one place, rather than an updateSettings() call scattered across six
  // onChange handlers. Skips the very first render (nothing changed yet - it's exactly what was just loaded).
  const firstPersist = useRef(true);
  useEffect(() => {
    if (firstPersist.current) { firstPersist.current = false; return; }
    updateSettings({ hoverAssist, levelAssist, buildingsOn, imageryOn, labelsOn, minimapOn, reducedMotion: reducedMotionPref, reality, audioMuted, audioVolume, voiceVolume });
  }, [hoverAssist, levelAssist, buildingsOn, imageryOn, labelsOn, minimapOn, reducedMotionPref, reality, audioMuted, audioVolume, voiceVolume]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [placeId, setPlaceId] = useState('zurich');
  useEffect(() => { const id = new URLSearchParams(window.location.search).get('place'); if (id && placeById(id)) setPlaceId(id); }, []);
  const [coords, setCoords] = useState('');
  const [coordError, setCoordError] = useState('');
  // Offline world pack (docs/plan-offline-world.md §11): register the /fly-scoped service worker
  // once on mount (independent of the WebGL scene below), and offer a manual "check for updates"
  // that re-syncs packs/manifest.json whenever the device is online.
  const [packUpdate, setPackUpdate] = useState<'idle' | 'checking' | 'available' | 'current'>('idle');
  const swReg = useRef<ServiceWorkerRegistration | null>(null);
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const { registerFlyServiceWorker } = await import('@/lib/fly/pack/offline');
      const reg = await registerFlyServiceWorker();
      if (!cancelled && reg) swReg.current = reg;
    })();
    return () => { cancelled = true; };
  }, []);
  const checkForUpdates = async () => {
    setPackUpdate('checking');
    const { checkForPackUpdate } = await import('@/lib/fly/pack/offline');
    const { changed } = await checkForPackUpdate(swReg.current);
    setPackUpdate(changed.length ? 'available' : 'current');
  };
  // Game-style UI: the screen stays clear while you fly. Controls help follows the device in use (gone for a controller or touch),
  // the toolbar fades when the pointer is still, and the detailed telemetry is a toggle (T).
  const [inputKind, setInputKind] = useState<'keys' | 'pad'>('keys');
  const [helpOpen, setHelpOpen] = useState(true);
  const [qMenu, setQMenu] = useState(false), quantum = useRef<(id: string) => void>(() => {});
  const [guide, setGuide] = useState<{ agl: number; vUp: number; landing: boolean } | null>(null);
  const [climb, setClimb] = useState<{ phase: Phase; alt: number; speed: number; toOrbit: number } | null>(null);
  const [details, setDetails] = useState(false);
  const [awake, setAwake] = useState(true);
  useEffect(() => { const t = window.setTimeout(() => setHelpOpen(false), 12_000); return () => window.clearTimeout(t); }, []);
  useEffect(() => {
    let t = 0;
    const wake = () => { setAwake(true); window.clearTimeout(t); t = window.setTimeout(() => setAwake(false), 3500); };
    wake();
    window.addEventListener('pointermove', wake); window.addEventListener('pointerdown', wake);
    return () => { window.clearTimeout(t); window.removeEventListener('pointermove', wake); window.removeEventListener('pointerdown', wake); };
  }, []);
  const crashed = crashInfo !== null;
  const flags = useRef({ view, hoverAssist, levelAssist, buildingsOn, imageryOn, labelsOn, paused, reducedMotionPref, crashed, audioMuted, audioVolume, photoMode, photoFov });
  flags.current = { view, hoverAssist, levelAssist, buildingsOn, imageryOn, labelsOn, paused, reducedMotionPref, crashed, audioMuted, audioVolume, photoMode, photoFov };
  const keys = useRef(new Set<string>());
  const pad = useRef<FlightInput>({ ...NO_INPUT });
  const touchInput = useRef<FlightInput>({ ...NO_INPUT });
  const isTouch = useTouchDevice();
  const padActive = useRef(false);
  const actions = useRef<{ holo: () => HoloShip; rewind: () => boolean; moments: () => { at: number; state: unknown }[]; respawn: () => void; flightMode: () => void; warp: (dir: number) => void; view: () => void; teleport: (lat: number, lon: number, hdg: number, alt?: number) => void; timeShift: (h: number | 'now') => void } | null>(null);

  const padLookFn = useRef<(dx: number, dy: number) => void>(() => {});
  usePadFrames(({ pad: p, pressed, dt }) => {
    padActive.current = Math.abs(p.lx) + Math.abs(p.ly) + Math.abs(p.rx) + Math.abs(p.ry) + p.l2 + p.r2 > 0.05 || p.down.l1 || p.down.r1;
    if (padActive.current) setInputKind('pad');
    /* left stick steers (left/right, pitch up/down), right stick looks around, R2 thrust, L2 reverse; hovering, the left stick's up/down climbs and L1/R1 strafe */
    const walking = !!lifeRef.current?.onFoot, hov = !!hud && !hud.flight && !walking, rb = (p.down.r1 ? 1 : 0) - (p.down.l1 ? 1 : 0);
    pad.current = walking ? { collective: 0, forward: -p.ly, strafe: p.lx, yaw: 0, pitch: 0, roll: 0 }
      : { collective: hov ? -p.ly : 0, forward: p.r2 - p.l2, strafe: hov ? rb : 0, yaw: p.lx, pitch: hov ? 0 : p.ly, roll: hov ? 0 : rb + p.lx * 0.5 /* the aircraft banks into a turn on its own */ };
    if (Math.abs(p.rx) + Math.abs(p.ry) > 0.12) padLookFn.current(p.rx * 700 * dt, p.ry * 500 * dt);
    /* buttons: the keyboard's actions, so the pad can do everything the keys can */
    const tap = (key: string) => window.dispatchEvent(new KeyboardEvent('keydown', { key }));
    const KEY: Partial<Record<string, string>> = { circle: 'g', square: 'l', up: 'i', down: 'c', left: ',', right: '.', l3: 'm', r3: 'p', share: 'Tab', options: 'Escape', touchpad: 'k', ps: 'r' };
    rumble.hum(Math.abs(p.r2 - p.l2) + 0.3 * Math.hypot(p.lx, p.ly), 0);
    for (const c of pressed) {
      if (c === 'square' && p.down.l1) tap('y'); /* L1 + □: ride the lift down to the Vault */
      else if (c === 'triangle') actions.current?.view();
      else if (c === 'cross') { if (lifeRef.current && lifeRef.current.stage !== 'fly') useRefAct.current(); else tap('h'); }
      else if (KEY[c]) tap(KEY[c]!);
    }
  });

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let disposed = false, noteTimer = 0;
    let cleanup = () => {};
    (async () => {
      try {
        const THREE = await import('three');
        const [{ buildKestrel }, earth, flight, sim, geo, atmo, sunMod, light, skyMod, loaders, imagery, bl] = await Promise.all([
          import('@/lib/fly/ship/kestrel'),
          import('@/lib/fly/earth/manager'),
          import('@/lib/fly/sim/flight'),
          import('@/lib/fly/sim/earthflight'),
          import('@/lib/fly/earth/geo'),
          import('@/lib/fly/earth/atmosphere'),
          import('@/lib/fly/earth/sun'),
          import('@/lib/fly/earth/lighting'),
          import('@/lib/fly/earth/skyShader'),
          import('@/lib/fly/earth/loaders'),
          import('@/lib/fly/earth/imagery'),
          import('@/lib/fly/earth/buildingsLayer'),
        ]);
        const { loadTerrariumTile } = await import('@/lib/fly/earth/terrarium');
        const { LocalFrame } = await import('@/lib/fly/earth/frame');
        const { Dust } = await import('@/lib/fly/earth/dust');
        const { SkyTraffic } = await import('@/lib/fly/earth/future/traffic');
        const { sonic } = await import('@/lib/fly/fx/sonic');
        const { buildHubKit, hubKitOptions } = await import('@/lib/fly/earth/future/hubkit');
        const { nearestHub, HUBS } = await import('@/lib/fly/earth/hubs');
        const { LIFT_CLEAR_M } = await import('@/lib/fly/earth/buildingsLayer');
        const { geodeticToEcef, enuBasis } = await import('@/lib/fly/earth/geo');
        const { PackSource } = await import('@/lib/fly/pack/reader');
        const { makeOfflineFirstHeightLoader } = await import('@/lib/fly/pack/heights');
        const { makeOfflineFirstImageLoader } = await import('@/lib/fly/pack/imagery');
        void atmo; void flight;
        if (disposed) return;

        const qp = new URLSearchParams(window.location.search);
        const coarse = !!window.matchMedia?.('(pointer: coarse)').matches || qp.get('touch') === '1';
        const canvas = document.createElement('canvas');
        canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none';
        canvas.setAttribute('role', 'img');
        canvas.setAttribute('aria-label', 'The Kestrel flying over the real Earth: terrain from elevation data, sky from atmospheric scattering, cities as 3D boxes.');
        el.prepend(canvas);
        const lowGuess = coarse || qp.get('q') === 'low';
        /* the performance stage the last session ended in (0 full, 1 no shadows or edge smoothing, 2 plus no buildings, 3 plus plain ground): the game remembers what this machine can take */
        let perfStage = (() => { try { const u = new URLSearchParams(window.location.search).get('perf'); if (u !== null) localStorage.setItem('fly.perf', String(+u || 0)); return Math.max(0, Math.min(3, +(localStorage.getItem('fly.perf') ?? 0) || 0)); } catch { return 0; } })(), slowChecks = 0;
        const renderer = new THREE.WebGLRenderer({ canvas, antialias: !lowGuess && perfStage < 1, powerPreference: 'high-performance', logarithmicDepthBuffer: !lowGuess });
        const gl = renderer.getContext();
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const soft = /swiftshader|llvmpipe|software/i.test(ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '');
        const lowQ = soft || lowGuess;
        // Resolution governor: starts modest on weak devices and follows the measured frame time (never below 0.45× or above the device's own ratio).
        const prMax = lowQ ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
        let pr = (soft ? 0.5 : lowQ ? 0.7 : prMax) * gfx().scale;
        renderer.setPixelRatio(pr);
        renderer.shadowMap.enabled = !lowQ && gfx().shadows && perfStage < 1;
        (window as unknown as { __flyInfo?: () => string }).__flyInfo = () => ` | calls ${renderer.info.render.calls} tris ${renderer.info.render.triangles} tex ${renderer.info.memory.textures} geo ${renderer.info.memory.geometries} pr ${pr.toFixed(2)} stage ${perfStage}`; /* what the slow frames were drawing: lag.log */ renderer.shadowMap.type = THREE.PCFShadowMap;
        renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;

        const scene = new THREE.Scene();
        scene.fog = new THREE.FogExp2(0x9fb8d8, 2e-5);
        const camera = new THREE.PerspectiveCamera(55, 1, 0.3, 5e7);
        const sunLight = new THREE.DirectionalLight(0xffffff, 3);
        sunLight.castShadow = !lowQ;
        sunLight.shadow.mapSize.set(1024, 1024);
        Object.assign(sunLight.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 400 });
        sunLight.shadow.bias = -0.0004; sunLight.shadow.normalBias = 0.05;
        const hemi = new THREE.HemisphereLight(0x88aaff, 0x443322, Math.PI);
        scene.add(sunLight, sunLight.target, hemi);

        const sky = skyMod.createSky(lowQ ? 'low' : 'high');
        scene.add(sky.mesh);
        const clouds = (await import('@/lib/fly/earth/clouds')).createClouds(lowQ); scene.add(clouds.mesh);

        const providers = imagery.DEFAULT_PROVIDERS;
        // Street/place names are a label overlay composited onto the satellite tile, live-toggled without rebuilding
        // the loader; like the OSM_STREETS layer in mapLayers.ts, it needs a network, so it wraps the network loader,
        // never the offline pack (the pack's bundled imagery has no matching label data).
        const labelsOnRef = { current: false }; // synced from flags.current every frame, below, like imageryEnabled/buildings.enabled
        const networkLoadImage = loaders.makeLabeledImageLoader(loaders.makeImageLoader(providers), imagery.OSM_LABELS, () => labelsOnRef.current);
        // The offline world pack (docs/plan-offline-world.md) sits behind the network sources: real
        // elevation/imagery wins when reachable, the pack answers instantly with no network at all
        // and silently stands in whenever the network loader fails (offline, blocked, or just slow).
        const terrainPack = new PackSource('/packs/world-terrain.pmtiles');
        const albedoPack = new PackSource('/packs/world-albedo.pmtiles');
        const loadHeights = makeOfflineFirstHeightLoader(terrainPack, loadTerrariumTile);
        const packedImage = makeOfflineFirstImageLoader(albedoPack, networkLoadImage);
        /* nothing real answered (no network, no pack): paint the tile from the made-up world, so the ground is never bare */
        const loadImage: typeof packedImage = async (id, signal) => (await packedImage(id, signal)) ?? (await import('@/lib/fly/earth/procWorld')).procImage(id);
        const thin = lowQ || perfStage >= 1; /* a struggling machine streams less: fewer, coarser tiles, one build a frame, a smaller memory budget */
        const manager = new earth.EarthManager({ loadHeights, loadImage }, { tolerance: thin ? 5 : 3, maxTiles: thin ? 200 : 400, maxConcurrent: thin ? 4 : 5, maxImageConcurrent: thin ? 2 : 3, maxBuildsPerFrame: thin ? 1 : 2, cheapMaterials: thin, budget: new Budget(perfStage >= 2 ? 'low' : 'medium') });
        scene.add(manager.root);
        const hitbox = (await import('@/lib/fly/ship/kestrelHitbox')).kestrelHitbox();
        const buildings = new bl.BuildingsLayer({ fetchJson: bl.localBuildings(bl.overpassFetch, HUBS) as never }, manager.tracker, (la, lo) => manager.field.height(lo, la), lowQ ? 50 : 90, lowQ);
        buildings.reach = lowQ ? 3 : 4;
        scene.add(buildings.root);
        // 2185: flying cars on sky lanes over built-up ground. One draw call; the count is a fraction of the density below.
        const traffic = new SkyTraffic({ count: lowQ ? 200 : 520 }); scene.add(traffic.mesh);

        const dust = new Dust(); scene.add(dust.points);
        const rush = createStreaks(THREE); scene.add(rush.object); const rushDir = new THREE.Vector3(), rushAt = new THREE.Vector3();
        // the district around whichever hub you are near: built once the ground under it is known, dropped when you leave
        let district: { id: string; kit: ReturnType<typeof buildHubKit>; ecef: [number, number, number]; q: import('three').Quaternion } | null = null;
        const placeDistrict = (lat: number, lon: number, t: number) => {
          const near = nearestHub(lat * 180 / Math.PI, lon * 180 / Math.PI);
          if (district && (near.hub.id !== district.id || near.km > 70)) { district.kit.dispose(); district = null; }
          if (!district && near.km < 60) {
            const la = near.hub.lat * Math.PI / 180, lo = near.hub.lon * Math.PI / 180, ground = manager.terrain.height(la, lo);
            if (ground === null) return;
            const b = enuBasis(la, lo), basis = new THREE.Matrix4().makeBasis(new THREE.Vector3(...b.east), new THREE.Vector3(...b.up), new THREE.Vector3(...b.north).negate());
            const kit = buildHubKit(THREE, hubKitOptions(near.hub)); scene.add(kit.group);
            district = { id: near.hub.id, kit, ecef: geodeticToEcef(la, lo, ground), q: new THREE.Quaternion().setFromRotationMatrix(basis) };
          }
          if (!district) return;
          frame.toLocal(district.ecef, district.kit.group.position); district.kit.group.quaternion.copy(frame.qInv).multiply(district.q); district.kit.update(t / 1000);
        };
        // no building stands within 100 m of any lift platform
        const liftSites = HUBS.map((h) => [h.lat, h.lon] as [number, number]);
        buildings.keepOut(liftSites, LIFT_CLEAR_M);
        const audio = new FlightAudio();
        const resumeAudio = () => { audio.resume(); lifeRef.current?.sound.resume(); };
        window.addEventListener('pointerdown', resumeAudio); window.addEventListener('keydown', resumeAudio);
        const selected = loadGame().hangar.selected ?? 'kestrel';
        const loadModel = (id: string) => flightModel(THREE, id, () => buildKestrel({ glass: lowQ ? 'simple' : 'physical', detail: lowQ ? 24 : 56, cheap: lowQ }));
        let model = await loadModel(selected);
        if (disposed) { model.dispose(); return; }
        const kestrelLength = selected === 'kestrel' ? model.length : 10;
        model.root.traverse((o) => { if ((o as import('three').Mesh).isMesh) (o as import('three').Mesh).castShadow = true; });
        scene.add(model.root);

        const params = new URLSearchParams(window.location.search);
        const ship = params.get('perf') === 'stock' ? KESTREL : KESTREL_FAST; // ?perf=stock flies the original, slower numbers
        const startPlace = placeById(params.get('place') ?? '') ?? placeById(loadSettings().homeHub) ?? placeById('zurich')!;
        const start = { lat: num(params.get('lat'), startPlace.lat), lon: num(params.get('lon'), startPlace.lon), hdg: num(params.get('hdg'), startPlace.heading), alt: Math.max(0, num(params.get('alt'), startPlace.alt ?? 0)) };
        const t0Date = params.get('t') ? new Date(params.get('t')!) : new Date();
        let timeOffsetMs = Number.isNaN(t0Date.getTime()) ? 0 : t0Date.getTime() - Date.now();

        const back = takeHandoff('earth'); if (back?.fov) { camera.fov = back.fov; camera.updateProjectionMatrix(); } if (back?.seat) setView('first');
        const resumed = back ? null : takeResume('earth');
        const state = sim.spawnOnGround(start.lat, start.lon, start.hdg, 0, ship);
        const putBack = () => { if (!resumed) return; state.pos.set(...resumed.pos); state.vel.set(...resumed.vel); state.q.set(...resumed.q); state.flightMode = resumed.flightMode; state.gear = resumed.gear; state.landed = resumed.landed; state.propellant = Math.min(resumed.propellant, state.propellant); };
        if (resumed) { putBack(); timeOffsetMs = resumed.timeOffsetMs; setOnboardingStep(ONBOARDING_DONE);
          /* left in orbit: it has been going round ever since */
          if (!resumed.landed && resumed.savedAt && sim.geoOf(state.pos).h > jumpFloor(EARTH_WORLD) * 0.6) { const c = coastOrbit(resumed.pos, resumed.vel, Math.max(0, (Date.now() - resumed.savedAt) / 1000), geo.EARTH.omega); const was = state.pos.clone().normalize(), now = new THREE.Vector3(...c.pos).normalize(); state.pos.set(...c.pos); state.vel.set(...c.vel); state.q.premultiply(new THREE.Quaternion().setFromUnitVectors(was, now)); resumed.pos = c.pos; resumed.vel = c.vel; resumed.q = [state.q.x, state.q.y, state.q.z, state.q.w]; }
        }
        if (back) { // re-entry from deep space: continue the same flight, nose along the airflow, no spawn
          state.pos.set(back.pos[0], back.pos[1], back.pos[2]); state.vel.set(back.vel[0], back.vel[1], back.vel[2]); state.landed = false; state.flightMode = true; state.gear = false;
          const up = state.pos.clone().normalize(), fw = state.vel.clone().normalize(), rt = new THREE.Vector3().crossVectors(fw, up).normalize(), upL = new THREE.Vector3().crossVectors(rt, fw).normalize();
          if (back.nose && back.up) { fw.set(...back.nose).normalize(); rt.crossVectors(fw, new THREE.Vector3(...back.up)).normalize(); upL.crossVectors(rt, fw).normalize(); } state.q.setFromRotationMatrix(new THREE.Matrix4().makeBasis(fw, upL, rt)).normalize(); timeOffsetMs = (back.jd - 2440587.5) * 86400000 - Date.now();
        }
        const frame = new LocalFrame([state.pos.x, state.pos.y, state.pos.z]);
        const rig = new CameraRig('third', { reducedMotion: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches });
        rig.eye = model.eye; rig.chaseScale = Math.max(1, model.length / 8);
        const at = resumed ? sim.geoOf(state.pos) : null;
        let spawnInfo = { ...start, ...(at ? { lat: at.lat * 180 / Math.PI, lon: at.lon * 180 / Math.PI, alt: 0 } : {}), pending: !back }, vaultReady = false;
        const life = createLife({ THREE, scene, frame, terrain: manager.terrain, solids: buildings.solids, shipId: loadGame().hangar.selected ?? 'kestrel', kestrelLength, onShip: (id) => void loadModel(id).then((next) => { if (disposed) { next.dispose(); return; } scene.remove(model.root); model.dispose(); model = next; scene.add(model.root); rig.eye = model.eye; rig.chaseScale = Math.max(1, model.length / 8); model.setFirstPerson(rig.mode === 'first'); }), onView: (v) => { vaultReady = v.ready; setLifeView(v); }, onScreen: setPanel, onHome: (la, lo) => buildings.keepOut([...liftSites, [la, lo]], LIFT_CLEAR_M), say: (text) => { setLifeNote(text); window.clearTimeout(noteTimer); noteTimer = window.setTimeout(() => setLifeNote(''), 4000); } });
        lifeRef.current = life;
        const docks = PLACES.filter((p) => p.id.endsWith('-dock')), hallKeys = new Set<string>(); const hallUp = new THREE.Vector3(0, 1, 0); let hallHid = false, hallYaw = 0, hallPitch = 0, opsCtx: { landed: boolean; place: { id: string; name: string } | null; near: boolean } = { landed: false, place: null, near: false }, fuelNow = 1;
        const ops = createEarthOps({ THREE, scene, places: docks.map((p) => ({ id: p.id, name: p.name, body: 'Earth' })), say: (text) => { setLifeNote(text); window.clearTimeout(noteTimer); noteTimer = window.setTimeout(() => setLifeNote(''), 4000); }, refuel: () => { try { const g = loadGame(), cap = ship.mass.propellant, need = Math.max(0, cap - state.propellant), r = buyFuel(SERVICES.ground!, g.credits, need); if (r.kg < 1) { setLifeNote(g.credits < 2 ? 'No credits for fuel' : 'Tanks are full'); return; } g.credits -= r.cost; state.propellant += r.kg; saveGame(g); setLifeNote(`Refuelled ${Math.round(r.kg)} kg for ${r.cost} cr`); } catch { /* no save */ } } });
        const none = () => { /* the Earth flight has no guns, tower or drill */ };
        opsAct.current = { call: none, hangar: none, fire: none, decoy: none, mine: none, rearm: none, repair: none, accept: ops.accept, drop: ops.drop, loadCrate: ops.loadCrate, sellOre: ops.sellOre, payFine: ops.payFine, refuel: ops.refuel, enter: () => { if (ops.enter()) { hallKeys.clear(); keys.current.clear(); hallYaw = 0; hallPitch = 0; } }, leave: () => { ops.leave(); }, say: (t) => setLifeNote(t) };
        const wantsVault = !back && !resumed && (takeVaultStart() || params.get('start') === 'vault');
        if (resumed) life.resume(resumed);
        useRefAct.current = () => life.interact(camera);
        if (back) life.setHome(start.lat, start.lon, start.hdg);
        let resumedDone = false;
        const announcedRef = { current: false };
        let vaultPending = wantsVault, wasLanded = resumed ? resumed.landed : true, spaceGone = false, savedAt = 0;
        /** Keep the spot you are at, so the life carries on from here next time. */
        const remember = () => {
          if (spawnInfo.pending || spaceGone || !announcedRef.current) return;
          if (flags.current.crashed) { clearSpot(); return; }
          const snap = life.snapshot();
          saveSpot({ scene: 'earth', ...snap, pos: [state.pos.x, state.pos.y, state.pos.z], vel: [state.vel.x, state.vel.y, state.vel.z], q: [state.q.x, state.q.y, state.q.z, state.q.w], flightMode: state.flightMode, gear: state.gear, landed: state.landed, propellant: state.propellant, timeOffsetMs, savedAt: Date.now() });
        };
        window.addEventListener('pagehide', remember); window.addEventListener('beforeunload', remember);
        /** After a crash you wake at home, below the pad. */
        const wake = () => {
          const home = life.snapshot().home ?? { lat: start.lat, lon: start.lon, heading: start.hdg };
          clearSpot(); vaultPending = true; teleport(home.lat, home.lon, home.heading, 0);
        };
        /* drag turns the camera, wheel or pinch zooms, double-click puts it back: in the seat, outside and on foot */
        const inside = () => life.onFoot || rig.mode === 'first';
        const stopLook = attachLook(canvas, { drag: padLookFn.current = (dx: number, dy: number) => { if (ops.inHall) { hallYaw -= dx * 0.006; hallPitch = Math.max(-1.3, Math.min(1.3, hallPitch + dy * 0.006)); return; } if (life.onFoot) life.drag(dx, dy); else rig.view.drag(dx, dy, inside()); }, scale: (k) => rig.view.scale(k, inside()), reset: () => rig.view.reset(inside()) });

        const fit = () => { const r = el.getBoundingClientRect(); renderer.setSize(Math.max(1, r.width), Math.max(1, r.height), false); camera.aspect = r.width / Math.max(1, r.height); camera.updateProjectionMatrix(); };
        fit();
        const ro = new ResizeObserver(fit); ro.observe(el);
        for (const ms of [800, 3500, 9000]) window.setTimeout(() => { try { void (renderer as unknown as { compileAsync?: (s: unknown, c: unknown) => Promise<unknown> }).compileAsync?.(scene, camera)?.catch?.(() => {}); } catch { /* not supported */ } }, ms); // shaders are built while it loads, not on first sight


        const teleport = (lat: number, lon: number, hdg: number, alt = 0) => {
          spawnInfo = { lat, lon, hdg, alt, pending: true };
          Object.assign(state, sim.spawnOnGround(lat, lon, hdg, 0, ship));
          frame.setAnchor([state.pos.x, state.pos.y, state.pos.z]);
          rig.snap(); gearDown = true; gearPos = 1;
          trailBuf.length = 0; setTrail([]); // a new takeoff starts a new trail, not a line across the globe from wherever the last one ended
          flightStartMs = performance.now(); // the logbook's flight-time field (docs/plan-fly-game-ux.md §4) counts from here
        };
        actions.current = {
          moments: () => memory.all(),
          /** For the map: where the ship is, seen from the stars. */
          holo: () => { const e = fromEarthFixed([state.pos.x, state.pos.y, state.pos.z], [state.vel.x, state.vel.y, state.vel.z], (Date.now() + timeOffsetMs) / 86400000 + 2440587.5, deepSpaceShip('kestrel')); return { ref: 'Earth' as const, pos: e.pos, vel: e.vel, jd: e.jd, landed: state.landed }; },
          /** Ten seconds ago, whole again. */
          rewind: () => { const m = memory.back(performance.now() / 1000, 10); if (!m) return false; state.pos.set(...m.pos); state.vel.set(...m.vel); state.q.set(...m.q); state.propellant = m.propellant; state.landed = m.landed; state.gear = m.gear; state.flightMode = m.flightMode; timeOffsetMs = m.timeOffsetMs; landing = false; hullHeat = 0; flags.current.crashed = false; keys.current.clear(); setCrashInfo(null); return true; },
          respawn: () => { if (!immersive) teleport(spawnInfo.lat, spawnInfo.lon, spawnInfo.hdg, 0); else if (flags.current.crashed) wake(); },
          flightMode: () => { state.flightMode = !state.flightMode; state.throttle = 0; },
          // Up steps to the next speed allowed right now and wraps to ×1; down steps back one.
          warp: (dir) => { const i = Math.max(0, WARPS.indexOf(warpNow)); if (dir > 0) { const nx = WARPS[Math.min(WARPS.length - 1, i + 1)]; warpTarget = nx <= warpMax && nx !== warpNow ? nx : 1; } else warpTarget = WARPS[Math.max(0, i - 1)]; },
          view: () => setView((v) => (v === 'first' ? 'third' : 'first')),
          teleport,
          timeShift: (h) => { timeOffsetMs = h === 'now' ? 0 : timeOffsetMs + h * 3600_000; },
        };

        const simple = settings.simpleControls;
        /* the ascent drive: nose up and hold W takes you to orbit, in this same scene */
        const heavy = () => { const d = deepSpaceShip(loadGame().hangar.selected ?? 'kestrel'); return d.dryKg + d.fuelKg; };
        let driving = false, driveMass = heavy(), drivePhase: Phase = 'climb', toOrbit = 0;
        let landing = takeLanding(), height = 0, sink = 0; // one-key landing (L), kept when it began out in space
        /** Pick a place on the quantum map: the deep-space scene flies the jump from wherever you are. */
        const ring = createTouchRing(THREE); scene.add(ring.mesh);
        const memory = createMemory<{ pos: [number, number, number]; vel: [number, number, number]; q: [number, number, number, number]; propellant: number; landed: boolean; gear: boolean; flightMode: boolean; timeOffsetMs: number }>();
        quantum.current = (id: string) => {
          setQMenu(false); const d = destinationById(id);
          if (!d || spawnInfo.pending || flags.current.crashed || life.stage !== 'fly' || !onSpaceRef.current) return;
          const high = sim.geoOf(state.pos).h, floor = jumpFloor(EARTH_WORLD);
          if (high < floor) { setLifeNote(`Quantum jump works above ${floor / 1000} km. You are at ${(high / 1000).toFixed(1)} km: point up and hold W`); window.clearTimeout(noteTimer); noteTimer = window.setTimeout(() => setLifeNote(''), 6000); return; }
          spaceSent = true; spaceGone = true; setHandoff({ kind: 'space', pos: [state.pos.x, state.pos.y, state.pos.z], vel: [state.vel.x, state.vel.y, state.vel.z], jd: (Date.now() + timeOffsetMs) / 86400000 + 2440587.5, jump: id }); onSpaceRef.current();
        };
        const onKeyDown = (e: KeyboardEvent) => {
          if (e.ctrlKey || e.metaKey || e.altKey) return;
          const target = e.target as HTMLElement | null;
          if (target && /^(INPUT|SELECT|TEXTAREA)$/.test(target.tagName)) return;
          if ((e.ctrlKey || e.metaKey) && e.key.length === 1) return; // browser shortcuts (Ctrl+R, Ctrl+Shift+R...) are not game keys: Ctrl+Shift+R must only refresh the page
          const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
          if (ops.inHall) { hallKeys.add(k); return; } /* on your feet in the concourse, the keys are your legs */
          if (panelRef.current) { if (k === 'Escape') setPanel(null); return; }
          if (life.stage !== 'fly' && (k === 'e' || k === 'Enter')) { if (!e.repeat) life.interact(camera); e.preventDefault(); return; }
          if (k === 'v' && life.stage !== 'fly') { if (!e.repeat) life.toggleView(); return; }
          if (life.stage === 'fly' && k === 'y' && !e.repeat) { life.lower(state.landed); return; }
          if (life.stage === 'fly' && (k === 'o' || k === 'g') && !e.repeat) { life.getOut(state.landed); return; }
          if (['w', 'a', 's', 'd', 'q', 'e', ' ', 'Shift', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(k)) { keys.current.add(k); setInputKind('keys'); e.preventDefault(); }
          else if (k === 'l') { if (life.stage === 'fly' && !state.landed && !e.repeat) { landing = !landing; setLifeNote(landing ? 'Landing for you. Any flight key takes over' : 'You have control'); window.clearTimeout(noteTimer); noteTimer = window.setTimeout(() => setLifeNote(''), 4000); } }
          else if (k === 'j') { if (life.stage === 'fly' && onSpaceRef.current && !e.repeat) { keys.current.clear(); setQMenu((v) => !v); } }
          else if (k === 'Tab') { e.preventDefault(); if (life.stage === 'fly') { keys.current.clear(); setHolo(true); } }
          else if (k === 'k') setHelpOpen((v) => !v);
          else if (k === 't') setDetails((v) => !v);
          else if (k === 'v') actions.current?.view();
          else if (k === '1') setView('first');
          else if (k === '3') setView('third');
          else if (k === 'r') actions.current?.respawn();
          else if (k === 'i') setHideUi((v) => !v);
          else if (k === 'c') actions.current?.flightMode();
          else if (k === '.' || k === '>') actions.current?.warp(1);
          else if (k === ',' || k === '<') actions.current?.warp(-1);
          else if (k === 'h') setHoverAssist((v) => !v);
          else if (k === 'm') setMinimapOn((v) => !v);
          else if (k === 'Escape') setPaused((v) => !v);
          else if (k === 'p') { setPhotoMode((v) => !v); setPhotoFov(0); }
          else if (k === '[') actions.current?.timeShift(e.shiftKey ? -6 : -1);
          else if (k === ']') actions.current?.timeShift(e.shiftKey ? 6 : 1);
          else if (k === '{') actions.current?.timeShift(-6);
          else if (k === '}') actions.current?.timeShift(6);
        };
        const onKeyUp = (e: KeyboardEvent) => { hallKeys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key); keys.current.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key); };
        window.addEventListener('keydown', onKeyDown); window.addEventListener('keyup', onKeyUp);
        const onBlur = () => keys.current.clear(); window.addEventListener('blur', onBlur);
        const keyboardInput = (): FlightInput => {
          const k = keys.current, ax = (neg: string, pos: string) => (k.has(pos) ? 1 : 0) - (k.has(neg) ? 1 : 0);
          const collective = (k.has(' ') ? 1 : 0) - (k.has('Shift') ? 1 : 0), forward = ax('s', 'w'), pitch = ax('ArrowUp', 'ArrowDown');
          if (simple) return { collective, forward, strafe: ax('q', 'e'), yaw: Math.max(-1, Math.min(1, ax('a', 'd') + ax('ArrowLeft', 'ArrowRight'))), pitch: -pitch /* ↑ = nose up */, roll: 0 };
          return { collective, forward, strafe: ax('a', 'd'), yaw: ax('q', 'e'), pitch, roll: ax('ArrowLeft', 'ArrowRight') };
        };

        const fx = new ExplosionFx(THREE, scene); let boomAge = 99;
        const boomHere = (speed: number, propellant: number, mass: number, rho: number) => { fx.spawn([shipLocal.x, shipLocal.y, shipLocal.z], [velLocal.x, velLocal.y, velLocal.z], shipExplosionEnergy(mass * 0.7, propellant, Math.min(speed, 300)), mass, rho, Math.floor(Math.random() * 1e6)); boomAge = 0; };
        const v3 = new THREE.Vector3(), sunLocal = new THREE.Vector3(), upLocal = new THREE.Vector3(), shipLocal = new THREE.Vector3(), velLocal = new THREE.Vector3(), qLocal = new THREE.Quaternion();
        const mEcef3 = new THREE.Matrix3(), mInertial = new THREE.Matrix3(), rz = new THREE.Matrix3();
        let lit = light.lightingFor(10, 30), litAt = -1e9, sunE: [number, number, number] = [1, 0, 0], gast = 0, sunAt = -1e9;
        const WARPS = [1, 2, 5, 10, 50];
        let warpTarget = 1, warpNow = 1;
        let warpMax = 1;
        let orbitT = 0; let lastTel: ReturnType<typeof sim.earthTelemetry> | null = null, spaceSent = false, hullHeat = 0, prevMach = 0;
        // vapour cone round the hull near Mach 1
        const coneGeo = new THREE.ConeGeometry(1, 1, 32, 1, true); coneGeo.rotateZ(-Math.PI / 2); /* the ship's nose is +X */ const coneMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
        const vapour = new THREE.Mesh(coneGeo, coneMat); vapour.visible = false; vapour.scale.set(18, 14, 14); scene.add(vapour);
        let announced = false;
        let emaDt = 0.02, govAt = 0, calmSince = 0, lastDown = -1e9, gearPos = 1, gearDown = true;
        let lastView: ViewMode = 'third', eventText = '', eventNote = '', eventUntil = 0, raf = 0, last = performance.now(), hudAt = 0, flightStartMs = performance.now();
        const trailBuf: [number, number][] = []; // flight trail (docs/plan-fly-map-data.md §3): bounded ring buffer, synced to React state on each HUD tick
        const rd = (n: number, d = 0) => Number(n.toFixed(d));

        const loop = (t: number) => {
          raf = requestAnimationFrame(loop);
          if (document.hidden) { last = t; return; }
          const rawDt = (t - last) / 1000;
          const dt = Math.min(0.1, rawDt); last = t;
          const f = flags.current;
          // frame-time governor
          emaDt += (Math.min(0.25, rawDt) - emaDt) * 0.08;
          // Each change reallocates the canvas buffers (a visible hitch), so: step down at once when slow, step up only after a long calm spell, and never within 20 s of a step down.
          if (t - govAt > 1200) {
            govAt = t;
            const prFloor = perfStage >= 3 ? 0.3 : perfStage >= 2 ? 0.35 : 0.45; if (emaDt > 0.036 && pr > prFloor) { pr = Math.max(prFloor, pr * 0.85); renderer.setPixelRatio(pr); fit(); calmSince = t; lastDown = t; }
            else if (emaDt < 0.021 && pr < prMax && t - lastDown > 20000 && t - calmSince > 8000) { pr = Math.min(prMax, pr * 1.1); renderer.setPixelRatio(pr); fit(); calmSince = t; }
            else if (emaDt >= 0.021) calmSince = t;
            /* still slow at the lowest resolution: switch the costly extras off, one stage at a time, and remember it */
            slowChecks = emaDt > 0.05 && pr <= prFloor + 0.05 ? slowChecks + 1 : 0;
            if (slowChecks >= 5 && perfStage < 3) {
              slowChecks = 0; perfStage++; try { localStorage.setItem('fly.perf', String(perfStage)); } catch { /* private mode */ }
              if (perfStage >= 1) renderer.shadowMap.enabled = false;
              setLifeNote(['', 'Performance mode 1: shadows off', 'Performance mode 2: buildings off', 'Performance mode 3: plain ground'][perfStage] + ' (this machine is struggling; Menu > Quality High or ?perf=0 resets)'); window.clearTimeout(noteTimer); noteTimer = window.setTimeout(() => setLifeNote(''), 7000);
            }
          }
          manager.imageryEnabled = f.imageryOn && perfStage < 3; buildings.enabled = f.buildingsOn && perfStage < 2; labelsOnRef.current = f.labelsOn;
          rig.reducedMotion = resolveReducedMotion(f.reducedMotionPref);

          const kin = keyboardInput(), pin = pad.current;
          const tin = touchInput.current;
          const base = padActive.current ? { collective: pin.collective + kin.collective, forward: pin.forward + kin.forward, strafe: pin.strafe + kin.strafe, yaw: pin.yaw + kin.yaw, pitch: pin.pitch + kin.pitch, roll: pin.roll + kin.roll } : kin;
          const input: FlightInput = { collective: base.collective + tin.collective, forward: base.forward + tin.forward, strafe: base.strafe + tin.strafe, yaw: base.yaw + tin.yaw, pitch: base.pitch + tin.pitch, roll: base.roll + tin.roll };

          // First seat on the real ground once the terrain under the spawn point has arrived.
          if (spawnInfo.pending && manager.stats.underfootReady) {
            let gh = Math.max(0, manager.terrain.height(geo.rad(spawnInfo.lat), geo.rad(spawnInfo.lon)) ?? 0);
            if (vaultPending && !(spawnInfo.alt > 0)) { vaultPending = false; gh = life.startInVault(spawnInfo.lat, spawnInfo.lon, spawnInfo.hdg); setOnboardingStep(ONBOARDING_DONE); }
            Object.assign(state, sim.spawnOnGround(spawnInfo.lat, spawnInfo.lon, spawnInfo.hdg, gh, ship));
            if (resumed && !vaultPending && !wantsVault && !resumedDone) { resumedDone = true; putBack(); }
            if (spawnInfo.alt > 0) { const p = geo.geodeticToEcef(geo.rad(spawnInfo.lat), geo.rad(spawnInfo.lon), gh + spawnInfo.alt); state.pos.set(p[0], p[1], p[2]); state.landed = false; }
            frame.setAnchor([state.pos.x, state.pos.y, state.pos.z]); rig.snap();
            spawnInfo.pending = false;
          }
          // Time warp is only allowed where nothing near can hurt the ship: out of the thick air (and never close to the ground).
          {
            const agl = lastTel?.altitudeAgl ?? 0, dens = lastTel?.air.density ?? 1.2, msl = lastTel?.altitudeMsl ?? 0;
            const allowed = msl > 100_000 ? 50 : dens < 1e-3 && agl > 20_000 ? 10 : dens < 0.2 && agl > 5000 ? 2 : 1;
            warpNow = Math.max(1, Math.min(warpTarget, allowed));
            warpMax = allowed;
            if (warpNow > 1) timeOffsetMs += dt * 1000 * (warpNow - 1); // the day and night pass at the same pace
          }
          life.frozen = !!panelRef.current || f.paused;
          if (!spawnInfo.pending && !f.paused && !f.crashed && !f.photoMode && life.stage === 'fly') {
            // Sub-steps proportional to the real frame time (never a fixed 1/60 s quantum): the ship then moves smoothly whatever the frame rate, instead of 1, 2 or 3 steps per frame.
            const n = Math.min(6, Math.max(1, Math.ceil(dt * 60 - 1e-6)));
            let drive = input, rate: number | undefined;
            {
              const g = sim.geoOf(state.pos), foot = FOOT_OFFSET.down, roof = buildings.solids.roofAt(g.lat, g.lon, g.h - foot + 1.5);
              height = g.h - Math.max(0, life.terrain.height(g.lat, g.lon) ?? 0, roof ?? 0) - foot;
              const dot = (u: readonly number[]) => state.vel.x * u[0]! + state.vel.y * u[1]! + state.vel.z * u[2]!;
              sink = dot(g.up);
              if (simple) {
                const fw = v3.set(1, 0, 0).applyQuaternion(state.q), vFwd = state.vel.dot(fw), vRight = state.vel.dot(v3.set(0, 0, 1).applyQuaternion(state.q));
                const c = easyEarth(input, { agl: height, vUp: sink, vFwd, vRight, landed: state.landed, flightMode: state.flightMode, landing });
                if (c.flightMode !== state.flightMode) { state.flightMode = c.flightMode; state.throttle = c.flightMode ? 0.6 : 0; }
                landing = c.landing; drive = c.input; rate = c.climbRate;
              }
            }
            if (simple) {
              const g = sim.geoOf(state.pos), fw = v3.set(1, 0, 0).applyQuaternion(state.q), nose: [number, number, number] = [fw.x, fw.y, fw.z];
              const b = geo.enuBasis(g.lat, g.lon), dot = (u: readonly number[]) => nose[0] * u[0]! + nose[1] * u[1]! + nose[2] * u[2]!;
              const pitchNow = Math.asin(Math.max(-1, Math.min(1, dot(b.up)))), rho = atmo.airAt(g.h).density, speed = state.vel.length();
              const want = { go: input.forward > 0.5, brake: input.forward < -0.5, pitch: Math.max(-1, Math.min(1, input.pitch + input.collective)), yaw: input.yaw };
              const next = driveEngaged(driving, want, { pitch: pitchNow, speed, alt: g.h, agl: height, rho, landed: state.landed, landing }, EARTH_WORLD);
              if (next && !driving) driveMass = heavy();
              if (!next && driving) { state.flightMode = speed > 45; state.throttle = state.flightMode ? 0.6 : 0; state.w.set(0, 0, 0); }
              driving = next;
            } else driving = false;
            if (driving) {
              /* landing from high up: nose down and slow until the ordinary landing can take over */
              let left = dt * warpNow;
              while (left > 1e-6) {
                const h = Math.min(0.05, left); left -= h;
                const g = sim.geoOf(state.pos), b = geo.enuBasis(g.lat, g.lon), fw = v3.set(1, 0, 0).applyQuaternion(state.q);
                const dot = (u: readonly number[]) => fw.x * u[0]! + fw.y * u[1]! + fw.z * u[2]!;
                const pitch = Math.asin(Math.max(-1, Math.min(1, dot(b.up)))), heading = Math.atan2(dot(b.east), dot(b.north));
                const stick = landing ? { go: false, brake: false, pitch: pitch > -0.35 ? -1 : 0, yaw: 0 } : { go: input.forward > 0.5, brake: input.forward < -0.5, pitch: Math.max(-1, Math.min(1, input.pitch + input.collective)), yaw: input.yaw };
                const om = geo.EARTH.omega, env = { up: b.up, east: b.east, north: b.north, spin: [-om * state.pos.y, om * state.pos.x, 0] as [number, number, number], r: state.pos.length(), alt: g.h, agl: g.h - Math.max(0, life.terrain.height(g.lat, g.lon) ?? 0), rho: atmo.airAt(g.h).density, accel: driveAccel(driveMass, EARTH_WORLD), world: EARTH_WORLD };
                const r = driveStep({ vel: [state.vel.x, state.vel.y, state.vel.z], pitch, heading }, stick, env, h);
                state.vel.set(...r.vel); state.pos.addScaledVector(state.vel, h); state.time += h;
                state.q.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(...r.nose), new THREE.Vector3(...noseOf(r.pitch + Math.PI / 2, r.heading, env)), new THREE.Vector3().crossVectors(new THREE.Vector3(...r.nose), new THREE.Vector3(...noseOf(r.pitch + Math.PI / 2, r.heading, env)))));
                state.gForce = r.g; drivePhase = r.phase; toOrbit = r.toOrbit;
                /* in orbit: the Earth scene hands over to the space scene (it used to stop here, at 130 km, with no way on but the jump menu) */
                orbitT = r.phase === 'orbit' ? orbitT + h : 0;
                if (orbitT > 2.5 && !spaceSent && !spaceGone && life.stage === 'fly' && onSpaceRef.current && !flags.current.crashed) { spaceSent = true; spaceGone = true; setHandoff({ kind: 'space', pos: [state.pos.x, state.pos.y, state.pos.z], vel: [state.vel.x, state.vel.y, state.vel.z], jd: (Date.now() + timeOffsetMs) / 86400000 + 2440587.5, seat: flags.current.view === 'first', fov: camera.fov, nose: (() => { const f = new THREE.Vector3(1, 0, 0).applyQuaternion(state.q); return [f.x, f.y, f.z] as [number, number, number]; })(), up: (() => { const f = new THREE.Vector3(0, 1, 0).applyQuaternion(state.q); return [f.x, f.y, f.z] as [number, number, number]; })() }); onSpaceRef.current(); }
              }
              state.w.set(0, 0, 0); state.landed = false; state.gear = false; state.hover = 0; state.main = input.forward > 0.5 ? ship.thrust.main : ship.thrust.main * 0.15; state.mainSigned = state.main; state.throttle = input.forward > 0.5 ? 1 : 0; state.holdAlt = null; state.pitchHold = null;
            } else for (let i = 0; i < n; i++) sim.stepEarth(state, drive, (dt / n) * warpNow, life.terrain, { hoverAssist: simple || f.hoverAssist, levelAssist: simple || f.levelAssist, climbRate: rate, spec: ship, hitbox, solids: buildings.solids });
            if (state.landed) landing = false;
          }
          if (state.landed !== wasLanded) { wasLanded = state.landed; if (wasLanded && life.stage === 'fly' && !state.event?.kind.startsWith('crash')) { setLifeNote('Landed. Press O to get out'); window.clearTimeout(noteTimer); noteTimer = window.setTimeout(() => setLifeNote(''), 5000); } }
          const pendingEvent = state.event; // read before telemetry (below) so logging has both; cleared once tel exists

          // Re-base the render frame near the ship.
          if (frame.needsRebase(state.pos)) {
            frame.toLocal(state.pos, v3);
            frame.setAnchor([state.pos.x, state.pos.y, state.pos.z]);
            rig.shift(v3.negate());
          }

          frame.toLocal(state.pos, shipLocal); frame.quatToLocal(state.q, qLocal); frame.dirToLocal(state.vel, velLocal);
          const tel = sim.earthTelemetry(state, life.terrain, ship, buildings.solids); lastTel = tel;
          // Re-entry heating wears the hull above 60 W/cm2 (the HUD warns from 25); at zero the ship is lost like a crash. Landed or paused: it cools.
          if (isRelaxed()) hullHeat = 0;
          if (life.stage === 'fly' && !f.crashed && !state.landed && tel.altitudeAgl < 600 && tel.altitudeAgl >= 0) { const down = -tel.verticalSpeed, side = Math.sqrt(Math.max(0, state.vel.lengthSq() - tel.verticalSpeed ** 2)); ring.place(shipLocal, upLocal, tel.altitudeAgl, Math.max(6, model.length * 0.6), down <= Math.min(4, ship.landing.maxVz) && side <= 4); } else ring.hide();
          if (!f.crashed && !f.paused) { const wcm2 = tel.heatFlux / 1e4; hullHeat = wcm2 > 60 ? Math.min(1, hullHeat + (wcm2 - 60) * 0.0004 * dt) : Math.max(0, hullHeat - 0.002 * dt); if (hullHeat >= 1) { hullHeat = 0; boomHere(tel.speed, state.propellant, tel.mass, tel.air.density ?? 1.2); setCrashInfo({ speed: tel.speed, maxVz: ship.landing.maxVz }); try { const g = loadGame(); gameCareer.onCrash(g); saveGame(g); } catch { /* ignore */ } } }
          if (pendingEvent) {
            // Logbook + badges (docs/plan-fly-game-ux.md §4): every field here is a number the sim already
            // computed for this touchdown - no separate scoring system.
            const place = nearestPlace(tel.lat, tel.lon, PLACES);
            appendLogEntry({ date: new Date().toISOString(), kind: pendingEvent.kind, touchdownSpeed: pendingEvent.speed, fuelUsedFraction: 1 - tel.fuelFraction, distanceKm: trailDistanceDeg(trailBuf) / 1000, flightTimeS: (t - flightStartMs) / 1000, place });
            if (pendingEvent.kind !== 'crash') recordLanding(place);
            // Career: a landing on a Dock pays the jobs bound for it; a crash fails them (game/career.ts). Saved to localStorage.
            try {
              const g = loadGame(); let note = '';
              if (pendingEvent.kind === 'crash') { const c = gameCareer.onCrash(g); if (g.active.length === 0 && c.fee > 0) note = ` Recovery fee ${c.fee} cr.`; }
              else if (place && place.endsWith('-dock')) { const r = gameCareer.onLanding(g, place, { witnesses: 2, transponderOn: true, patrol: Math.random() < 0.3 }); if (r.messages.length) note = ' ' + r.messages.join(' '); }
              saveGame(g); if (note) eventNote = note;
            } catch { /* the game continues without a save */ }
            if (pendingEvent.kind === 'crash') {
              // A recall card (below) explains what happened and waits for the pilot to dismiss it, instead of the
              // old silent instant respawn - the physics step is gated on f.crashed above, so the ship holds still.
              boomHere(pendingEvent.speed, state.propellant, tel.mass, tel.air.density ?? 1.2); setCrashInfo({ speed: pendingEvent.speed, maxVz: ship.landing.maxVz });
              if (isRelaxed()) window.setTimeout(() => actions.current?.rewind(), 1200);
            } else { eventText = pendingEvent.cause === 'car' ? 'Hit a sky-lane car: keep clear of the traffic lanes.' : pendingEvent.cause === 'building' && pendingEvent.kind === 'rough' ? 'Building strike: ease off and keep clear of the towers.' : EVENT_TEXT[pendingEvent.kind]; eventText += eventNote; eventNote = ''; eventUntil = t + (eventText.length > 60 ? 7000 : 4500); }
            audio.touchdown(pendingEvent.speed, ship.landing.maxVz);
            const severity = Math.min(1, pendingEvent.speed / ship.landing.maxVz);
            rumble.crash(severity);
            navigator.vibrate?.(Math.round(100 + 150 * severity)); // the same real impact severity, for touch devices without a gamepad
            state.event = null;
          }
          model.root.visible = !f.crashed; boomAge += dt; fx.update(dt * (boomAge < 8 ? 0.06 + 0.94 * Math.pow(boomAge / 8, 2) : 1), [0, 0, 0], (v) => v);
          model.root.position.copy(shipLocal); model.root.quaternion.copy(qLocal);
          // Automatic landing gear: down below 15 m above the ground, up (and hidden) above 30 m.
          if (gearDown && tel.altitudeAgl > 30) gearDown = false; else if (!gearDown && tel.altitudeAgl < 15) gearDown = true;
          state.gear = gearDown;
          gearPos += Math.sign((gearDown ? 1 : 0) - gearPos) * Math.min(Math.abs((gearDown ? 1 : 0) - gearPos), dt * 0.8);
          model.setGear(gearPos);
          model.setLift(state.landed ? 0 : state.flightMode ? Math.min(1, tel.hover) : Math.max(0.35, Math.min(1, tel.hover)));
                    model.setPods(podTargets({ hoverN: tel.hoverN, mainN: tel.mainN, yaw: input.yaw, roll: input.roll }, KESTREL.thrust.hover));
          model.setControls({ pitch: input.pitch, yaw: input.yaw, roll: input.roll, throttle: Math.max(0, Math.min(1, Math.max(input.forward, input.collective))) });
          model.update(dt);
          { /* streaks: speed you can see, only where there is something to rush past */
            const v = state.vel, sp = v.length(), thin = Math.max(0, 1 - (lastTel?.altitudeMsl ?? 0) / 90_000);
            frame.toLocal(rushAt.copy(state.pos).add(v), rushDir); frame.toLocal(state.pos, rushAt); rushDir.sub(rushAt).normalize();
            rush.update(dt, camera.position, rushDir, life.onFoot || state.landed ? 0 : Math.min(0.42, Math.max(0, sp - 220) / 3500) * thin); }
          {
            const groundY = shipLocal.y - tel.altitudeAgl - (state.gear ? 2.03 : 1.3);
            dust.update(dt, shipLocal, qLocal, groundY, Math.max(tel.hover, tel.main * 0.5), tel.altitudeAgl, tel.altitudeMsl - tel.altitudeAgl <= 1, Math.min(1, 0.25 + 0.75 * Math.max(0, Math.sin((lit.sunElevation * Math.PI) / 180))));
          }
          if (f.view !== lastView) { rig.setMode(f.view); lastView = f.view; }
          model.setFirstPerson(f.view === 'first' && life.stage === 'fly', renderer.toneMappingExposure); /* out of the seat you see the whole ship */
          rig.floor = -Math.max(0.8, tel.altitudeAgl + 1.2);
          rig.blocked = tel.altitudeAgl < 1200 ? (p) => { const e = frame.toEcef(p), g = sim.geoOf(e); return buildings.solids.sphere(g.lat, g.lon, g.h, 1.5) !== null; } : undefined;
          rig.update(dt, shipLocal, qLocal, velLocal, tel.q, tel.gForce);
          {
            const nose = new THREE.Vector3(1, 0, 0).applyQuaternion(qLocal), alpha = tel.speed > 20 ? nose.angleTo(velLocal) : 0, sx = sonic(tel.mach, prevMach, tel.air.density ?? 0, alpha, tel.speed); prevMach = tel.mach;
            vapour.visible = sx.cone > 0.02; if (vapour.visible) { coneMat.opacity = sx.cone * (0.22 + Math.random() * 0.1); vapour.position.copy(shipLocal); vapour.quaternion.copy(qLocal); }
            if (sx.buffet > 0 && !loadSettings().reducedMotion) { camera.position.x += (Math.random() - 0.5) * sx.buffet * 0.25; camera.position.y += (Math.random() - 0.5) * sx.buffet * 0.25; }
          }
          camera.position.copy(rig.pose.pos); camera.quaternion.copy(rig.pose.quat);
          fuelNow = tel.fuelFraction; ops.frame({ landed: state.landed, place: opsCtx.place, near: opsCtx.near && state.landed }, dt, t / 1000);
          {
            const walk = { fwd: input.forward, side: input.strafe, turn: input.yaw + (padActive.current ? 0 : input.roll) + (keys.current.has('q') ? -1 : 0), look: -input.pitch, run: input.collective < 0 || (padActive.current && Math.hypot(pad.current.strafe, pad.current.forward) > 0.92), jump: input.collective > 0 }; /* on foot the right stick turns you, and pushing the left stick all the way runs */
            if (life.update(dt, t / 1000, walk, camera, state.pos, shipLocal, qLocal, model.root)) { if (camera.near !== 0.1) { camera.near = 0.1; camera.updateProjectionMatrix(); } }
          }
          const targetFov = f.photoMode && f.photoFov > 0 ? f.photoFov : life.onFoot ? 70 * rig.view.lens : rig.fov;
          if (Math.abs(camera.fov - targetFov) > 0.01) { camera.fov = targetFov; camera.near = f.view === 'first' ? 0.05 : 0.3; camera.updateProjectionMatrix(); }
          if (!renderer.capabilities.logarithmicDepthBuffer) {
            // Standard depth buffer (phones): fit near/far to the altitude so the precision goes where the eye is looking.
            const h = Math.max(10, tel.altitudeMsl);
            const far = Math.min(4e7, 1.15 * Math.sqrt(2 * 6371000 * h + h * h) + 160000);
            const near = Math.max(f.view === 'first' ? 0.1 : 0.3, far / 3.2e6);
            if (Math.abs(far - camera.far) / camera.far > 0.05 || Math.abs(near - camera.near) / camera.near > 0.05) { camera.far = far; camera.near = near; camera.updateProjectionMatrix(); }
          }
          camera.updateMatrixWorld();

          // Time, Sun and lighting (the Sun's real position at the chosen instant).
          const now = new Date(Date.now() + timeOffsetMs);
          if (t - sunAt > 500) { sunAt = t; sunE = sunMod.sunEcef(now); gast = sunMod.gastRad(now); }
          const camEcef = frame.toEcef(camera.position, v3);
          const cg = geo.ecefToGeodetic(camEcef.x, camEcef.y, camEcef.z);
          const upE = geo.upAt(cg.lat, cg.lon);
          frame.dirToLocal(sunE, sunLocal).normalize(); frame.dirToLocal(upE, upLocal).normalize();
          const sunElev = (Math.asin(Math.max(-1, Math.min(1, sunLocal.dot(upLocal)))) * 180) / Math.PI;
          const camAlt = Math.max(1, cg.h);
          if (t - litAt > 250) { litAt = t; lit = light.lightingFor(camAlt, sunElev); }
          buildings.facade.uNight.value = bl.nightFactor(sunElev); buildings.facade.uTime.value = t / 1000;
          renderer.toneMappingExposure += (lit.exposure - renderer.toneMappingExposure) * Math.min(1, dt * 1.5);
          sunLight.color.setRGB(lit.sunColor[0], lit.sunColor[1], lit.sunColor[2]);
          sunLight.intensity = lit.sunIntensity;
          sunLight.castShadow = !lowQ && sunElev > 1;
          sunLight.position.copy(shipLocal).addScaledVector(sunLocal, 150); sunLight.target.position.copy(shipLocal);
          hemi.color.setRGB(lit.skyColor[0], lit.skyColor[1], lit.skyColor[2]); hemi.groundColor.setRGB(lit.groundColor[0], lit.groundColor[1], lit.groundColor[2]); hemi.intensity = Math.PI;
          const under = life.under; // inside the Vault the Sun and haze stay outside
          if (under > 0) { sunLight.intensity *= 1 - under; sunLight.castShadow = false; hemi.intensity = Math.PI * (1 - under) + 1.1 * under; renderer.toneMappingExposure = renderer.toneMappingExposure * (1 - under) + 1.1 * under; }
          const fog = scene.fog as import('three').FogExp2;
          fog.color.setRGB(lit.fogColor[0], lit.fogColor[1], lit.fogColor[2]); fog.density = lit.fogDensity * (1 - under);
          sky.mesh.position.copy(camera.position);
          sky.uniforms.uCamUp.value.copy(upLocal); sky.uniforms.uAlt.value = camAlt; sky.uniforms.uSun.value.copy(sunLocal); sky.uniforms.uStars.value = lit.starVisibility;
          mEcef3.setFromMatrix4(frame.basis);
          sky.uniforms.uToEcef.value.copy(mEcef3);
          rz.set(Math.cos(gast), -Math.sin(gast), 0, Math.sin(gast), Math.cos(gast), 0, 0, 0, 1); // inertial = Rz(θ)·ecef
          mInertial.multiplyMatrices(rz, mEcef3); sky.uniforms.uToInertial.value.copy(mInertial);

          // Terrain and cities around the camera / ship.
          manager.pinUnderfoot(tel.lat, tel.lon, tel.altitudeMsl);
          manager.update(frame, camera, [camEcef.x, camEcef.y, camEcef.z], renderer.domElement.height, t);
          clouds.update(camera.position, [camEcef.x, camEcef.y, camEcef.z], frame.basis, Math.sin((lit.sunElevation * Math.PI) / 180), Date.now() / 1000);
          { const w = life.walkerGeo; buildings.update(frame, w ? w.lat * 180 / Math.PI : tel.lat, w ? w.lon * 180 / Math.PI : tel.lon, w ? 2 : tel.altitudeAgl, t, manager.stats.underfootReady); }
          if (t - savedAt > 2000) { savedAt = t; remember(); }
          placeDistrict(tel.lat, tel.lon, t);
          {
            const bst = buildings.stats;
            traffic.update(t / 1000, shipLocal, shipLocal.y - tel.altitudeAgl, tel.lat, tel.lon, tel.altitudeAgl, bst.cells > 0 ? bst.buildings / bst.cells / 220 : 0);
            // Flying cars are solid too: bounce off one (the same lane maths the shader draws), and a hard hit is a 'rough' event or a crash.
            const hitCar = traffic.collide(4);
            if (hitCar && !state.landed) {
              const vL = shipLocal.clone().copy(state.vel).applyMatrix4(frame.inverse);
              const vn = (vL.x - hitCar.vx) * hitCar.nx + vL.y * hitCar.ny + (vL.z - hitCar.vz) * hitCar.nz;
              if (vn < 0) {
                const carN = shipLocal.clone().set(hitCar.nx, hitCar.ny, hitCar.nz);
                vL.addScaledVector(carN, -vn * 1.3);
                state.vel.copy(vL.applyMatrix4(frame.basis));
                if (-vn >= 3 && !state.event) state.event = { kind: -vn >= 12 ? 'crash' : 'rough', speed: -vn, time: state.time, cause: 'car' };
              }
              state.pos.addScaledVector(shipLocal.clone().set(hitCar.nx, hitCar.ny, hitCar.nz).applyMatrix4(frame.basis), hitCar.depth); // push clear of the car
            }
          }

          if (ops.inHall) { const h = (...ks: string[]) => (ks.some((x) => hallKeys.has(x)) ? 1 : 0), you = ops.walk(Math.PI + hallYaw, h('w', 'ArrowUp') - h('s', 'ArrowDown'), h('d', 'ArrowRight') - h('a', 'ArrowLeft'), dt), off = ops.place(shipLocal, hallUp); hallHid = true; model.root.visible = false; camera.position.set(off[0] + you.x, off[1], off[2] + you.z); camera.quaternion.setFromEuler(new THREE.Euler(-hallPitch, hallYaw, 0, 'YXZ')); } else if (hallHid) { hallHid = false; model.root.visible = true; }
          renderer.render(scene, camera);
          if (!announced && !spawnInfo.pending && (!back || manager.stats.underfootReady) && (life.stage !== 'vault' || vaultReady)) { announced = true; announcedRef.current = true; window.dispatchEvent(new CustomEvent('fly:worldReady')); }
          if (t - hudAt > (lowQ ? 300 : 120)) {
            hudAt = t;
            if (state.landed && life.stage === 'fly') { const np = nearestPlace(tel.lat, tel.lon, docks), pl = docks.find((p) => p.id === np); opsCtx = { landed: true, place: pl ? { id: pl.id, name: pl.name } : null, near: !!pl && greatCircle(rad(tel.lat), rad(tel.lon), rad(pl.lat), rad(pl.lon)) < 2500 }; } else opsCtx = { landed: false, place: null, near: false };
            setOpsView(life.stage === 'fly' ? ops.view() : null);
            setGuide(life.stage === 'fly' && !state.landed && !driving && (landing || height < 600) ? { agl: height, vUp: sink, landing } : null);
            if (life.stage !== 'fly' || f.crashed) setJuno(null); else {
              memory.record(t / 1000, () => ({ pos: [state.pos.x, state.pos.y, state.pos.z], vel: [state.vel.x, state.vel.y, state.vel.z], q: [state.q.x, state.q.y, state.q.z, state.q.w], propellant: state.propellant, landed: state.landed, gear: state.gear, flightMode: state.flightMode, timeOffsetMs }));
              const om = geo.EARTH.omega, o = orbitView([state.pos.x, state.pos.y, state.pos.z], [state.vel.x - om * state.pos.y, state.vel.y + om * state.pos.x, state.vel.z], geo.EARTH.mu, geo.EARTH.R, 4), up = state.pos.clone().normalize();
              setJuno({ landed: state.landed, agl: tel.altitudeAgl, speed: state.vel.length(), climb: tel.verticalSpeed, inOrbit: !state.landed && o.clear && o.high !== null && o.low > 90_000, nose: new THREE.Vector3(1, 0, 0).applyQuaternion(state.q).dot(up), body: 'Earth', facing: null, fuel: tel.fuelFraction, hull: 1 - hullHeat, busy: landing, lat: tel.lat, lon: tel.lon, radius: geo.EARTH.R, day: sunElev > 0 });
            }
            if (life.stage === 'fly' && !state.landed) { const rho = tel.air.density ?? 0, q = 0.5 * rho * tel.speed * tel.speed, trans = rho > 0.01 && Math.abs(tel.mach - 1) < 0.15 ? 0.4 : 0; rumble.turbulence(Math.min(1, q / 60000 * 0.7 + trans + Math.max(0, state.gForce - 2) * 0.15)); } /* rough air, the sound barrier and hard turns: the only flying you feel in the pad */
            setClimb(driving && life.stage === 'fly' ? { phase: drivePhase, alt: tel.altitudeMsl, speed: state.vel.length(), toOrbit } : null);
            const bs = buildings.stats;
            if (!spawnInfo.pending) {
              recordTick(tel.mach, tel.altitudeAgl, tel.orbit.inOrbit);
              audio.update({ thrustFraction: Math.max(tel.hover, tel.main), speedMs: tel.speed, muted: f.audioMuted, master: f.audioVolume, density: tel.air.density ?? 1.225, presence: life.stage === 'fly' ? 1 : life.stage === 'surface' ? 0.25 : 0 });
              life.sound.level(f.audioMuted ? 0 : f.audioVolume);
              const last2 = trailBuf[trailBuf.length - 1];
              if (!last2 || Math.hypot(tel.lat - last2[0], tel.lon - last2[1]) > 1e-5) { // skip near-duplicate points (parked on the ground)
                trailBuf.push([tel.lat, tel.lon]);
                if (trailBuf.length > 400) trailBuf.shift();
                setTrail(trailBuf.slice());
              }
            }
            paintReadouts(model.root, { speed: tel.speed, alt: tel.altitudeAgl, vertical: tel.verticalSpeed, throttle: tel.throttle, fuel: tel.fuelFraction, heat: Math.min(1, tel.heatFlux / 6e5), hull: 1 - Math.min(1, hullHeat), mode: life.stage !== 'fly' ? 'parked' : landing ? 'landing' : driving ? 'ascent' : 'flight' });
            if (tel.altitudeMsl > 80_000 && life.stage === 'fly') { const om = geo.EARTH.omega, p = state.pos, v = state.vel; setGlobe({ pos: [p.x, p.y, p.z], vel: [v.x - om * p.y, v.y + om * p.x, v.z], mu: geo.EARTH.mu, radius: geo.EARTH.R, name: 'Earth', sun: [...sunE] }); } else setGlobe(null);
            setHud({ hullHeat,
              lat: rd(tel.lat, 4), lon: rd(tel.lon, 4), msl: tel.altitudeMsl, agl: tel.altitudeAgl, speed: tel.speed, vs: tel.verticalSpeed, heading: tel.heading, mach: tel.mach,
              fuel: tel.fuelFraction, mass: tel.mass, pressure: tel.air.pressure / 1000, temperature: tel.air.temperature - 273.15, q: tel.q / 1000, heat: tel.heatFlux / 1e4, sunElev,
              utc: now.toISOString().slice(0, 16).replace('T', ' ') + ' UTC', event: t < eventUntil ? eventText : '',
              terrainReady: manager.stats.ready, underfoot: manager.stats.underfootReady && !spawnInfo.pending, offline: manager.stats.offline, imagery: manager.stats.imagery, tiles: manager.stats.displayed,
              buildings: bs.buildings, estimated: bs.estimatedShare, buildingsLoading: bs.loading, buildingsFailed: bs.failed > 0 && bs.cells === 0, space: tel.inSpace, flight: tel.flightMode, throttle: tel.throttle,
              pitch: tel.pitch, warp: warpNow, warpMax, ap: tel.orbit.apoapsis, pe: tel.orbit.periapsis, vOrb: tel.orbit.inertialSpeed, vCirc: tel.orbit.circularSpeed, inOrbit: tel.orbit.inOrbit, gForce: tel.gForce,
            });
          }
        };
        raf = requestAnimationFrame(loop);
        setReady(true);
        (window as unknown as { __earth?: unknown }).__earth = { state, manager, buildings, traffic, model, teleport, get lit() { return lit; } };
        cleanup = () => {
          remember(); window.removeEventListener('pagehide', remember); window.removeEventListener('beforeunload', remember);
          cancelAnimationFrame(raf); fx.dispose(); ro.disconnect(); window.removeEventListener('keydown', onKeyDown); window.removeEventListener('keyup', onKeyUp); window.removeEventListener('blur', onBlur);
          window.removeEventListener('pointerdown', resumeAudio); window.removeEventListener('keydown', resumeAudio);
          actions.current = null; delete (window as unknown as { __earth?: unknown }).__earth;
          stopLook(); opsAct.current = null; ops.dispose(); window.clearTimeout(noteTimer); life.dispose(); lifeRef.current = null; model.dispose(); coneGeo.dispose(); coneMat.dispose(); district?.kit.dispose(); dust.dispose(); traffic.dispose(); buildings.dispose(); manager.dispose(); sky.dispose(); renderer.dispose(); canvas.remove(); audio.dispose();
        };
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Earth could not start on this device.');
      }
    })();
    return () => { disposed = true; cleanup(); };
  }, []);

  // On touch devices a blurred backdrop over a canvas that repaints every frame forces the browser to re-blur the live WebGL output each frame (a large, GPU-bound cost on phones), so the panels go slightly more opaque and unblurred instead.
  const glass = { className: 'holo', borderRadius: 'lg' } as const; // every HUD panel is a hologram (HoloStyles.tsx)
  const fmt = (v: number, d = 0) => v.toFixed(d);
  const goPlace = (id: string) => { setPlaceId(id); const p = placeById(id); if (p) actions.current?.teleport(p.lat, p.lon, p.heading); };
  const goCoords = () => {
    const m = coords.trim().match(/^(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)$/);
    if (!m) { setCoordError('Enter latitude, longitude (e.g. 46.02, 7.75)'); return; }
    const lat = parseFloat(m[1]), lon = parseFloat(m[2]);
    if (Math.abs(lat) > 90 || Math.abs(lon) > 180) { setCoordError('Latitude must be within ±90 and longitude within ±180'); return; }
    setCoordError(''); actions.current?.teleport(lat, lon, 0);
  };
  const place = placeById(placeId);
  const flownKm = useMemo(() => trailDistanceDeg(trail) / 1000, [trail]);
  const dismissCrash = () => { setCrashInfo(null); actions.current?.respawn(); };
  // The reality dial (docs/fly/09-physicality-charter.md §1.8) is a starting preset for the assists, not a lock -
  // the checkboxes in the help panel can still be changed afterward. Only the assists are differentiated today;
  // fuel forgiveness and recall-gating per the charter's full Strict description are not built yet.
  const setRealityPreset = (next: typeof reality) => { setReality(next); setHoverAssist(next !== 'strict'); setLevelAssist(next !== 'strict'); };
  const warnings = useMemo(() => (hud ? computeWarnings({ fuel: hud.fuel, gForce: hud.gForce, offline: hud.offline }) : []), [hud]);
  const skipOnboarding = () => { setOnboardingStep(ONBOARDING_DONE); updateSettings({ firstFlightDone: true }); };
  const isFirstViewRender = useRef(true);
  useEffect(() => {
    if (isFirstViewRender.current) { isFirstViewRender.current = false; return; }
    viewSwitchedRef.current = true;
  }, [view]);
  useEffect(() => {
    if (!hud || onboardingStep === ONBOARDING_DONE) return;
    const now = performance.now();
    if (onboardingStep === 4 && finalStepShownAtRef.current === null) finalStepShownAtRef.current = now;
    const next = nextOnboardingStep(onboardingStep, { agl: hud.agl, event: hud.event }, viewSwitchedRef.current, finalStepShownAtRef.current, now, !isTouch);
    if (next !== onboardingStep) { setOnboardingStep(next); if (next === ONBOARDING_DONE) updateSettings({ firstFlightDone: true }); }
  }, [hud, onboardingStep, isTouch]);

  return (
    <Box position="fixed" inset={0} bg="#0a0d14" data-testid="earth" sx={isTouch ? { '& *': { backdropFilter: 'none !important' } } : undefined}>
      <Box ref={host} position="absolute" inset={0} data-testid="earth-canvas" />
      {error && <Flex position="absolute" inset={0} align="center" justify="center" px={6} textAlign="center" bg="#0a0d14"><Text color="content.secondary">Flying over Earth needs WebGL, and this device could not start it ({error}).</Text></Flex>}
      {!ready && !error && <Flex position="absolute" inset={0} align="center" justify="center" pointerEvents="none" bg="#0a0d14"><Text color="content.muted">Spinning up the planet…</Text></Flex>}
      {view === 'first' && <Box position="absolute" inset={0} pointerEvents="none" boxShadow="inset 0 0 160px 40px rgba(0,0,0,0.35)" />}

      {lifeView.stage !== 'fly' && <>
        <Box position="absolute" top={2} left={2} zIndex={6}><Box className="holo" px={3} py={2} borderRadius="lg" fontSize="sm" data-testid="on-foot">
          <Text className="holo-text" fontWeight={800}>{lifeView.stage === 'vault' ? 'The Vault' : lifeView.stage === 'lift' ? 'Going up' : 'On foot'}</Text>
          <Text fontSize="xs" opacity={0.75}>{lifeView.stage === 'lift' ? 'Ride the lift to the surface' : 'WASD move · drag or arrows look · E use · Shift run'}</Text>
        </Box></Box>
        {!lifeView.ready && <Text position="absolute" top="45%" left="50%" transform="translateX(-50%)" className="holo-text">Waking up…</Text>}
        {lifeView.prompt && !panel && <Button className="holo-btn" position="absolute" bottom="14%" left="50%" transform="translateX(-50%)" onClick={() => useRefAct.current()} data-testid="foot-prompt">E · {lifeView.prompt}</Button>}
      </>}
      {guide && <Box position="absolute" bottom="15%" left="50%" transform="translateX(-50%)" pointerEvents="none" zIndex={6} data-testid="landing-guide"><Box className="holo" px={3} py={1} borderRadius="full" fontSize="sm" whiteSpace="nowrap" color={guide.vUp < -Math.max(4, guide.agl * 0.2) ? 'orange.300' : 'green.200'}>{guide.landing ? 'AUTO LAND · ' : ''}height {Math.max(0, guide.agl).toFixed(0)} m · {guide.vUp < -0.3 ? `down ${(-guide.vUp).toFixed(1)}` : guide.vUp > 0.3 ? `up ${guide.vUp.toFixed(1)}` : 'holding'} m/s{guide.landing ? '' : ' · L lands for you'}</Box></Box>}
      {climb && <Box position="absolute" bottom="15%" left="50%" transform="translateX(-50%)" pointerEvents="none" zIndex={6} data-testid="climb-strip"><Box className="holo" px={3} py={1} borderRadius="full" fontSize="sm" whiteSpace="nowrap">{climb.phase === 'orbit' ? 'IN ORBIT' : climb.phase === 'climb' ? 'CLIMBING' : climb.phase === 'insertion' ? 'TURNING INTO ORBIT' : climb.phase === 'braking' ? 'SLOWING' : 'CRUISING'} · {(climb.alt / 1000).toFixed(1)} km · {(climb.speed / 1000).toFixed(2)} km/s{climb.toOrbit > 0 && climb.phase !== 'braking' && climb.phase !== 'cruise' ? ` · orbit in ${Math.floor(climb.toOrbit / 60)}:${String(Math.floor(climb.toOrbit % 60)).padStart(2, '0')}` : climb.phase === 'orbit' ? ' · J to jump · hold ↓ to head down' : ''}</Box></Box>}
      {holo && <HoloMap ship={() => actions.current!.holo()} onJump={(id) => quantum.current(id)} onClose={() => setHolo(false)} />}
      {ready && !photoMode && <JunoBar scene="earth" state={juno} onJump={(id) => quantum.current(id)} moments={() => actions.current?.moments() ?? []} top="56px" />}
      {opsView && !holo && !photoMode && opsAct.current && <OpsPanel v={opsView} a={opsAct.current} />}
      {qMenu && <QuantumMenu onJump={(id) => quantum.current(id)} onClose={() => setQMenu(false)} />}
      {lifeNote && <Box position="absolute" bottom="22%" left="50%" transform="translateX(-50%)" pointerEvents="none" role="status" zIndex={6}><Box className="holo" px={3} py={1} borderRadius="full" fontSize="sm" whiteSpace="nowrap">{lifeNote}</Box></Box>}
      {panel && <Box position="absolute" top="6%" bottom="6%" left="8%" right="8%" overflow="auto" bg="rgba(11,8,24,0.9)" borderRadius="14px" border="1px solid rgba(110,220,255,.45)" zIndex={25} data-testid="base-panel"><Terminal initialTab={panel} onBack={() => setPanel(null)} onFly={() => setPanel(null)} /></Box>}
      {!hideUi && !photoMode && ready && lifeView.stage === 'fly' && (
        <>
          {warnings.length > 0 && (
            <Flex position="absolute" top={3} left="50%" transform="translateX(-50%)" direction="column" align="center" gap={1} pointerEvents="none" zIndex={5} data-testid="earth-warnings">
              {warnings.map((w) => (
                <HStack key={w.id} {...glass} px={3} py={1} spacing={2} borderColor={w.level === 'warning' ? 'red.400' : 'orange.300'} data-testid={`earth-warning-${w.id}`}>
                  <Text as="span" aria-hidden="true" color={w.level === 'warning' ? 'red.300' : 'orange.300'}>{w.level === 'warning' ? '⬤' : '▲'}</Text>
                  <Text fontSize="sm" fontWeight={600} color={w.level === 'warning' ? 'red.200' : 'orange.200'}>{w.text}</Text>
                  <Text fontSize="sm" color="content.secondary">— {w.action}</Text>
                </HStack>
              ))}
            </Flex>
          )}
          <Flex position="absolute" top={3} left={3} direction="column" align="start" gap={2} maxW="calc(100% - 64px)" pointerEvents="none">
            <HStack spacing={2} wrap="wrap" align="start" opacity={awake ? 1 : 0} pointerEvents={awake ? 'auto' : 'none'} transition="opacity 0.4s" _focusWithin={{ opacity: 1, pointerEvents: 'auto' }} data-testid="earth-toolbar">
            {!immersive && <Button size="sm" variant="glass" leftIcon={<FiArrowLeft aria-hidden="true" />} onClick={onBack}>Hangar</Button>}
            <Button size="sm" variant="glass" leftIcon={<FiPause aria-hidden="true" />} onClick={() => setPaused(true)} aria-label="Pause">{isTouch ? '' : 'Pause (Esc)'}</Button>
            {!isTouch && <Button size="xs" variant={packUpdate === 'available' ? 'solid' : 'glass'} colorScheme={packUpdate === 'available' ? 'green' : undefined} isLoading={packUpdate === 'checking'} onClick={() => (packUpdate === 'available' ? window.location.reload() : void checkForUpdates())} data-testid="pack-update-button">
              {packUpdate === 'available' ? 'Offline world updated – reload' : packUpdate === 'current' ? 'Offline world up to date' : 'Check for offline updates'}
            </Button>}
            {!isTouch && <Flex {...glass} px={1} py={1} gap={1} role="group" aria-label="Camera view">
              <Button size="xs" variant={view === 'first' ? 'solid' : 'ghost'} aria-pressed={view === 'first'} onClick={() => setView('first')}>First person</Button>
              <Button size="xs" variant={view === 'third' ? 'solid' : 'ghost'} aria-pressed={view === 'third'} onClick={() => setView('third')}>Third person</Button>
            </Flex>}
            <Button size="sm" variant={hud?.flight ? 'solid' : 'glass'} colorScheme={hud?.flight ? 'orange' : undefined} aria-pressed={!!hud?.flight} onClick={() => actions.current?.flightMode()} data-testid="mode-button">{hud?.flight ? 'Flight mode' : 'Hover mode'}{isTouch ? '' : ' (C)'}</Button>
            {hud && (hud.warpMax > 1 || hud.warp > 1) && <Button size="sm" variant={hud.warp > 1 ? 'solid' : 'glass'} colorScheme={hud.warp > 1 ? 'purple' : undefined} onClick={() => actions.current?.warp(1)} aria-label={`Time warp, now ×${hud.warp}`} data-testid="warp-button">Warp ×{hud.warp}{isTouch ? '' : ' (. ,)'}</Button>}
            {!immersive && <Flex {...glass} px={2} py={1} gap={2} align="center">
              <Select size="xs" w="210px" value={placeId} onChange={(e) => goPlace(e.target.value)} aria-label="Start from a place" data-testid="earth-place">
                {PLACES.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </Select>
              {!isTouch && <Input size="xs" w="150px" placeholder="lat, lon" value={coords} onChange={(e) => setCoords(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') goCoords(); }} aria-label="Go to latitude, longitude" aria-invalid={!!coordError} data-testid="earth-coords" />}
              {!isTouch && <Button size="xs" onClick={goCoords}>Go</Button>}
              {!isTouch && <PlaceSearch glass={glass} onSelect={(la, lo) => actions.current?.teleport(la, lo, 0)} />}
            </Flex>}
          </HStack>
            {coordError && <Text fontSize="xs" color="red.300" role="alert">{coordError}</Text>}
            <Flex direction="column" gap={1} pointerEvents="none" maxW={isTouch ? '240px' : '320px'} fontSize={isTouch ? '10px' : undefined}>
            {hud && !hud.underfoot && !hud.offline && <Text {...glass} px={3} py={1} fontSize="sm" data-testid="earth-loading">Loading the ground under {place?.name.split(',')[0] ?? 'you'}… {fmt(hud.terrainReady * 100)}%</Text>}
            {hud && (() => {
              // One quiet line instead of a box per missing data source (the full wording is the tooltip, and screen readers get it too).
              const notes: string[] = [];
              if (hud.offline) notes.push('terrain is flat sea level');
              if (!isTouch && hud.imagery === 0 && hud.tiles > 0 && imageryOn) notes.push('ground colours are estimated');
              if (!isTouch && hud.buildingsFailed && buildingsOn && hud.agl < 1500) notes.push('no 3D buildings');
              if (!notes.length) return null;
              return <Text {...glass} px={3} py={1} fontSize="xs" color="orange.200" title="Some map data could not be reached from here: the ground may be flat sea level instead of real terrain, with estimated colours and no 3D buildings." data-testid={hud.offline ? 'earth-offline' : 'earth-data-note'}>⚠ Live map data unreachable: {notes.join(' · ')}</Text>;
            })()}
            {hud && hud.buildings > 0 && <Text {...glass} px={3} py={1} fontSize="xs" color="content.muted" data-testid="earth-buildings">{hud.buildings} buildings · year 2185</Text>}
          </Flex>
          </Flex>
          

          {!isTouch && helpOpen && inputKind === 'keys' && <Box {...glass} position="absolute" top={{ base: '130px', md: '56px' }} right={3} p={3} maxW="260px" fontSize="xs" color="content.secondary" data-testid="earth-help">
            <Text fontWeight={700} color="content.primary" mb={1}>Controls</Text>
            {settings.simpleControls ? <>
              <Text><b>W</b> go · <b>S</b> slow and stop · <b>A D</b> turn</Text>
              <Text><b>Space</b> up · <b>Shift</b> down (gentle near the ground)</Text>
              <Text><b>L</b> land for me · <b>J</b> quantum jump anywhere</Text>
              <Text>Let go and the ship stops and holds its height.</Text>
              <Text mt={1} opacity={0.7}><b>Q E</b> sidestep · <b>↑ ↓</b> tilt · <b>V</b> view · <b>R</b> back to takeoff · <b>I</b> hide</Text>
            </> : <>
            <Text><b>Space / Shift</b> climb / descend (airbrake in flight) · <b>W S</b> thrust / retro (throttle lever in flight) · <b>A D</b> strafe</Text>
            <Text><b>Q E</b> yaw · <b>↑ ↓</b> pitch · <b>← →</b> roll · <b>L</b> land · <b>J</b> quantum jump</Text>
            <Text><b>C</b> hover ⇄ flight mode · <b>V</b> view · <b>H</b> assist · <b>R</b> back to takeoff · <b>I</b> hide</Text></>}
            <Text><b>. ,</b> time warp (out of the thick air) · <b>[ ]</b> time of day ∓1 h (<b>Shift</b> ∓6 h)</Text>
            <Text mt={1}>Controller: left stick steers (hover: up/down climbs), right stick looks around, R2 thrust, L2 reverse, L1/R1 roll (strafe in hover) · D-pad down hover ⇄ flight mode, up hide HUD, left/right time warp · {buttonName('cross', 'playstation')} use / hover assist · {buttonName('circle', 'playstation')} autopilot / get out · {buttonName('square', 'playstation')} land for me · {buttonName('triangle', 'playstation')} view · L1+{buttonName('square', 'playstation')} lift down to the Vault · Share map · Options pause · L3 minimap · R3 photo · L1+Options Band.</Text>
            <Flex gap={3} mt={2} wrap="wrap">
              <Checkbox size="sm" isChecked={hoverAssist} onChange={(e) => setHoverAssist(e.target.checked)}>Hover assist</Checkbox>
              <Checkbox size="sm" isChecked={levelAssist} onChange={(e) => setLevelAssist(e.target.checked)}>Level assist</Checkbox>
              <Checkbox size="sm" isChecked={imageryOn} onChange={(e) => setImageryOn(e.target.checked)}>Satellite imagery</Checkbox>
              <Checkbox size="sm" isChecked={buildingsOn} onChange={(e) => setBuildingsOn(e.target.checked)}>Buildings</Checkbox>
              <Checkbox size="sm" isChecked={labelsOn} isDisabled={!imageryOn} onChange={(e) => setLabelsOn(e.target.checked)}>Street names</Checkbox>
              <Checkbox size="sm" isChecked={minimapOn} onChange={(e) => setMinimapOn(e.target.checked)}>Minimap (M)</Checkbox>
            </Flex>
            <Flex gap={1} mt={2} align="center"><Text>Time</Text><Button size="xs" onClick={() => actions.current?.timeShift(-1)} aria-label="One hour earlier">−1 h</Button><Button size="xs" onClick={() => actions.current?.timeShift(1)} aria-label="One hour later">+1 h</Button><Button size="xs" onClick={() => actions.current?.timeShift('now')}>Now</Button></Flex>
          </Box>}

          

          {onboardingStep !== ONBOARDING_DONE && (
            <Flex position="absolute" top={isTouch ? '90px' : '70px'} left="50%" transform="translateX(-50%)" {...glass} px={4} py={2} align="center" gap={3} maxW="min(92vw, 420px)" zIndex={5} data-testid="earth-onboarding">
              <Text fontSize="sm">{(isTouch ? ONBOARDING_STEPS_TOUCH : ONBOARDING_STEPS)[onboardingStep]}</Text>
              <Button size="xs" variant="ghost" onClick={skipOnboarding}>Skip</Button>
            </Flex>
          )}
          <Flex position="absolute" left={3} right={3} bottom={isTouch ? 'auto' : 3} top={isTouch ? '54px' : 'auto'} direction="column" align="center" gap={2} pointerEvents="none" fontSize={isTouch ? 'xs' : undefined}>
            {hud && hud.msl > 20_000 && !climb && (
              <Flex {...glass} px={4} py={1} gap={4} wrap="wrap" justify="center" fontFamily="mono" fontSize="sm" data-testid="earth-orbit">
                <Text>V <b>{fmt(hud.vOrb / 1000, 2)}</b> km/s <Text as="span" color="content.muted">(orbital {fmt(hud.vCirc / 1000, 2)})</Text></Text>
                <Text>AP <b>{hud.ap === null ? 'escape' : fmt(hud.ap / 1000)}</b>{hud.ap === null ? '' : ' km'}</Text>
                <Text>PE <b>{fmt(hud.pe / 1000)}</b> km</Text>
                {hud.inOrbit && <Text color="green.300" fontWeight={700} data-testid="in-orbit">IN ORBIT</Text>}
              </Flex>
            )}
            {hud?.event && <Text {...glass} px={3} py={1} fontSize="sm" data-testid="earth-event">{hud.event}</Text>}
            {hud && hud.heat > 25 && <Text {...glass} px={3} py={1} fontSize="sm" color="orange.200">Re-entry heating {fmt(hud.heat)} W/cm²{hud.heat > 60 ? ` · hull ${Math.round((1 - hud.hullHeat) * 100)}%` : ''}</Text>}
            <Flex direction="column" align="center" gap={1} fontFamily="mono" color="white" textShadow="0 1px 6px rgba(0,0,0,0.9)" data-testid="earth-hud" pointerEvents="auto" cursor="pointer" role="button" tabIndex={0} aria-pressed={details} aria-label="Detailed telemetry (T)" onClick={() => setDetails((v) => !v)} onKeyDown={(e) => { if (e.key === 'Enter') setDetails((v) => !v); }}>
              <Flex align="baseline" gap={{ base: 4, md: 6 }}>
                <Text fontSize="xs" color="whiteAlpha.700">HDG <b>{fmt(hud?.heading ?? 0)}</b>°</Text>
                <Text fontSize={isTouch ? 'xl' : '3xl'} fontWeight={700} lineHeight={1}>
                  <span data-testid="hud-speed">{fmt(hud?.speed ?? 0)}</span><Text as="span" fontSize="xs" fontWeight={400} ml={1} color="whiteAlpha.700">m/s</Text>
                  {hud && hud.mach >= 0.8 && <Text as="span" fontSize="sm" fontWeight={400} ml={2} color="orange.200">M {fmt(hud.mach, 1)}</Text>}
                </Text>
                <Text fontSize="xs" color="whiteAlpha.700">ALT <b data-testid="hud-agl">{hud && hud.agl >= 20_000 ? `${fmt(hud.agl / 1000, 0)} km` : `${fmt(hud?.agl ?? 0, hud && hud.agl < 100 ? 1 : 0)} m`}</b></Text>
              </Flex>
              <Flex gap={3} align="center" aria-hidden="true">
                <Box w={{ base: '90px', md: '140px' }} h="2px" bg="whiteAlpha.300" borderRadius="full"><Box h="100%" w={`${Math.max(0, Math.min(1, hud?.fuel ?? 1)) * 100}%`} bg={(hud?.fuel ?? 1) < 0.15 ? 'red.300' : 'whiteAlpha.800'} borderRadius="full" /></Box>
                {hud?.flight && <Box w={{ base: '50px', md: '80px' }} h="2px" bg="whiteAlpha.300" borderRadius="full"><Box h="100%" w={`${Math.max(0, Math.min(1, hud.throttle)) * 100}%`} bg="orange.300" borderRadius="full" /></Box>}
              </Flex>
              <VisuallyHidden>Fuel {fmt((hud?.fuel ?? 1) * 100)} percent{hud?.flight ? `, throttle ${fmt((hud?.throttle ?? 0) * 100)} percent` : ''}</VisuallyHidden>
              {!isTouch && inputKind === 'keys' && <Text fontSize="10px" color="whiteAlpha.500">K controls · T details</Text>}
            </Flex>
            {details && (
              <Flex direction="column" align="center" gap={2} pointerEvents="auto" data-testid="earth-details-panel">
            <Flex {...glass} px={4} py={2} gap={4} wrap="wrap" justify="center" fontFamily="mono" fontSize="sm" data-testid="earth-details">
              <Text>LAT <b data-testid="hud-lat">{fmt(hud?.lat ?? 0, 4)}</b></Text>
              <Text>LON <b data-testid="hud-lon">{fmt(hud?.lon ?? 0, 4)}</b></Text>
              <Text>ALT <b data-testid="hud-msl">{fmt(hud?.msl ?? 0)}</b> m</Text>
              <Text>AGL <b data-testid="hud-agl-detail">{fmt(hud?.agl ?? 0, 1)}</b> m</Text>
              <Text>SPD <b data-testid="hud-speed-detail">{fmt(hud?.speed ?? 0)}</b> m/s</Text>
              <Text>M <b>{fmt(hud?.mach ?? 0, 2)}</b></Text>
              <Text>V/S <b>{fmt(hud?.vs ?? 0, 1)}</b></Text>
              <Text>HDG <b>{fmt(hud?.heading ?? 0)}</b>°</Text>
              {hud?.flight && <Text>THR <b data-testid="hud-throttle">{fmt(hud.throttle * 100)}</b>%</Text>}
              {hud && (hud.msl > 15_000 || hud.flight) && <Text>PITCH <b data-testid="hud-pitch">{fmt(hud.pitch)}</b>°</Text>}
              <Text>FUEL <b>{fmt((hud?.fuel ?? 1) * 100)}</b>%</Text>
              {flownKm > 0 && <Text>FLOWN <b>{fmt(flownKm, flownKm < 100 ? 1 : 0)}</b> km</Text>}
            </Flex>

            <Flex {...glass} px={4} py={1} gap={4} wrap="wrap" justify="center" fontFamily="mono" fontSize="xs" color="content.muted" data-testid="earth-air">
              <Text>AIR {fmt(hud?.pressure ?? 101.3, 1)} kPa · {fmt(hud?.temperature ?? 15, 0)} °C · q {fmt(hud?.q ?? 0, 1)} kPa</Text>
              <Text>{hud?.utc} · Sun {fmt(hud?.sunElev ?? 0, 0)}°</Text>
              {hud?.space && <Text>IN SPACE</Text>}
            </Flex>
              </Flex>
            )}
          </Flex>
          {globe && !photoMode && <Box position="fixed" right="8px" bottom="72px" zIndex={5} pointerEvents="none" data-testid="orbit-globe"><OrbitGlobe d={globe} /></Box>}
          {hud && lifeView.stage === 'fly' && hud.flight && !photoMode && <Box position="fixed" bottom="44px" left="8px" zIndex={5} style={{ transform: 'scale(0.72)', transformOrigin: 'bottom left', pointerEvents: 'none' }}><ArcGauges d={{ speed: hud.speed, throttle: hud.throttle, fuel: hud.fuel, heat: Math.min(1, hud.heat / 60), hull: 1 - Math.min(1, hud.hullHeat), shield: 1, warp: hud.warp, mode: climb ? 'ascent' : 'flight' }} /></Box>}
          {hud && <Box position="fixed" top="8px" left="50%" zIndex={8} style={{ transform: 'translateX(-50%)', pointerEvents: 'none' }}><CompassTape heading={hud.heading} /></Box>}
          {minimapOn && hud && <Minimap lat={hud.lat} lon={hud.lon} heading={hud.heading} agl={hud.agl} glass={glass} trail={trail} onSelectPlace={immersive ? () => {} : (la, lo) => actions.current?.teleport(la, lo, 0)} />}
        </>
      )}
      {crashInfo && ready && (
        <Flex position="absolute" inset={0} align="center" justify="center" bg="blackAlpha.700" zIndex={21} data-testid="earth-recall">
          <Box {...glass} p={6} w="min(92vw, 400px)" role="dialog" aria-modal="true" aria-label="The ship was recalled">
            <Text fontWeight={700} fontSize="lg" mb={2} color="red.300">Recalled to the last takeoff point</Text>
            <Text fontSize="sm" color="content.secondary" mb={4}>
              Touchdown at {fmt(crashInfo.speed, 1)} m/s exceeded the gear&apos;s rated {fmt(crashInfo.maxVz, 1)} m/s sink rate.
            </Text>
            <Button onClick={dismissCrash} autoFocus>Back to takeoff</Button>
            <Button ml={2} variant="ghost" onClick={() => actions.current?.rewind()} data-testid="earth-rewind">Go back 10 seconds</Button>
          </Box>
        </Flex>
      )}
      {logbookOpen && ready && (
        <Flex position="absolute" inset={0} align="center" justify="center" bg="blackAlpha.700" zIndex={22} data-testid="earth-logbook">
          <Box {...glass} p={6} w="min(92vw, 480px)" maxH="80vh" overflowY="auto" role="dialog" aria-modal="true" aria-label="Logbook">
            <Text fontWeight={700} fontSize="lg" mb={3}>Logbook</Text>
            <Text fontSize="sm" fontWeight={600} color="content.secondary" mb={1}>Badges</Text>
            <Stack spacing={1} mb={4}>
              {badges.map((b) => (
                <HStack key={b.id} justify="space-between" fontSize="sm">
                  <Text color={b.achieved ? 'content.primary' : 'content.muted'}>{b.achieved ? '✓' : '○'} {b.label}</Text>
                  {b.progress && <Text color="content.muted" fontSize="xs">{b.progress}</Text>}
                </HStack>
              ))}
            </Stack>
            <Text fontSize="sm" fontWeight={600} color="content.secondary" mb={1}>Recent flights</Text>
            {logEntries.length === 0 && <Text fontSize="sm" color="content.muted" mb={3}>No landings recorded yet.</Text>}
            <Stack spacing={2} mb={4} fontSize="xs" fontFamily="mono">
              {logEntries.slice(0, 10).map((e, i) => (
                <HStack key={i} justify="space-between" color={e.kind === 'crash' ? 'red.300' : e.kind === 'rough' ? 'orange.300' : 'content.secondary'}>
                  <Text>{e.kind.toUpperCase()} {e.place ? `· ${placeById(e.place)?.name.split(',')[0] ?? e.place}` : ''}</Text>
                  <Text>{fmt(e.touchdownSpeed, 1)} m/s · {fmt(e.distanceKm, 0)} km · {fmt(e.flightTimeS / 60, 1)} min</Text>
                </HStack>
              ))}
            </Stack>
            <Button onClick={() => setLogbookOpen(false)}>Close</Button>
          </Box>
        </Flex>
      )}
      {paused && ready && !crashed && !logbookOpen && (
        <Flex position="absolute" inset={0} align="center" justify="center" bg="blackAlpha.700" zIndex={20} data-testid="earth-pause">
          <Box {...glass} p={6} w="min(92vw, 360px)" role="dialog" aria-modal="true" aria-label="Paused">
            <Text fontWeight={700} fontSize="lg" mb={4}>Paused</Text>
            <Stack spacing={4} mb={2}>
              <Button onClick={() => setPaused(false)} autoFocus>Resume</Button>
              <Box>
                <Text fontSize="sm" color="content.secondary" mb={1}>Comfort</Text>
                <Select size="sm" value={reducedMotionPref} onChange={(e) => setReducedMotionPref(e.target.value as typeof reducedMotionPref)} aria-label="Reduced motion">
                  <option value="auto">Reduced motion: follow system setting</option>
                  <option value="on">Reduced motion: on</option>
                  <option value="off">Reduced motion: off</option>
                </Select>
              </Box>
              <Box>
                <Text fontSize="sm" color="content.secondary" mb={1}>Reality</Text>
                <Select size="sm" value={reality} onChange={(e) => setRealityPreset(e.target.value as typeof reality)} aria-label="Reality preset">
                  <option value="cinematic">Cinematic — assists on</option>
                  <option value="physical">Physical — assists on (default)</option>
                  <option value="strict">Strict — assists off</option>
                </Select>
                <Text fontSize="xs" color="content.muted" mt={1}>Sets Hover assist and Level assist; you can still toggle either one in Controls afterward.</Text>
              </Box>
              <Box>
                <HStack justify="space-between" mb={1}>
                  <Text fontSize="sm" color="content.secondary">Audio</Text>
                  <Checkbox size="sm" isChecked={audioMuted} onChange={(e) => setAudioMuted(e.target.checked)}>Mute</Checkbox>
                </HStack>
                <Slider aria-label="Audio volume" value={audioVolume} min={0} max={1} step={0.05} onChange={setAudioVolume} isDisabled={audioMuted}>
                  <SliderTrack><SliderFilledTrack /></SliderTrack>
                  <SliderThumb />
                </Slider>
                <Text fontSize="sm" color="content.secondary" mt={2} mb={1}>Wren's voice</Text>
                <Slider aria-label="Wren voice volume" value={voiceVolume} min={0} max={1} step={0.05} onChange={setVoiceVolume} isDisabled={audioMuted}>
                  <SliderTrack><SliderFilledTrack /></SliderTrack>
                  <SliderThumb />
                </Slider>
              </Box>
              <Button variant="outline" onClick={() => { setPaused(false); setPhotoMode(true); setPhotoFov(0); }}>Photo mode</Button>
              <Button variant="outline" onClick={openLogbook}>Logbook</Button>
              {!immersive && <Button variant="outline" onClick={onBack}>Exit to hangar</Button>}
            </Stack>
            <Text fontSize="xs" color="content.muted">Esc to resume · the ship holds its position while paused</Text>
          </Box>
        </Flex>
      )}
      {isTouch && ready && !photoMode && <TouchControls input={touchInput} actions={() => actions.current} />}
      {photoMode && ready && (
        <Flex position="absolute" bottom={3} left="50%" transform="translateX(-50%)" align="center" gap={3} {...glass} px={4} py={2} data-testid="earth-photo-bar">
          <Text fontSize="xs" color="content.secondary">Photo mode · frozen</Text>
          <Box w="140px">
            <Slider aria-label="Field of view" value={photoFov || 55} min={20} max={110} step={1} onChange={setPhotoFov}>
              <SliderTrack><SliderFilledTrack /></SliderTrack>
              <SliderThumb />
            </Slider>
          </Box>
          <Button size="xs" onClick={() => { setPhotoMode(false); setPhotoFov(0); }}>Exit (P)</Button>
        </Flex>
      )}
      <VisuallyHidden role="status" aria-live="polite">{hud?.event ?? ''}</VisuallyHidden>
      <VisuallyHidden role="status" aria-live="polite">{warnings.map((w) => `${w.text}: ${w.action}`).join('. ')}</VisuallyHidden>
    </Box>
  );
}
