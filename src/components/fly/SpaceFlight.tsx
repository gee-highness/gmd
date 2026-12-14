// src/components/fly/SpaceFlight.tsx
// The deep-space half of the seamless flight: renders whichever world rules the ship (sphere + procedural terrain patch near the ground, atmosphere, sky),
// every other body and the Sun at their true angular size, and carries the cockpit (destination autopilot, time warp, attitude hold, ETA, fuel). It runs
// the continuous solar-system simulation (sim/spaceflight.ts) and hands the ship to/from the detailed Earth scene without any loading screen.
'use client';

import { gfx } from '@/lib/fly/menu/settings';
import ArcGauges from './ArcGauges';
import CrashPanel from './CrashPanel';
import React, { useEffect, useMemo, useRef, useState } from 'react';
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
import { buildStation, stationColliders, stationFor } from '@/lib/fly/ship/stations';
import { sharedTextures } from '@/lib/fly/gfx/pbr';
import { setupLook } from '@/lib/fly/gfx/env';
import { loadShipModel } from '@/lib/fly/ship/models';
import { spawnContacts, stepLock, applyHit, nearest, detected, type Contact } from '@/lib/fly/sim/contacts';
import { installErrorLog } from '@/lib/fly/errorlog';
import { Box, Button, Flex, Text } from '@chakra-ui/react';
import { BODIES, type BodyId, airDensity, bodyById } from '@/lib/fly/worlds/bodies';
import { autoLand, matchVelocity as matchVel, speedLimiter } from '@/lib/fly/sim/assists';
import { type V3, bodyFrame, helioPos, norm, radiusOf, relState, unit, muOf, dot } from '@/lib/fly/worlds/frames';
import { SITES, siteById, sitesOn } from '@/lib/fly/worlds/sites';
import { WARPS, bodyTexture, etaSeconds, latLonSphere, patchHalf, placeFar, terrainPatch, warpLimit } from '@/lib/fly/worlds/render';
import { type SpaceEvent, type SpaceState, EARTH_HANDOVER_DOWN, G0, fromEarthFixed, shipMass, stepSpace, suggestDt, surfaceOf, surfacePoint, toEarthFixed } from '@/lib/fly/sim/spaceflight';
import { type Target, circularise, autopilot, distanceToGo, maxAccelOf, targetState } from '@/lib/fly/sim/autopilot';
import { careerDo, loadGame, logEvent, saveGame } from '@/lib/fly/game/store';
import { ACHIEVEMENTS, bump as cBump, fly as cFly, visit as cVisit } from '@/lib/fly/game/progress';
import HudRoot from './HudRoot';
import { contextFrom, layoutFor, newProfile, PRESET_IDS, presetLayout } from '@/lib/fly/hud/layout';
import type { Tele } from '@/lib/fly/hud/telemetry';
import { afterTrip, completeLoyalty, payWages, perks as crewPerks } from '@/lib/fly/game/crew';
import { deepSpaceShip, setHandoff, takeHandoff } from '@/lib/fly/sim/handoff';
import { jdFromUnixMs } from '@/lib/astro/julian';

type Sas = 'free' | 'prograde' | 'retro' | 'radial' | 'target';
interface Hud {
  route: { stops: string[]; plan: RoutePlan | null; idx: number; on: boolean; names: string[] };
  aids: { threat: null | { name: string; tca: number; miss: number; rel: number }; salv: null | { name: string; range: number; rel: number; ok: boolean; reason: string; total: number }; debris: number; near: null | { name: string; kind: string; range: number; rel: number }; rdv: string; app: Approach | null; scoop: (ScoopState & { on: boolean; fuel: number }) | null; scan: null | { cov: number; probes: number; inRange: boolean; ceiling: number; found: string[] } };
  map: null | { cur: MapPath; after: MapPath | null; node: [number, number] | null; rBody: number };
  node: null | { inS: number; dv: number; burn: number; pro: number; nor: number; rad: number; apo: number; peri: number; period: number; exec: boolean; enough: boolean; apoNow: number; periNow: number };
  quad: [number, number, number, number]; ref: string; alt: number; speed: number; vspeed: number; fuel: number; dv: number; throttle: number; warp: number; warpMax: number; auto: boolean; sas: Sas;
  mode: 'SCM' | 'NAV'; spool: number; pending: boolean; power: [number, number, number]; gforce: number; rcs: number; cabinKpa: number; crewTimer: number; cargoSecured: boolean; cargoLoose: number; heat: number; shield: number; hull: number; overheated: boolean; contacts: { id: string; name: string; dist: number; lock: number; locked: boolean; hostile: boolean; hull: number; sel: boolean }[]; fireReady: boolean; stationName: string; stn: { d: number; v: number } | null; dist: number; eta: number; phase: string; landed: string | null; crashed: string | null; toast: string; date: string; lowFuel: boolean;
}
const num = (v: string | null, d: number) => { const n = v === null ? NaN : Number(v); return Number.isFinite(n) ? n : d; };
export const fmtDist = (m: number) => !Number.isFinite(m) ? '—' : Math.abs(m) < 1e4 ? `${m.toFixed(0)} m` : Math.abs(m) < 1e7 ? `${(m / 1000).toFixed(1)} km` : Math.abs(m) < 1.5e10 ? `${(m / 1e6).toFixed(1)} Mm` : `${(m / 1.495978707e11).toFixed(2)} AU`;
export const fmtSpeed = (v: number) => Math.abs(v) < 1e4 ? `${v.toFixed(1)} m/s` : `${(v / 1000).toFixed(1)} km/s`;
export const fmtTime = (s: number) => !Number.isFinite(s) ? '—' : s < 90 ? `${s.toFixed(0)} s` : s < 5400 ? `${(s / 60).toFixed(0)} min` : s < 172800 ? `${(s / 3600).toFixed(1)} h` : `${(s / 86400).toFixed(1)} days`;
const targetOf = (id: string): Target | null => { if (id.startsWith('body:')) { const b = id.slice(5) as BodyId, R = bodyById(b).radiusKm * 1000; return { kind: 'body', id: b, standoffM: Math.max(300_000, 0.15 * R) }; } if (id.startsWith('site:') && siteById(id.slice(5))) return { kind: 'site', siteId: id.slice(5) }; return null; };

export default function SpaceFlight({ onBack, onEarth }: { onBack: () => void; onEarth: () => void }) {
  const host = useRef<HTMLDivElement>(null), brk = useRef<HTMLDivElement>(null), pro = useRef<HTMLDivElement>(null);
  const [hud, setHud] = useState<Hud | null>(null);
  const [dest, setDest] = useState('');
  const pausedRef = useRef(false); const [paused, setPausedS] = useState(false); const setPaused = (v: boolean) => { pausedRef.current = v; setPausedS(v); };
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented) setPaused(!pausedRef.current); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, []);
  const [perf, setPerf] = useState<{ fps: number; ms: number; calls: number; tris: number; tier: string } | null>(null); const perfOn = useRef(false); const [help, setHelp] = useState(false); const [perfShown, setPerfShown] = useState(false);
  const act = useRef<{ mode: (m: 'SCM' | 'NAV') => void; pips: (i: 0 | 1 | 2) => void; engage: (on: boolean) => void; sas: (m: Sas) => void; throttle: (v: number) => void; warp: (d: number) => void; restart: () => void; setDest: (id: string) => void; routeAdd: (id: string) => void; routeClear: () => void; routeFly: () => void } | null>(null);
  const options = useMemo(() => BODIES.filter((b) => b.id !== 'Earth' || true).map((b) => ({ b, sites: sitesOn(b.id) })), []);
  useEffect(() => { act.current?.setDest(dest); }, [dest]);
  // Juno (the Band) drives the autopilot through window events: { kind: 'course', dest } | { kind: 'engage', on } | { kind: 'warp', dir }
  useEffect(() => { const h = (e: Event) => { const d = (e as CustomEvent<{ kind: string; dest?: string; on?: boolean; dir?: number }>).detail; if (d.kind === 'course' && d.dest) setDest(d.dest); else if (d.kind === 'engage') window.setTimeout(() => act.current?.engage(!!d.on), 50); else if (d.kind === 'warp') act.current?.warp(d.dir ?? 1); }; window.addEventListener('fly:cmd', h); return () => window.removeEventListener('fly:cmd', h); }, []);
  useEffect(() => { try { return installErrorLog(window.localStorage); } catch { return undefined; } }, []);

  useEffect(() => {
    const el = host.current; if (!el) return; let dispose = () => {}; let dead = false;
    void (async () => {
      const THREE = await import('three'); if (dead) return;
      const params = new URLSearchParams(window.location.search);
      const canvas = document.createElement('canvas'); canvas.style.cssText = 'width:100%;height:100%;display:block;touch-action:none'; el.appendChild(canvas);
      const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, logarithmicDepthBuffer: true, powerPreference: 'high-performance' });
      renderer.setPixelRatio(gfx(window.devicePixelRatio || 1).pr); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
      const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(55, 1, 0.5, 1e9);
      let envH: { dispose(): void } | null = null; void setupLook(THREE, renderer, scene, { intensity: 0.25, exposure: 1.1 }).then((h) => { if (alive) envH = h; else h.dispose(); });
      const fit = () => { const r = el.getBoundingClientRect(); renderer.setSize(Math.max(1, r.width), Math.max(1, r.height), false); camera.aspect = r.width / Math.max(1, r.height); camera.updateProjectionMatrix(); };
      fit(); const ro = new ResizeObserver(fit); ro.observe(el);

      // ── state ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
      let shipId = 'kestrel', crewP = crewPerks([]); try { const g0 = loadGame(); shipId = g0.hangar.selected; crewP = crewPerks(g0.crew ?? []); } catch { /* default ship */ }
      const TORCH_SHIP = deepSpaceShip(shipId), ship = { ...TORCH_SHIP };
      const fromEarth = takeHandoff('space'), startH = takeHandoff('start');
      const startAt = (body: BodyId, altKm: number, jd: number): SpaceState => { const r = radiusOf(body) + altKm * 1000, vc = Math.sqrt(muOf(body) / r), sd = unit(helioPos(body, jd).map((x) => -x) as V3), side = unit([-sd[1], sd[0], 0]); // start over the sunlit side, moving along the terminator
        const rd = unit([sd[0] * 0.8 + side[0] * 0.6, sd[1] * 0.8 + side[1] * 0.6, 0.15]), vd = unit([-rd[1], rd[0], 0]); return { jd, ref: body, pos: [rd[0] * r, rd[1] * r, rd[2] * r], vel: [vd[0] * vc, vd[1] * vc, 0], ship: { ...TORCH_SHIP }, landed: null }; };
      const nowJd = () => jdFromUnixMs(Date.now());
      const bodyParam = params.get('at') as BodyId | null;
      const initial = (): SpaceState => fromEarth ? fromEarthFixed(fromEarth.pos, fromEarth.vel, fromEarth.jd, ship) : startH ? startAt(startH.body as BodyId, startH.altKm, startH.jd) : startAt(bodyParam && BODIES.some((b) => b.id === bodyParam) ? bodyParam : 'Earth', num(params.get('alt'), 400), nowJd());
      const s: SpaceState = initial(); let spawn0 = { ref: s.ref, pos: [...s.pos] as V3, vel: [...s.vel] as V3 };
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
      const cgroup = new THREE.Group(); scene.add(cgroup); const cmesh = new Map<string, import('three').Mesh>();
      // Co-orbiting station (primitives): a ring, hub and spokes 6 km ahead on the starting orbit; dock within 80 m and 3 m/s to refuel and repair.
      const stn = { on: s.ref !== 'Sun' && !!s.pos, ref: s.ref, jd0: s.jd, r0: norm(s.pos), h: unit([s.pos[1] * s.vel[2] - s.pos[2] * s.vel[1], s.pos[2] * s.vel[0] - s.pos[0] * s.vel[2], s.pos[0] * s.vel[1] - s.pos[1] * s.vel[0]] as V3), p0: [...s.pos] as V3, n: Math.sqrt(muOf(s.ref as BodyId) / Math.pow(norm(s.pos), 3)), docked: false };
      const stnAt = (jd: number): { pos: V3; vel: V3 } => { const ph = 6000 / stn.r0 + stn.n * (jd - stn.jd0) * 86400, c = Math.cos(ph), sn = Math.sin(ph), k = stn.h, v = stn.p0; const kv = dot(k, v); const cr: V3 = [k[1] * v[2] - k[2] * v[1], k[2] * v[0] - k[0] * v[2], k[0] * v[1] - k[1] * v[0]]; const pos: V3 = [v[0] * c + cr[0] * sn + k[0] * kv * (1 - c), v[1] * c + cr[1] * sn + k[1] * kv * (1 - c), v[2] * c + cr[2] * sn + k[2] * kv * (1 - c)]; const vel: V3 = [(k[1] * pos[2] - k[2] * pos[1]) * stn.n, (k[2] * pos[0] - k[0] * pos[2]) * stn.n, (k[0] * pos[1] - k[1] * pos[0]) * stn.n]; return { pos, vel }; };
      const stnDef = stationFor(String(s.ref)); const stnGroup = buildStation(THREE, stnDef.kind); scene.add(stnGroup);
      let heatEase = false, eased = false; let flightT0 = performance.now(), flightMax = 0, flightKm = 0; let landAssist = false, matchOn = false, limitV = 0; let throttle = 0, sas: Sas = fromEarth ? 'prograde' : 'free', warpI = Math.max(0, WARPS.indexOf(num(params.get('warp'), 1))), toast = '', toastUntil = 0, crashed: string | null = null, landedAt: string | null = null, alive = true;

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
      const sunLight = new THREE.DirectionalLight(0xfff4e0, 2.3); scene.add(sunLight); scene.add(new THREE.AmbientLight(0x303848, 0.5));
      const starGeo = new THREE.BufferGeometry(), sp = new Float32Array(3600); for (let i = 0; i < 1200; i++) { const u = Math.random() * 2 - 1, a = Math.random() * 6.283, r = Math.sqrt(1 - u * u); sp[i * 3] = r * Math.cos(a) * 7e8; sp[i * 3 + 1] = u * 7e8; sp[i * 3 + 2] = r * Math.sin(a) * 7e8; }
      starGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3)); const starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, depthWrite: false, transparent: true });
      const stars = new THREE.Points(starGeo, starMat); stars.frustumCulled = false; stars.renderOrder = -10; scene.add(stars);
      const sph = latLonSphere(64, 32), sphereGeo = new THREE.BufferGeometry(); sphereGeo.setAttribute('position', new THREE.BufferAttribute(sph.pos, 3)); sphereGeo.setAttribute('uv', new THREE.BufferAttribute(sph.uv, 2)); sphereGeo.setAttribute('normal', new THREE.BufferAttribute(sph.pos, 3)); sphereGeo.setIndex(new THREE.BufferAttribute(sph.idx, 1));
      const sunMesh = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), new THREE.MeshBasicMaterial({ color: 0xfff1c0 })); scene.add(sunMesh);
      const glowCv = document.createElement('canvas'); glowCv.width = glowCv.height = 128; { const g = glowCv.getContext('2d')!, gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,240,200,1)'); gr.addColorStop(0.15, 'rgba(255,220,150,.55)'); gr.addColorStop(1, 'rgba(255,200,120,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); }
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(glowCv), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); scene.add(glow);
      const textures = new Map<string, import('three').Texture>();
      const texFor = (id: BodyId) => { let t = textures.get(id); if (!t) { const w = 768, h = 384, px = bodyTexture(id, w, h); t = new THREE.DataTexture(new Uint8Array(px.buffer.slice(0)), w, h, THREE.RGBAFormat); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; textures.set(id, t); } return t; };
      const atmMat = (col: number[]) => new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { col: { value: new THREE.Color(col[0], col[1], col[2]) }, sunV: { value: new THREE.Vector3(1, 0, 0) } },
        vertexShader: '#include <common>\n#include <logdepthbuf_pars_vertex>\nvarying vec3 vN; varying vec3 vV;\nvoid main(){ vN = normalize(normalMatrix*normal); vec4 mv = modelViewMatrix*vec4(position,1.0); vV = mv.xyz; gl_Position = projectionMatrix*mv;\n#include <logdepthbuf_vertex>\n}',
        fragmentShader: '#include <common>\n#include <logdepthbuf_pars_fragment>\nuniform vec3 col; uniform vec3 sunV; varying vec3 vN; varying vec3 vV;\nvoid main(){\n#include <logdepthbuf_fragment>\n float f = pow(1.0-abs(dot(normalize(vN), normalize(-vV))), 2.4); float lit = clamp(dot(normalize(vN), sunV)*0.8+0.25,0.0,1.0); gl_FragColor = vec4(col*f*lit*1.6, f*lit); }',
      });
      interface BodyObj { mesh: import('three').Mesh; atm: import('three').Mesh | null; textured: boolean }
      const objs = new Map<BodyId, BodyObj>();
      for (const b of BODIES) {
        const col = new THREE.Color(b.colour), mesh = new THREE.Mesh(sphereGeo, new THREE.MeshStandardMaterial({ color: col, roughness: 1, metalness: 0 })); scene.add(mesh);
        let atm: import('three').Mesh | null = null; if (b.pressurePa > 2e3 || b.id === 'Pluto') { atm = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), atmMat(b.sky[0] + b.sky[1] + b.sky[2] > 0 ? b.sky : [0.4, 0.5, 0.7])); scene.add(atm); }
        objs.set(b.id, { mesh, atm, textured: false });
      }
      let patch: { mesh: import('three').Mesh; id: BodyId; lat: number; lon: number; half: number } | null = null;
      const patchMat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, side: THREE.DoubleSide });
      let foot = 0; const shipGroup = new THREE.Group(); let shipModel: import('@/lib/fly/ship/models').ShipModel | null = null; void loadShipModel(THREE, shipId, 16).then((m) => { if (!alive) { m.dispose(); return; } shipModel = m; foot = m.foot; m.setGear(0); shipGroup.add(m.root); });
      const plume = new THREE.Mesh(new THREE.ConeGeometry(1.8, 1, 16).rotateX(-Math.PI / 2).translate(0, 0, -0.5), new THREE.MeshBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false })); plume.position.z = -8; shipGroup.add(plume); scene.add(shipGroup);

      // ── controls ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
      const att = new THREE.Quaternion(), keys = new Set<string>(); let camYaw = 0.4, camPitch = 0.25, camDist = 46, dragging = false, lx = 0, ly = 0;
      const nose = () => new THREE.Vector3(0, 0, 1).applyQuaternion(att), toEcl = (v: import('three').Vector3): V3 => [v.x, -v.z, v.y];
      const aim = (dir: V3) => { const z = new THREE.Vector3(...C(unit(dir))), hint = s.ref === 'Sun' ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(...C(unit(s.pos))), up0 = Math.abs(z.dot(hint)) > 0.98 ? new THREE.Vector3(1, 0, 0) : hint, x = new THREE.Vector3().crossVectors(up0, z).normalize(), y = new THREE.Vector3().crossVectors(z, x); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); };
      { const v0 = s.ref === 'Sun' ? s.vel : s.vel; att.copy(aim(norm(v0) > 1 ? v0 : unit(s.pos))); }
      const onKey = (e: KeyboardEvent) => {
        const t = e.target as HTMLElement | null; if (t && /^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName)) return; if (e.ctrlKey || e.metaKey || e.altKey) return;
        const k = e.key.length === 1 ? e.key.toLowerCase() : e.key; if (e.type === 'keyup') { keys.delete(k); if (k === 'b') { bHeld = 0; bDone = false; } return; } keys.add(k);
        if (k === 'z') throttle = 1; if (k === 'x') throttle = 0; if (k === 'g') api.engage(!auto); if (k === '/') { if (!target) say('Match velocity needs a target (U to aim at it)'); else { matchOn = !matchOn; say(matchOn ? 'Match velocity ON: the ship burns to match the target' : 'Match velocity off'); } } if (k === '\\') { if (limitV > 0) { limitV = 0; say('Speed limiter off'); } else { limitV = Math.max(5, Math.round(norm(s.vel))); say(`Speed limiter ON at ${fmtSpeed(limitV)}`); } }
        if (k === 'l') { if (s.ref === 'Sun' || s.landed) say('Land assist needs a body below you'); else { landAssist = !landAssist; say(landAssist ? 'Land assist ON: it steadies your descent; you steer sideways. L to cancel' : 'Land assist off'); } } if (k === 't') sas = 'prograde'; if (k === 'r') sas = 'retro'; if (k === 'y') sas = 'radial'; if (k === 'u') sas = 'target'; if (k === 'c') sas = 'free';
        if (k === 'Tab') { e.preventDefault(); mapOn = !mapOn; } if (k === 'n') { learn('node'); if (nd) { nd = null; ndExec = false; say('Maneuver node removed'); } else if (!s.landed) { try { nd = presetRaise(s, 'apo', Math.max(1, orbitInfo(muOf(s.ref), s.pos, s.vel).apo) * 1.0001); nd.prograde = 0; } catch { nd = { inS: 120, prograde: 0, normal: 0, radial: 0 }; } if (!Number.isFinite(nd.inS)) nd.inS = 120; say('Maneuver node placed'); } } if (nd && !ndExec) { const st = e.shiftKey ? 100 : 10; if (k === 'i') nd.prograde += st; if (k === 'k') nd.prograde -= st; if (k === 'l') nd.radial += st; if (k === 'j') nd.radial -= st; if (k === '8') nd.normal += st; if (k === '7') nd.normal -= st; if (k === 'p') nd.inS += e.shiftKey ? 600 : 60; if (k === ';') nd.inS = Math.max(5, nd.inS - (e.shiftKey ? 600 : 60)); } if (k === 'm' && nd) { ndExec = !ndExec; ndDone = 0; auto = false; circ = false; say(ndExec ? 'Executing maneuver node' : 'Node execution cancelled'); } if (k === '5' || k === '6') { try { const g = loadGame(), sc = (g.science ??= newScience()), b = bodyById(s.ref as BodyId), sf = surfaceOf(s), agl = sf ? sf.agl : norm(s.pos), atmo = airDensity(b, 100) > 0 ? 100_000 : 0; const sit = situationOf(!!s.landed, agl, atmo, b.radiusKm * 1000); let tot = 0; for (const x of EXPERIMENTS) tot += runExperiment(sc, x.id, b.id, sit, k === '5' ? 'recover' : 'transmit').gained; saveGame(g); say(tot > 0 ? `Science +${tot.toFixed(1)} (${sc.points.toFixed(0)} total) · ${b.name} ${sit.replace('-', ' ')}` : 'No new science here'); learn('science'); learn(`science:${b.id}`); } catch { say('Science unavailable'); } } if (k === '9') { rdv = (rdv + 1) % 3; auto = false; circ = false; say(['Rendezvous aids off', 'Match velocity with the nearest object', 'Rendezvous approach to the nearest object'][rdv]); } if (k === '3') { scoopOn = !scoopOn; say(scoopOn ? 'Fuel scoop deployed' : 'Fuel scoop retracted'); } if (k === '4') { try { if (s.ref === 'Sun') { say('No world to scan'); } else { const b = bodyById(s.ref as BodyId), g = loadGame(), sc = ((g.scans ??= {})[b.id] ??= newScan()), r = rosterOf(shipId), res = launchProbe(sc, b.id, norm(s.pos) - radiusOf(s.ref), r?.slots.scanner ?? 1); if (res.step?.revealed.length) say(`Probe found: ${res.step.revealed.map((f) => FEATURE_NAME[f.kind]).join(', ')}`); else say(res.note); if (res.step?.reward) { g.credits += res.step.reward.credits; g.earned += res.step.reward.credits; (g.science ??= newScience()).points += res.step.reward.science; say(`${b.name} fully mapped: +${res.step.reward.credits.toLocaleString()} cr, +${res.step.reward.science} science`); } saveGame(g); scanCache = null; learn(`scan:${b.id}`); } } catch { say('Scan unavailable'); } } if (k === '0') { try { const t = salvNear, ro = rosterOf(shipId); if (!t) say('No salvage target in range'); else { const gr = canGrapple(t.d, t.sz, t.rel, ro?.slots.tool ?? 0, t.kind); if (!gr.ok) say(gr.reason); else { const g = loadGame(), log = (g.salvage ??= newSalvage()), got = takeDebris(log, t.id, t.kind, t.mass); if (got) { removedDeb.add(t.id); { const cc = Math.round(got.credits * crewP.salvageMul); g.credits += cc; g.earned += cc; } if (got.science) (g.science ??= newScience()).points += got.science; saveGame(g); learn('salvage'); logEvent('salvage', t.name); careerDo((cr) => cBump(cr, 'salvaged')); say(`Salvaged ${t.name}: +${got.credits.toLocaleString()} cr${got.science ? `, +${got.science} science` : ''} (${log.total} removed)`); } } } } catch { say('Salvage unavailable'); } } if (k === 'o') { if (mode !== 'NAV') setMode('NAV'); circ = !circ; auto = false; say(circ ? 'Circularising…' : 'Circularise cancelled'); } if (k === 'v') { cargoSecured = !cargoSecured; crates.list = crates.list.map((c) => ({ ...c, secured: cargoSecured })); say(cargoSecured ? 'Cargo secured' : 'Cargo released'); } if (k === 'h' || k === '?') setHelp((v) => !v); if (k === 'F3') { e.preventDefault(); perfOn.current = !perfOn.current; setPerfShown(perfOn.current); if (!perfOn.current) setPerf(null); } if (k === 't') { const n = nearest(contacts, [0, 0, 0]); sel = n ? n.id : ''; } if (k === 'f' && fireCd <= 0) { const c = contacts.find((x) => x.id === sel); if (c && c.locked) { contacts = contacts.map((x) => x.id === c.id ? applyHit(x, 0.25) : x); fireCd = 1.5; { const nc = contacts.find((x) => x.id === c.id); if (nc && nc.hull <= 0) { const ms = 4000 * (1 + nc.ship.size * 3); fx.spawn([s.pos[0] + nc.pos[0], s.pos[1] + nc.pos[1], s.pos[2] + nc.pos[2]], [...s.vel] as V3, shipExplosionEnergy(ms, ms * 0.4, 0), ms, 0, ++boomSeed * 31); } } say(`Hit ${c.ship.name}`); } else say('No lock'); } if (k === 'F5') { e.preventDefault(); api.pips(0); } if (k === 'F6') { e.preventDefault(); api.pips(1); } if (k === 'F7') { e.preventDefault(); api.pips(2); } if (k === '.') api.warp(1); if (k === ',') api.warp(-1); if (k === 'Escape') { /* Esc opens the pause overlay (see the effect near the top) */ };
      };
      window.addEventListener('keydown', onKey); window.addEventListener('keyup', onKey);
      const down = (e: PointerEvent) => { dragging = true; lx = e.clientX; ly = e.clientY; canvas.setPointerCapture?.(e.pointerId); }, move = (e: PointerEvent) => { if (!dragging) return; camYaw -= (e.clientX - lx) * 0.006; camPitch = Math.max(-1.3, Math.min(1.3, camPitch + (e.clientY - ly) * 0.006)); lx = e.clientX; ly = e.clientY; }, up = () => { dragging = false; };
      const wheel = (e: WheelEvent) => { e.preventDefault(); camDist = Math.max(12, Math.min(3000, camDist * Math.exp(e.deltaY * 0.001))); };
      canvas.addEventListener('pointerdown', down); window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); canvas.addEventListener('wheel', wheel, { passive: false });

      const say = (m: string) => { toast = m; toastUntil = performance.now() + 5000; };
      const learn = (ev: string) => { try { const g = loadGame(), c = (g.codex ??= newCodex()), ch = discover(c, ev); if (ch.length) { saveGame(g); say(`Codex: ${ch.map((e) => e.title).join(', ')}`); } } catch { /* no save */ } };
      const fuelCap = Math.max(s.ship.fuelKg, 1); learn('start'); learn(`visit:${String(s.ref)}`);
      const setMode = (m: 'SCM' | 'NAV') => { if (m === mode) return; mode = m; if (m === 'SCM') { auto = false; pendingAuto = false; warpI = 0; say('SCM: manoeuvre mode'); } else say('NAV: spooling drive…'); };
      const api = {
        mode: setMode,
        pips: (i: 0 | 1 | 2) => { if (power[i] >= 4) return; const j = [0, 1, 2].filter((x) => x !== i).sort((a, b) => power[b] - power[a])[0]; if (power[j] <= 0) return; power[i]++; power[j]--; },
        engage: (on: boolean) => { if (on && !target) { say('Choose a destination first'); return; } if (!on) { auto = false; pendingAuto = false; throttle = 0; return; } if (mode !== 'NAV') { setMode('NAV'); pendingAuto = true; return; } auto = true; sas = 'free'; say('Autopilot engaged'); },
        sas: (m: Sas) => { sas = m; auto = false; pendingAuto = false; circ = false; }, throttle: (v: number) => { throttle = v; auto = false; },
        warp: (d: number) => { warpI = Math.max(0, Math.min(WARPS.length - 1, warpI + d)); },
        restart: () => { exploded = false; shipGroup.visible = true; sys = newSystems(rship); Object.assign(s, { ref: spawn0.ref, pos: [...spawn0.pos], vel: [...spawn0.vel], landed: null, ship: { ...TORCH_SHIP } }); crashed = null; landedAt = null; throttle = 0; auto = false; },
        setDest: (id: string) => { target = targetOf(id); if (!target) auto = false; },
        routeAdd: (id: string) => { if (!bodyOfId(id) || routeQ.length >= 8) return; routeQ.push(id); routeKey = ''; }, routeClear: () => { routeQ = []; routeI = 0; routeOn = false; routePlan = null; routeKey = ''; },
        routeFly: () => { if (!routeQ.length) { say('Add waypoints first'); return; } if (!routeOn) { if (routeI >= routeQ.length) routeI = 0; routeOn = true; replan(); target = targetOf(routeQ[routeI]); if (target) { if (mode !== 'NAV') { setMode('NAV'); pendingAuto = true; } else { auto = true; sas = 'free'; } say(`Flying route: leg ${routeI + 1}/${routeQ.length}`); } } else { routeOn = false; auto = false; throttle = 0; say('Route cancelled'); } },
      };
      act.current = api;

      // ── loop ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
      let last = performance.now(), hudAt = 0, raf = 0, patchAt = -1e9; const q = new THREE.Quaternion(), tmp = new THREE.Vector3();
      const onEvents = (evs: SpaceEvent[]) => {
        for (const e of evs) {
          if (e.type === 'soi') { learn(`visit:${String(e.to)}`); if (e.to !== 'Sun') careerDo((c) => cVisit(c, String(e.to))); } if (e.type === 'soi') say(e.to === 'Sun' ? `Leaving ${bodyById(e.from as BodyId).name}: interplanetary space` : `Entering ${bodyById(e.to as BodyId).name}'s sphere of influence`);
          else if (e.type === 'landed') { { const secs = (performance.now() - flightT0) / 1000, spd = flightMax, km = flightKm; flightT0 = performance.now(); flightMax = 0; flightKm = 0; const un = careerDo((c) => { cBump(c, 'landings'); cVisit(c, String(s.ref)); cFly(c, secs, spd, km); }); if (un.length) say(`Achievement: ${ACHIEVEMENTS.find((a) => a.id === un[0])?.name}`); } try { const g = loadGame(); if (g.crew?.length) { const w = payWages(afterTrip(g.crew), g.credits, 1); g.crew = w.crew; g.credits = w.credits; saveGame(g); if (w.quit.length) say(`${w.quit.join(', ')} quit: unpaid wages`); } } catch { /* no save */ } const sf = surfaceOf(s)!, site = SITES.find((x) => x.body === s.ref && Math.abs(x.lat - sf.lat) < 1.5 && Math.abs(((x.lon - sf.lon + 540) % 360) - 180) < 1.5); learn(`visit:${String(s.ref)}`); if (site) learn(`land:${site.id}`); landedAt = `${site ? site.name : bodyById(s.ref as BodyId).name} · ${sf.lat.toFixed(2)}°, ${sf.lon.toFixed(2)}° · touchdown ${e.speed.toFixed(1)} m/s`; auto = false; { const z = landingViolation(String(s.ref), sf.lat, sf.lon, !!site && site.id !== 'moon-tranquility'); if (z) { learn(`fine:${z.id}`); logEvent('heritage_fine', z.id); try { const g = loadGame(); g.credits = Math.max(0, g.credits - z.fine); g.wanted.heat = Math.min(100, g.wanted.heat + z.heat); saveGame(g); } catch { /* no save */ } say(`Fined ${z.fine.toLocaleString()} cr: ${z.name}`); landedAt += ` · FINE ${z.fine.toLocaleString()} cr (${z.rule})`; } } warpI = 0; throttle = 0; nextLeg(); }
          else if (e.type === 'crash') { logEvent('crashed', String(e.cause)); careerDo((c) => cBump(c, 'crashes')); crashed = e.cause === 'atmosphere' ? 'Crushed by the atmosphere' : e.cause === 'sun' ? 'Burned up near the Sun' : `Hit the ground at ${fmtSpeed(e.speed)}`; auto = false; warpI = 0; if (!exploded) { exploded = true; shipGroup.visible = false; boom([...s.pos] as V3, [...s.vel] as V3, shipExplosionEnergy(s.ship.dryKg, s.ship.fuelKg, Math.min(e.speed, 300)), s.ship.dryKg + s.ship.fuelKg); } }
          else if (e.type === 'liftoff') { landedAt = null; say('Lift-off'); }
          else if (e.type === 'out-of-fuel') { auto = false; throttle = 0; say('Out of fuel'); }
        }
      };
      const gov = new Governor(2); let tierNow = 2, msAcc = 0, nAcc = 0; const baseDpr = gfx(window.devicePixelRatio || 1).pr;
      const loop = (tms: number) => {
        raf = requestAnimationFrame(loop); const dtR = Math.min(0.1, (tms - last) / 1000); last = tms; if (!alive || pausedRef.current) return;
        if (keys.has('b') && !bDone) { bHeld += dtR; if (bHeld > 0.6) { bDone = true; setMode(mode === 'NAV' ? 'SCM' : 'NAV'); } }
        spool = mode === 'NAV' ? Math.min(1, spool + dtR / 2.5) : Math.max(0, spool - dtR / 1.2); if (pendingAuto && spool >= 1 && target) { pendingAuto = false; auto = true; sas = 'free'; say('Autopilot engaged'); }
        sys = stepSystems(sys, rship, power, throttle, dtR); s.ship.thrustN = TORCH_SHIP.thrustN * (0.6 + 0.2 * power[0]) * engineFactor(sys);
        { const sa = stn.on && s.ref === stn.ref ? stnAt(s.jd) : null; if (sa) { const rp: V3 = [sa.pos[0] - s.pos[0], sa.pos[1] - s.pos[1], sa.pos[2] - s.pos[2]]; const rv: V3 = [sa.vel[0] - s.vel[0], sa.vel[1] - s.vel[1], sa.vel[2] - s.vel[2]]; stnD = norm(rp); stnV = norm(rv); stnRp = rp; stnRv = rv; stnGroup.visible = true; stnGroup.position.set(...C(rp)); stnGroup.lookAt(stnGroup.position.clone().add(new THREE.Vector3(...C(stn.h)))); if (stnD < 80 && stnV < 3 && !s.landed && !stn.docked) { stn.docked = true; s.ship.fuelKg = TORCH_SHIP.fuelKg; sys = repair(sys); cabin = { ...cabin, hole: 0, pressure: 101325 }; crewT = Infinity; say('Docked: refuelled and repaired'); } if (stnD > 400) stn.docked = false;
          { const w = phys.world; if (w && stnD < 300 && warpI === 0) { // Rapier: the ship is a dynamic box, the station a set of solids, both in ship-centred three coordinates
              const sq = stnGroup.quaternion, rvT = C([-rv[0], -rv[1], -rv[2]]), bw = new THREE.Vector3(bodyW[0], bodyW[1], bodyW[2]).applyQuaternion(att);
              w.setPose('station', C(rp), [sq.x, sq.y, sq.z, sq.w]); w.set('ship', { pos: [0, 0, 0], vel: rvT, w: [bw.x, bw.y, bw.z], q: [att.x, att.y, att.z, att.w] });
              const dv = w.step(dtR, 'ship'), o = w.get('ship'); const dp = toEcl(new THREE.Vector3(...o.pos)), dvv = toEcl(new THREE.Vector3(...o.vel));
              s.pos = [s.pos[0] + dp[0], s.pos[1] + dp[1], s.pos[2] + dp[2]]; s.vel = [sa.vel[0] + dvv[0], sa.vel[1] + dvv[1], sa.vel[2] + dvv[2]];
              if (dv > 0.2) { const nb = new THREE.Vector3(...o.w).applyQuaternion(att.clone().invert()); bodyW[0] = nb.x; bodyW[1] = nb.y; bodyW[2] = nb.z; }
              if (dv > 3) { sys = sysHit(sys, 'front', impactDamage(dv, 1000, 5000) * 1000); say(`Collision with ${stnDef.name}: ${dv.toFixed(1)} m/s`); } } }
        } else { stnGroup.visible = false; stnD = NaN; stnV = NaN; stnRp = null; stnRv = null; } }
        if (crewP.repairPerS > 0 && sys.hull > 0 && sys.hull < 1) sys.hull = Math.min(1, sys.hull + crewP.repairPerS * 0.002 * dtR); if (sys.hull <= 0 && !exploded && !crashed) { exploded = true; crashed = 'Hull destroyed'; auto = false; warpI = 0; shipGroup.visible = false; boom([...s.pos] as V3, [...s.vel] as V3, shipExplosionEnergy(s.ship.dryKg, s.ship.fuelKg, 20), s.ship.dryKg + s.ship.fuelKg); }
        { if (sys.hull < 0.6) cabin = { ...cabin, hole: (0.6 - sys.hull) * 0.06 }; else cabin = { ...cabin, hole: 0 }; if (cabin.hole > 0) { cabin = stepCabin(cabin, 0, dtR); } else if (cabin.pressure < 101325) cabin = { ...cabin, pressure: Math.min(101325, cabin.pressure + 4000 * dtR) };
          const win = consciousness(cabin.pressure); if (win === Infinity) crewT = Infinity; else { crewT = Number.isFinite(crewT) ? crewT - dtR * (15 / win) : win; if (crewT <= 0 && !exploded && !crashed) { crashed = 'Crew lost to decompression'; auto = false; warpI = 0; throttle = 0; } } }
        enemyCd -= dtR; if (enemyCd <= 0) { const e = contacts.find((c) => c.hostile && c.hull > 0 && Math.hypot(...c.pos) < 8000); if (e) { const d = new THREE.Vector3(...C(unit(e.pos))).applyQuaternion(att.clone().invert()); sys = sysHit(sys, quadOf([d.x, d.y, d.z]), 40 + 20 * e.ship.size); say(`Hit from ${e.ship.name}`); } enemyCd = 4; }
        fireCd = Math.max(0, fireCd - dtR); { const f = toEcl(nose()); contacts = contacts.map((c) => c.id === sel ? stepLock(c, [0, 0, 0], f, dtR) : c.lock ? { ...c, lock: 0, locked: false } : c); }
        for (const c of contacts) { let m = cmesh.get(c.id); if (!m) { m = new THREE.Mesh(new THREE.OctahedronGeometry(1), new THREE.MeshBasicMaterial({ color: c.hostile ? 0xff5050 : 0x60e0ff, wireframe: true })); cgroup.add(m); cmesh.set(c.id, m); } m.visible = c.hull > 0; m.position.set(...C(c.pos)); m.scale.setScalar(8 + 14 * c.ship.size); }
        // attitude: rotational dynamics (docs/fly physics): pilot stick = body-rate command, autopilot/SAS = attitude target; torque is limited by RCS authority and inertia
        wCmd[0] = wCmd[1] = wCmd[2] = 0; attTarget = null;
        const rate = 0.9 * dtR, k = keys;
        if (!auto) {
          wCmd[0] = (k.has('w') ? 1 : 0) - (k.has('s') ? 1 : 0); wCmd[1] = (k.has('a') ? 1 : 0) - (k.has('d') ? 1 : 0); wCmd[2] = (k.has('q') ? 1 : 0) - (k.has('e') ? 1 : 0);
          if (k.has('Shift')) throttle = Math.min(1, throttle + dtR * 0.8); if (k.has('Control')) throttle = Math.max(0, throttle - dtR * 0.8);
          if ('wasdqe'.split('').some((c) => k.has(c))) sas = 'free';
          // Gamepad (standard mapping): left stick pitch/yaw, right stick X roll, triggers throttle (RT up, LT down), A autopilot, B master mode, X/Y warp.
          { const gp = typeof navigator !== 'undefined' ? navigator.getGamepads?.().find((x) => x && x.connected) : null; if (gp) { const dz = (v: number) => (Math.abs(v) < 0.15 ? 0 : v); const ax = (i: number) => dz(gp.axes[i] ?? 0);
            wCmd[0] += -ax(1); wCmd[1] += -ax(0); wCmd[2] += -ax(2);
            throttle = Math.max(0, Math.min(1, throttle + ((gp.buttons[7]?.value ?? 0) - (gp.buttons[6]?.value ?? 0)) * dtR * 0.8)); if (ax(0) || ax(1) || ax(2)) sas = 'free';
            const pr = (i: number) => !!gp.buttons[i]?.pressed; if (pr(0) && !padA) api.engage(!auto); padA = pr(0); if (pr(1) && !padB) setMode(mode === 'NAV' ? 'SCM' : 'NAV'); padB = pr(1); if (pr(2) && !padX) api.warp(-1); padX = pr(2); if (pr(3) && !padY) api.warp(1); padY = pr(3); } }
        }
        const sf0 = s.ref === 'Sun' ? null : surfaceOf(s), rel = s.ref === 'Sun' ? s.vel : sf0 ? ((): V3 => { const gv = [s.vel[0] - 0, 0, 0]; void gv; return s.vel; })() : s.vel;
        const wantDir = (): V3 | null => { if (sas === 'prograde') return rel; if (sas === 'retro') return [-rel[0], -rel[1], -rel[2]]; if (sas === 'radial') return s.ref === 'Sun' ? null : s.pos; if (sas === 'target' && target) { const ts = targetState(s, target); return [ts.pos[0] - s.pos[0], ts.pos[1] - s.pos[1], ts.pos[2] - s.pos[2]]; } return null; };
        // simulate (with time warp)
        const lim = mode === 'NAV' && spool >= 1 ? warpLimit(sf0 ? sf0.agl : null, throttle > 0 || auto) : 1; while (WARPS[warpI] > lim && warpI > 0) warpI--; const warp = WARPS[warpI];
        if (!crashed && !landedAt || (landedAt && (throttle > 0 || auto))) {
          let remaining = dtR * warp, guard = 0;
          { if (s.ref !== placedRef) { placed = placedFor(String(s.ref)); placedRef = s.ref; } satNear = null; debrisN = 0; threat = null; if (s.ref !== 'Sun') { const mu = muOf(s.ref), cand: { did?: number; dkind?: import('@/lib/fly/worlds/debris').DebrisKind; model: string; name: string; kind: string; sz: number; mass: number; rp: V3; rv: V3; d: number }[] = [];
            for (const pl of placed) { const st = stateOf(pl, s.jd, mu), rp: V3 = [st.pos[0] - s.pos[0], st.pos[1] - s.pos[1], st.pos[2] - s.pos[2]], d = Math.hypot(rp[0], rp[1], rp[2]); if (d < 2_000_000) cand.push({ model: pl.sat.id, name: pl.sat.name + (pl.sat.count && pl.sat.count > 1 ? ` #${pl.member + 1}` : ''), kind: pl.sat.kind, sz: SAT_SIZE[pl.sat.kind] ?? 5, mass: 5000, rp, rv: [st.vel[0] - s.vel[0], st.vel[1] - s.vel[1], st.vel[2] - s.vel[2]], d }); }
            const radarM = 40_000 * Math.max(1, rosterOf(shipId)?.slots.scanner ?? 1); if (s.ref === 'Earth') for (const db of debrisNearRadius(norm(s.pos), 120_000)) { if (removedDeb.has(db.id)) continue; const st = debrisState(db, s.jd, mu), rp: V3 = [st.pos[0] - s.pos[0], st.pos[1] - s.pos[1], st.pos[2] - s.pos[2]], d = Math.hypot(rp[0], rp[1], rp[2]); if (d < 200_000) { if (d < radarM) debrisN++; { const ap = approach(rp, [st.vel[0] - s.vel[0], st.vel[1] - s.vel[1], st.vel[2] - s.vel[2]]); if (d < radarM && ap.closing > 20 && ap.tca > 0 && ap.tca < 90 && ap.miss < 150 && (!threat || ap.tca < threat.tca)) threat = { name: `${kindName(db.kind)} #${db.id}`, tca: ap.tca, miss: ap.miss, rel: ap.relSpeed }; } cand.push({ did: db.id, dkind: db.kind, model: db.kind, name: `${kindName(db.kind)} #${db.id}`, kind: 'debris', sz: Math.max(db.sizeM, 0.3), mass: db.massKg, rp, rv: [st.vel[0] - s.vel[0], st.vel[1] - s.vel[1], st.vel[2] - s.vel[2]], d }); } }
            cand.sort((x, y) => x.d - y.d); { const dn = cand.find((c) => c.dkind && c.dkind !== 'paint-fleck'); salvNear = dn ? { id: dn.did!, kind: dn.dkind!, mass: dn.mass, sz: dn.sz, d: dn.d, rel: Math.hypot(...dn.rv), name: dn.name } : null; }
            satPool.forEach((e, i) => { const c = cand[i]; if (!c) { e.g.visible = false; return; } const sz = Math.max(c.sz, c.d * 0.006); e.g.visible = true; if (e.key !== c.model) { for (const ch of [...e.g.children]) { e.g.remove(ch); disposeSat(ch); } e.g.add(buildSatModel(THREE, c.model)); e.key = c.model; } e.g.position.set(...C(c.rp)); e.g.scale.setScalar(sz); e.g.lookAt(e.g.position.clone().add(new THREE.Vector3(...C(c.rv)))); });
            const pa = dustPts.geometry.attributes['position'] as import('three').BufferAttribute; let np = 0; for (let i = satPool.length; i < cand.length && np < 400; i++, np++) { const c = cand[i], q = C(c.rp); pa.setXYZ(np, q[0], q[1], q[2]); } pa.needsUpdate = true; dustPts.geometry.setDrawRange(0, np); dustPts.geometry.boundingSphere = null; dustPts.visible = np > 0;
            if (cand[0]) { satNear = { name: cand[0].name, kind: cand[0].kind, rp: cand[0].rp, rv: cand[0].rv }; if (!stnRp || cand[0].d < Math.hypot(stnRp[0], stnRp[1], stnRp[2])) { stnRp = cand[0].rp; stnRv = cand[0].rv; }
              if (cand[0].kind === 'debris' && cand[0].d < cand[0].sz / 2 + 9 && debrisCd <= 0) { const rel = Math.hypot(...cand[0].rv); debrisCd = 1; learn('strike:debris'); fx.spawn([...s.pos] as V3, [...s.vel] as V3, 2e6 + cand[0].mass * 2e5, 3, 0, ++boomSeed * 13); sys = sysHit(sys, 'front', debrisDamage(cand[0].mass, rel)); say(`Debris strike: ${cand[0].name} at ${(rel / 1000).toFixed(1)} km/s`); } } debrisCd -= dtR; } else satPool.forEach((e) => { e.g.visible = false; }); }
          if (s.ref !== 'Sun' && !s.landed) { const bId = s.ref as BodyId, altM = norm(s.pos) - radiusOf(s.ref), spd = norm(s.vel), ro = rosterOf(shipId), sim = dtR * warp;
            scoopS = scoopOn && SCOOP_BODIES.includes(bId) ? scoop(bId, altM, spd, shipId, ro?.slots.cooler ?? 1) : null; if (scoopS && scoopS.kgPerS > 0) { s.ship.fuelKg = Math.min(fuelCap, s.ship.fuelKg + scoopS.kgPerS * dtR); sys.heat = Math.min(1.2, sys.heat + scoopS.heatPerS * dtR); if (s.ship.fuelKg >= fuelCap) { scoopOn = false; say('Tanks full: scoop retracted'); } } else if (scoopOn && !SCOOP_BODIES.includes(bId)) { scoopOn = false; say('Nothing to scoop here: scoop retracted'); }
            try { if (!scanCache || scanCache.key !== bId) { const g = loadGame(); scanCache = { key: bId, st: ((g.scans ??= {})[bId] ??= newScan()) }; } const st = scanCache.st, step = stepScan(st, bId, altM, ro?.slots.scanner ?? 1, Math.min(sim, 600) * crewP.scanMul); if (step.revealed.length) { say(`Scan: ${step.revealed.map((f) => `${FEATURE_NAME[f.kind]} (${f.lat.toFixed(0)}°, ${f.lon.toFixed(0)}°)`).join(', ')}`); } scanSave -= dtR; if (step.reward || step.revealed.length || scanSave <= 0) { scanSave = 5; const g = loadGame(); (g.scans ??= {})[bId] = st; if (step.reward) { g.credits += step.reward.credits; g.earned += step.reward.credits; (g.science ??= newScience()).points += step.reward.science; say(`${bodyById(bId).name} fully mapped: +${step.reward.credits.toLocaleString()} cr, +${step.reward.science} science`); learn(`scan:${bId}`); } saveGame(g); } } catch { /* no save */ } }
          { const sp = norm(s.vel); flightMax = Math.max(flightMax, sp); flightKm += sp * dtR / 1000; } if ((ctCd -= dtR) <= 0) { ctCd = 2; try { if (s.ref !== 'Sun') { const g = loadGame(); if (g.contracts?.length) { const b = bodyById(s.ref as BodyId), sf = surfaceOf(s), oi = orbitInfo(muOf(s.ref), s.pos, s.vel), sc = g.science ?? newScience(); let sb = 0; for (const [key, n] of Object.entries(sc.done)) { const [eid, bd, sit] = key.split('|'), ex = EXPERIMENTS.find((x) => x.id === eid); if (ex && bd === b.id) sb += valueOf(ex, b.id, sit as never) * (1 - 0.5 ** n); } const pr = { body: b.id, landed: !!s.landed, apoM: oi.apo, periM: oi.peri, altM: sf ? sf.agl : norm(s.pos), scienceOnBody: sb, bound: oi.bound, returned: !!s.landed, salvaged: g.salvage?.total ?? 0 }; const done = g.contracts.filter((c) => met(c, pr, airDensity(b, 100) > 0 ? 100_000 : 0)); if (done.length) { for (const c of done) { g.credits += c.credits; g.earned += c.credits; (g.science ??= newScience()).points += c.science; g.doneContracts = [...(g.doneContracts ?? []), c.id]; if (g.crew) g.crew = completeLoyalty(g.crew, c.id); learn('contract'); logEvent('contract', c.id); careerDo((cr) => { cBump(cr, 'contracts'); cr.stats.creditsEarned += c.credits; }); say(`Contract complete: ${c.title} · +${c.credits.toLocaleString()} cr · +${c.science} science`); } g.contracts = g.contracts.filter((c) => !done.includes(c)); saveGame(g); } } } } catch { /* no save */ } } while (remaining > 1e-9 && guard++ < 400 && !crashed) {
            const h = Math.min(remaining, Math.max(0.02, suggestDt(s) * (warp > 1 ? 1 : 0.5))), a = maxAccelOf(s);
            if (s.landed) landAssist = false;
            let cmd = { dir: toEcl(nose()), throttle };
            if (nd) nd.inS -= h; if (nd && ndExec && a > 0 && !s.landed) { const f = flyNode(s, nd, ndDone); cmd = { dir: f.dir, throttle: f.throttle }; throttle = f.throttle; attTarget = aim(f.dir); if (f.throttle > 0) ndDone += a * f.throttle * h; if (f.done) { nd = null; ndExec = false; throttle = 0; say('Maneuver complete'); } } else if (rdv > 0 && stnRp && stnRv && a > 0) { const bn = rdv === 1 ? matchVelocity(stnRv, a) : rendezvous(stnRp, stnRv, a); cmd = { dir: bn.dir, throttle: bn.throttle }; throttle = bn.throttle; if (bn.throttle > 0) attTarget = aim(bn.dir); if (bn.done) { say(rdv === 1 ? 'Velocity matched' : 'Rendezvous complete'); rdv = 0; throttle = 0; } } else if (circ && a > 0 && !s.landed) { const c = circularise(s, a); cmd = c.cmd; throttle = c.cmd.throttle; attTarget = aim(c.cmd.dir); if (c.done) { circ = false; throttle = 0; say('Orbit established'); } }
            else if (auto && target && a > 0) { cmd = autopilot(s, target, a); if (sys.heat > 0.92) heatEase = true; else if (sys.heat < 0.75) heatEase = false; if (heatEase) { cmd = { ...cmd, throttle: cmd.throttle * 0.45 }; if (!eased) { eased = true; say('Autopilot easing the engines: heat'); } } else eased = false; throttle = cmd.throttle; attTarget = aim(cmd.dir); }
            else if (matchOn && target && a > 0 && !s.landed) { const ts = targetState(s, target), mv = matchVel(s.vel, ts.vel, a, h); if (mv.done) { matchOn = false; throttle = 0; say('Velocity matched'); } else { const ad = unit(mv.accel as V3); attTarget = aim(ad); const nz = unit(toEcl(nose())); throttle = dot(nz, ad) > 0.95 ? Math.min(1, norm(mv.accel as V3) / a) : 0; cmd = { dir: nz, throttle }; } }
            else if (landAssist && a > 0 && !s.landed && s.ref !== 'Sun') { const r = norm(s.pos), up = unit(s.pos), altM = r - radiusOf(s.ref), vS = dot(s.vel, up), g = muOf(s.ref) / (r * r);
              if (altM > 30000) { landAssist = false; say('Land assist off: too high'); } else { const la = autoLand(altM, vS); attTarget = aim(up); throttle = la.cut ? 0 : Math.max(0, Math.min(1, g / a + la.thrustUp * 0.5)); cmd = { dir: toEcl(nose()), throttle }; } }
            else { const wd = wantDir(); if (wd && norm(wd) > 0) attTarget = aim(wd); }
            if (limitV > 0 && cmd.throttle > 0) { const d = unit(cmd.dir), th: V3 = [d[0] * cmd.throttle, d[1] * cmd.throttle, d[2] * cmd.throttle], o = speedLimiter(s.vel, th, limitV), om = norm(o); cmd = { dir: om > 1e-9 ? unit(o) : cmd.dir, throttle: Math.min(1, om) }; }
            if (landedAt && !(cmd.throttle > 0)) break;
            onEvents(stepSpace(s, cmd, h)); remaining -= h;
            if (auto && target) { const dg = distanceToGo(s, target); if (target.kind === 'body' && dg < 2000 && norm(relState(target.id, s.ref, s.jd).vel) >= 0 && norm([s.vel[0] - relState(target.id, s.ref, s.jd).vel[0], s.vel[1] - relState(target.id, s.ref, s.jd).vel[1], s.vel[2] - relState(target.id, s.ref, s.jd).vel[2]]) < 5) { auto = false; throttle = 0; warpI = 0; say(`Arrived at ${bodyById(target.id as BodyId).name}`); nextLeg(); } }
          }
        } else if (landedAt) { s.jd += (dtR * warp) / 86400; }
        // earth hand-back
        if (s.ref === 'Earth') { const sf = surfaceOf(s); if (sf && sf.alt < EARTH_HANDOVER_DOWN && sf.vertical < 0 && !crashed) { const e = toEarthFixed(s); setHandoff({ kind: 'earth', pos: e.pos, vel: e.vel, jd: s.jd }); alive = false; onEarth(); return; } }

        // ── draw ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
        const refH = s.ref === 'Sun' ? ([0, 0, 0] as V3) : helioPos(s.ref, s.jd), shipH: V3 = [refH[0] + s.pos[0], refH[1] + s.pos[1], refH[2] + s.pos[2]];
        { const L = shipLen, axial = s.ship.fuelKg > 0 ? (throttle * s.ship.thrustN) / (s.ship.dryKg + s.ship.fuelKg) : 0; crates.list = stepCrates(crates.list, [0, 0, axial], dtR); const mp = massProps([...shipMasses(L, s.ship.dryKg, s.ship.fuelKg), ...cratePoints(crates.list)]); { const sm = sloshMass(s.ship.fuelKg, TORCH_SHIP.fuelKg); const r = stepSlosh(slosh, axial, 3 * bodyW[1], sm, Math.min(dtR, 0.05)); slosh = r.s; sloshTau = r.force * 1.5; } const alpha = 1.3 / (1 + 0.7 * (rship.size ?? 1)); const mt: [number, number, number] = [mp.inertia[0] * alpha, mp.inertia[4] * alpha, mp.inertia[8] * alpha]; const gains = gainsFor(mp.inertia, mt, 2.2);
          if (warp > 1 && attTarget) { att.copy(attTarget); bodyW[0] = bodyW[1] = bodyW[2] = 0; } else {
            const n = Math.max(1, Math.ceil(dtR / 0.02)), h2 = dtR / n; let bq: PQ = [att.x, att.y, att.z, att.w], b: Body = { q: bq, w: [bodyW[0], bodyW[1], bodyW[2]] };
            for (let i = 0; i < n; i++) { const tau = attTarget ? attitudeTorque(b, [attTarget.x, attTarget.y, attTarget.z, attTarget.w], mp.inertia, gains) : rateTorque(b, [wCmd[0] * 0.9, wCmd[1] * 0.9, wCmd[2] * 0.9], mp.inertia, gains); const x = allocate(rcsMain, mp.com, [0, 0, 0], [tau[0] - sloshTau * 0, tau[1], tau[2]], 24); let act = 0; rcsMain.forEach((t, k) => { spoolTo(t, x[k], h2); act += t.level; }); rcsActive = act / rcsMain.length; const ft = netForceTorque(rcsMain, mp.com); b = stepBody(b, [ft.tau[0] + sloshTau, ft.tau[1], ft.tau[2]], mp.inertia, h2); }
            att.set(b.q[0], b.q[1], b.q[2], b.q[3]); bodyW[0] = b.w[0]; bodyW[1] = b.w[1]; bodyW[2] = b.w[2]; } }
        const sunRel: V3 = [-shipH[0], -shipH[1], -shipH[2]], sunDirT = new THREE.Vector3(...C(unit(sunRel)));
        sunLight.position.copy(sunDirT).multiplyScalar(1000); sunLight.target.position.set(0, 0, 0);
        const sp2 = placeFar(sunRel, 2e8); sunMesh.position.set(...C(sp2.pos)); sunMesh.scale.setScalar(Math.max(6.957e8 * sp2.k, norm(sp2.pos) * 0.0016)); glow.position.copy(sunMesh.position); glow.scale.setScalar(Math.max(sunMesh.scale.x * 6, norm(sp2.pos) * 0.04));
        const inv = new THREE.Matrix4().copy(camera.matrixWorldInverse), sunV = sunDirT.clone().transformDirection(inv);
        let rulingAgl = Infinity;
        for (const b of BODIES) {
          const o = objs.get(b.id)!, R = b.radiusKm * 1000, relPos: V3 = b.id === s.ref ? [-s.pos[0], -s.pos[1], -s.pos[2]] : ((): V3 => { const h = helioPos(b.id, s.jd); return [h[0] - shipH[0], h[1] - shipH[1], h[2] - shipH[2]]; })();
          const pl = placeFar(relPos), d = norm(pl.pos), r = Math.max(R * pl.k, d * 0.0009);
          o.mesh.position.set(...C(pl.pos)); o.mesh.visible = true;
          if (d < 4e9 && !o.textured && b.landable) { (o.mesh.material as import('three').MeshStandardMaterial).map = texFor(b.id); (o.mesh.material as import('three').MeshStandardMaterial).color.set(0xffffff); (o.mesh.material as import('three').MeshStandardMaterial).needsUpdate = true; o.textured = true; }
          else if (d < 4e9 && !o.textured && !b.landable) { (o.mesh.material as import('three').MeshStandardMaterial).map = texFor(b.id); (o.mesh.material as import('three').MeshStandardMaterial).color.set(0xffffff); (o.mesh.material as import('three').MeshStandardMaterial).needsUpdate = true; o.textured = true; }
          const sunk = b.id === s.ref ? 0.9996 : 1; o.mesh.scale.setScalar(r * sunk);
          if (d < 2e10 || b.id === s.ref) o.mesh.quaternion.setFromRotationMatrix(basis(bodyFrame(b.id, s.jd)));
          if (o.atm) { const H = Math.max(b.scaleHeightKm, 8) * 1000; o.atm.position.copy(o.mesh.position); o.atm.scale.setScalar(r + H * 6 * pl.k); o.atm.visible = d < 4e9; const u = (o.atm.material as import('three').ShaderMaterial).uniforms.sunV.value as import('three').Vector3; u.copy(sunV); }
          if (b.id === s.ref) rulingAgl = sf0 ? sf0.agl : Infinity;
        }
        // terrain patch under the ship
        const sf = s.ref === 'Sun' ? null : surfaceOf(s), refB = s.ref === 'Sun' ? null : bodyById(s.ref as BodyId);
        if (sf && refB && refB.landable && s.ref !== 'Earth' && sf.agl < 4e6) {
          const half = patchHalf(Math.max(sf.agl, 0)), need = !patch || patch.id !== s.ref || patch.half > half * 1.6 || patch.half < half / 1.6 || Math.hypot((sf.lat - patch.lat) * Math.PI / 180 * refB.radiusKm * 1000, (sf.lon - patch.lon) * Math.PI / 180 * refB.radiusKm * 1000 * Math.cos(sf.lat * Math.PI / 180)) > patch.half * 0.3;
          if (need && tms - patchAt > 250) {
            patchAt = tms; const tp = terrainPatch(s.ref as BodyId, sf.lat, sf.lon, half, 65, 0.0004);
            const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(tp.pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(tp.uv, 2)); g.setIndex(new THREE.BufferAttribute(tp.idx, 1)); g.computeVertexNormals();
            if (patch) { scene.remove(patch.mesh); patch.mesh.geometry.dispose(); }
            patchMat.map = texFor(s.ref as BodyId); { const rb = radiusOf(s.ref), dk = s.ref === 'Mars' || s.ref === 'Mercury' ? 'rock' :  'regolith', dt = sharedTextures(THREE, dk, { size: 512, repeat: Math.round((2 * Math.PI * rb) / 400) }); patchMat.normalMap = dt.normalMap; patchMat.roughnessMap = dt.roughnessMap; patchMat.normalScale.set(0.8, 0.8); } patchMat.needsUpdate = true; const mesh = new THREE.Mesh(g, patchMat); mesh.frustumCulled = false; scene.add(mesh); patch = { mesh, id: s.ref as BodyId, lat: sf.lat, lon: sf.lon, half };
            (patch as unknown as { tp: typeof tp }).tp = tp;
          }
          if (patch) {
            const tp = (patch as unknown as { tp: ReturnType<typeof terrainPatch> }).tp, M = bodyFrame(s.ref as BodyId, s.jd), mv = (v: V3): V3 => [M[0] * v[0] + M[1] * v[1] + M[2] * v[2], M[3] * v[0] + M[4] * v[1] + M[5] * v[2], M[6] * v[0] + M[7] * v[1] + M[8] * v[2]];
            const R = radiusOf(s.ref) - foot, c = mv([tp.up[0] * (R + tp.centreHeight), tp.up[1] * (R + tp.centreHeight), tp.up[2] * (R + tp.centreHeight)]);
            patch.mesh.position.set(...C([c[0] - s.pos[0], c[1] - s.pos[1], c[2] - s.pos[2]]));
            patch.mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(...C(mv(tp.east))), new THREE.Vector3(...C(mv(tp.north))), new THREE.Vector3(...C(mv(tp.up))))); patch.mesh.visible = true;
          }
        } else if (patch) patch.mesh.visible = false;
        // sky inside an atmosphere
        let skyF = 0; if (refB && sf) { const rho = airDensity(refB, Math.max(0, sf.alt)), rho0 = airDensity(refB, 0); skyF = rho0 > 0 ? Math.min(1, rho / rho0 * 3) : 0; }
        const dayF = sf ? Math.min(1, Math.max(0, (dot(unit(s.pos), unit(sunRel)) + 0.1) * 3)) : 0, skyC = refB ? refB.sky : [0, 0, 0];
        renderer.setClearColor(new THREE.Color(skyC[0] * skyF * dayF, skyC[1] * skyF * dayF, skyC[2] * skyF * dayF), 1); starMat.opacity = 1 - Math.min(1, skyF * dayF * 1.4);
        // ship + camera
        shipModel?.setGear(sf && sf.alt < 80 ? 1 : 0); shipGroup.quaternion.copy(att); const thr = throttle * (s.ship.fuelKg > 0 ? 1 : 0); plume.scale.set(1, 1, 0.1 + thr * 9); plume.visible = thr > 0.01;
        const back = new THREE.Vector3(Math.sin(camYaw) * Math.cos(camPitch), Math.sin(camPitch), -Math.cos(camYaw) * Math.cos(camPitch)).multiplyScalar(camDist).applyQuaternion(att);
        camera.position.copy(back); camera.up.set(0, 1, 0).applyQuaternion(att); camera.lookAt(0, 0, 0); camera.updateMatrixWorld(); camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
        stars.position.set(0, 0, 0); (stars.geometry as import('three').BufferGeometry).boundingSphere = null; stars.position.copy(camera.position);
        boomAge += dtR; { const ts = boomAge < 8 ? 0.06 + 0.94 * Math.pow(boomAge / 8, 2) : 1; fx.update(dtR * ts, s.pos, (v) => C(v)); } renderer.render(scene, camera);
        { msAcc += dtR * 1000; nAcc++; const t2 = gov.sample(dtR * 1000); if (t2 !== tierNow) { tierNow = t2; renderer.setPixelRatio(Math.max(0.5, Math.min(baseDpr, tierById(t2).pixelRatio))); } if (nAcc >= 30) { if (perfOn.current) setPerf({ fps: 1000 / (msAcc / nAcc), ms: msAcc / nAcc, calls: renderer.info.render.calls, tris: renderer.info.render.triangles, tier: tierById(tierNow).name }); msAcc = 0; nAcc = 0; } }
        { const place = (el: HTMLDivElement | null, w: V3 | null) => { if (!el) return; if (!w) { el.style.display = 'none'; return; } const v = new THREE.Vector3(...C(w)).normalize().multiplyScalar(1000).project(camera); const on = v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05; el.style.display = on ? 'block' : 'none'; el.style.left = `${(v.x * 0.5 + 0.5) * 100}%`; el.style.top = `${(-v.y * 0.5 + 0.5) * 100}%`; };
          const tsb = target ? targetState(s, target) : null; place(brk.current, tsb ? [tsb.pos[0] - s.pos[0], tsb.pos[1] - s.pos[1], tsb.pos[2] - s.pos[2]] : null); const vr: V3 = sf0 ? [s.vel[0] - 0, s.vel[1], s.vel[2]] : s.vel; place(pro.current, norm(vr) > 0.5 ? vr : null); }
        // HUD
        if (tms - hudAt > 120) {
          hudAt = tms; const tgt = target, a = maxAccelOf(s), dg = tgt ? distanceToGo(s, tgt) : NaN, ts = tgt ? targetState(s, tgt) : null;
          const vc = ts ? dot([s.vel[0] - ts.vel[0], s.vel[1] - ts.vel[1], s.vel[2] - ts.vel[2]], unit([ts.pos[0] - s.pos[0], ts.pos[1] - s.pos[1], ts.pos[2] - s.pos[2]])) : 0;
          const m = shipMass(s.ship), sf2 = sf;
          const mapD = mapOn && s.ref !== 'Sun' ? (() => { try { const mu = muOf(s.ref), cur = orbitPath(mu, s.pos, s.vel); let after: MapPath | null = null, node: [number, number] | null = null; if (nd) { const pl = planNode(s, { ...nd, inS: Math.max(0, nd.inS) }); node = orbitPath(mu, s.pos, s.vel, 4, pl.at.pos, cur.frame).ship; after = orbitPath(mu, pl.at.pos, [pl.at.vel[0] + pl.dv[0], pl.at.vel[1] + pl.dv[1], pl.at.vel[2] + pl.dv[2]], 120, undefined, cur.frame); } return { cur, after, node, rBody: radiusOf(s.ref) }; } catch { return null; } })() : null; const aidsD = (() => { const bId = s.ref === 'Sun' ? null : (s.ref as BodyId), ro = rosterOf(shipId); const sc = bId && scanCache && scanCache.key === bId ? scanCache.st : null; return { threat, salv: salvNear ? (() => { const t = salvNear as NonNullable<typeof salvNear>, gr = canGrapple(t.d, t.sz, t.rel, ro?.slots.tool ?? 0, t.kind); return { name: t.name, range: t.d, rel: t.rel, ok: gr.ok, reason: gr.reason, total: 0 }; })() : null, debris: debrisN, near: satNear ? (() => { const sn = satNear as { name: string; kind: string; rp: V3; rv: V3 }; return { name: sn.name, kind: sn.kind, range: norm(sn.rp), rel: norm(sn.rv) }; })() : null, rdv: ['off', 'match velocity', 'approach'][rdv], app: stnRp && stnRv ? approach(stnRp, stnRv) : null, scoop: scoopS ? { ...scoopS, on: scoopOn, fuel: s.ship.fuelKg / fuelCap } : scoopOn ? { kgPerS: 0, heatPerS: 0, inBand: false, note: 'Scoop deployed: no flow', on: true, fuel: s.ship.fuelKg / fuelCap } : null, scan: bId && sc ? { cov: sc.coverage, probes: sc.probes, inRange: norm(s.pos) - radiusOf(s.ref) <= scanCeiling(bId, ro?.slots.scanner ?? 1), ceiling: scanCeiling(bId, ro?.slots.scanner ?? 1), found: sc.found.map((id) => { const f = featuresOf(bId).find((x) => x.id === id); return f ? `${FEATURE_NAME[f.kind]} ${f.lat.toFixed(0)}°, ${f.lon.toFixed(0)}°` : id; }) } : null }; })(); const ndp = nd ? (() => { try { const pl = planNode(s, { ...nd, inS: Math.max(0, nd.inS) }), now = orbitInfo(muOf(s.ref), s.pos, s.vel), dv = dvOf(nd); return { inS: nd.inS, dv, burn: burnTime(s, dv), pro: nd.prograde, nor: nd.normal, rad: nd.radial, apo: pl.after.apo, peri: pl.after.peri, period: pl.after.period, exec: ndExec, enough: dv <= s.ship.ispS * G0 * Math.log(shipMass(s.ship) / s.ship.dryKg), apoNow: now.apo, periNow: now.peri }; } catch { return null; } })() : null; replan(); setHud({ route: { stops: routeQ, plan: routePlan, idx: routeI, on: routeOn, names: routeQ.map((id) => { const sid = id.startsWith('site:') ? siteById(id.slice(5))?.name : null; return sid ?? bodyById(bodyOfId(id) ?? 'Earth').name; }) }, aids: aidsD, map: mapD, node: ndp, ref: s.ref === 'Sun' ? 'Interplanetary' : bodyById(s.ref as BodyId).name, alt: sf2 ? sf2.agl : norm(s.pos), speed: sf2 ? sf2.speed : norm(s.vel), vspeed: sf2 ? sf2.vertical : 0, fuel: s.ship.fuelKg / TORCH_SHIP.fuelKg, dv: s.ship.ispS * G0 * Math.log(m / s.ship.dryKg), throttle, warp, warpMax: lim, auto, sas, mode, spool, pending: pendingAuto, power: [...power] as [number, number, number], gforce: throttle * a / 9.80665, rcs: rcsActive, cabinKpa: cabin.pressure / 1000, crewTimer: crewT, cargoSecured, cargoLoose: crates.list.filter((c) => !c.secured && Math.hypot(c.vx, c.vz) > 0.05).length, heat: sys.heat, hull: sys.hull, overheated: sys.overheated, quad: sys.shieldMax > 0 ? [sys.shield.front / sys.shieldMax, sys.shield.back / sys.shieldMax, sys.shield.left / sys.shieldMax, sys.shield.right / sys.shieldMax] : [0, 0, 0, 0], shield: sys.shieldMax > 0 ? (sys.shield.front + sys.shield.back + sys.shield.left + sys.shield.right) / (4 * sys.shieldMax) : 0, fireReady: fireCd <= 0, stationName: stnDef.name, stn: Number.isFinite(stnD) ? { d: stnD, v: stnV } : null, contacts: contacts.filter((c) => c.hull > 0 && detected(c, [0, 0, 0], 1)).map((c) => ({ id: c.id, name: c.ship.name, dist: Math.hypot(...c.pos), lock: c.lock, locked: c.locked, hostile: c.hostile, hull: c.hull, sel: c.id === sel })).sort((x, y) => x.dist - y.dist).slice(0, 4), dist: dg, eta: tgt ? etaSeconds(dg, vc, a * 0.7) : NaN,
            phase: !auto ? 'Manual' : s.ref === 'Sun' ? 'Cruise' : tgt && ((tgt.kind === 'site' && siteById(tgt.siteId)!.body === s.ref) || (tgt.kind === 'body' && tgt.id === s.ref)) ? (sf2 && sf2.agl < 40_000 ? 'Descent funnel' : 'Approach') : 'Departure',
            landed: landedAt, crashed, toast: tms < toastUntil ? toast : '', date: new Date((s.jd - 2440587.5) * 86400000).toISOString().slice(0, 16).replace('T', ' '), lowFuel: s.ship.fuelKg < 0.1 * TORCH_SHIP.fuelKg });
        }
        void rulingAgl;
      };
      raf = requestAnimationFrame(loop);
      (window as unknown as { __space?: unknown }).__space = { debrisAt: (i: number) => { const d = debrisField()[i], st = debrisState(d, s.jd, muOf('Earth')); return { pos: st.pos, vel: st.vel }; }, get camDir() { const v = new THREE.Vector3(); camera.getWorldDirection(v); const r = new THREE.Vector3().crossVectors(v, camera.up).normalize(); return { f: [v.x, v.y, v.z], r: [r.x, r.y, r.z] }; }, get satView() { return satPool.filter((e) => e.g.visible).map((e) => [e.g.position.x, e.g.position.y, e.g.position.z, e.g.scale.x]); }, satAt: (id: string, dx = 0) => { const pl = placed.find((q) => q.sat.id === id); if (!pl) return null; const st = stateOf(pl, s.jd, muOf(s.ref)); return { pos: [st.pos[0] + dx, st.pos[1], st.pos[2]], vel: st.vel }; }, s, get auto() { return auto; }, stnAt, stn, get sys() { return sys; } };
      dispose = () => { alive = false; fx.dispose(); phys.world?.dispose(); shipModel?.dispose(); cancelAnimationFrame(raf); ro.disconnect(); window.removeEventListener('keydown', onKey); window.removeEventListener('keyup', onKey); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); canvas.removeEventListener('wheel', wheel); envH?.dispose(); renderer.dispose(); canvas.remove(); act.current = null; };
    })();
    return () => { dead = true; dispose(); };
  }, [onBack, onEarth]);

  const glass = { className: 'holo', borderRadius: 'lg', p: 2, style: { position: 'absolute' as const } };
  const H = hud;
  const hudCfg = useMemo(() => { try { const g = loadGame(), pre = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('hudpreset') : null; return { layout: pre && (PRESET_IDS as readonly string[]).includes(pre) ? presetLayout(pre as (typeof PRESET_IDS)[number]) : layoutFor(g.hud ?? newProfile(), g.hangar.selected), custom: !!g.hud || (typeof location !== 'undefined' && /[?&]hud=1/.test(location.search)), credits: g.credits }; } catch { return { layout: layoutFor(newProfile(), 'kestrel'), custom: false, credits: 0 }; } }, []);
  const layoutOn = hudCfg.custom;
  const tele: Tele | null = H ? { ref: H.ref, alt: H.alt, speed: H.speed, vspeed: H.vspeed, fuel: H.fuel, dv: H.dv, throttle: H.throttle, gforce: H.gforce, warp: H.warp, hull: H.hull, shield: H.shield, quad: H.quad, heat: H.heat, overheated: H.overheated, power: H.power, cabinKpa: H.cabinKpa, cargoSecured: H.cargoSecured, cargoLoose: H.cargoLoose, date: H.date, landed: !!H.landed, crashed: !!H.crashed, lowFuel: H.lowFuel, mode: H.mode, spool: H.spool, threat: H.aids.threat, contacts: H.contacts.map((c) => ({ name: c.name, dist: c.dist, hostile: c.hostile, hull: c.hull, sel: c.sel })), target: H.contacts.find((c) => c.sel) ? { name: H.contacts.find((c) => c.sel)!.name, dist: H.contacts.find((c) => c.sel)!.dist, hull: H.contacts.find((c) => c.sel)!.hull } : null, route: H.route.names, credits: hudCfg.credits, alerts: H.toast ? [H.toast] : [] } : null;
  const hudCtx = H ? contextFrom({ inShip: true, eva: false, docking: !!H.aids.app && H.aids.app.range < 300, landing: H.ref !== 'Interplanetary' && H.alt < 20000 && !H.landed, combat: H.contacts.some((c) => c.hostile && c.dist < 10000), cruise: H.mode === 'NAV' && H.spool > 0.5, orbit: !!H.map, map: false }) : 'flight';
  return (
    <Box position="fixed" inset={0} bg="black" data-testid="space-flight">
      <Box ref={host} position="absolute" inset={0} />
      <Box ref={brk} display="none" position="absolute" w="26px" h="26px" ml="-13px" mt="-13px" border="2px solid rgba(110,235,255,.9)" borderRadius="4px" pointerEvents="none" data-testid="target-bracket" />
      <Box ref={pro} display="none" position="absolute" w="14px" h="14px" ml="-7px" mt="-7px" border="2px solid rgba(160,255,140,.9)" borderRadius="50%" pointerEvents="none" data-testid="prograde-marker" />
      {perfShown && perf && <Box position="absolute" bottom="2" left="2" fontSize="10px" fontFamily="mono" bg="rgba(0,0,0,.6)" px={2} py={1} borderRadius="md" data-testid="profiler" style={{ position: 'absolute', bottom: 40 }}>{perf.fps.toFixed(0)} fps · {perf.ms.toFixed(1)} ms · {perf.calls} calls · {(perf.tris / 1000).toFixed(0)}k tris · {perf.tier}</Box>}
      {help && <Box {...glass} top="50%" left="50%" style={{ position: 'absolute', transform: 'translate(-50%,-50%)' }} fontSize="xs" maxW="min(92vw, 520px)" data-testid="help">
        <Text className="holo-text" fontWeight={800} mb={1}>CONTROLS (H to close)</Text>
        <Text>W/S pitch · A/D yaw · Q/E roll · Shift/Ctrl throttle · Z full · X cut</Text><Text>V secure/release cargo · O circularise orbit · B hold: SCM/NAV drive · G autopilot · L land assist · Slash match velocity · Backslash speed limiter · , . time warp (NAV only) · T target · F fire</Text>
        <Text>F5/F6/F7 power engines/systems/shields · T/R/Y/U/C attitude holds · F3 profiler · Esc back</Text><Text>Gamepad: sticks fly, RT/LT throttle, A autopilot, B mode, X/Y warp · Touch: use the on-screen buttons</Text>
        <Text mt={1} opacity={0.7}>Dock at the station: under 80 m and 3 m/s. Heat above 100% halves your engines.</Text></Box>}
      {H && tele && layoutOn && <HudRoot layout={hudCfg.layout} ctx={hudCtx} tele={tele} vp={{ w: typeof window === 'undefined' ? 1280 : window.innerWidth, h: typeof window === 'undefined' ? 720 : window.innerHeight }} reduceMotion={false} t={performance.now() / 1000} />}
      {H && <Box position="fixed" top="6px" left="50%" zIndex={9} style={{ transform: 'translateX(-50%)' }}><ArcGauges d={{ speed: H.speed, throttle: H.throttle, fuel: H.fuel, heat: H.heat, hull: H.hull, shield: H.shield, warp: H.warp, mode: H.mode }} /></Box>}
      {H && <>
        <Box {...glass} position="absolute" top={2} left={2} minW="190px" fontSize="xs" data-testid="space-hud">
          <Box display={layoutOn ? 'none' : 'block'}>
          <Text className="holo-text" fontWeight={800}>{H.ref.toUpperCase()}</Text>
          <Text>{H.landed ? 'LANDED' : H.crashed ? 'DESTROYED' : H.ref === 'Interplanetary' ? 'Distance from Sun' : 'Height'}: {fmtDist(H.alt)}</Text>
          <Text>Speed {fmtSpeed(H.speed)}{H.ref !== 'Interplanetary' ? ` · vertical ${H.vspeed.toFixed(1)} m/s` : ''}</Text>
          <Text color={H.lowFuel ? 'orange.300' : undefined}>Fuel {(H.fuel * 100).toFixed(0)}% · Δv {fmtSpeed(H.dv)}</Text>
          <Text>Throttle {(H.throttle * 100).toFixed(0)}% · {(H.gforce).toFixed(1)} g · {H.date} UT</Text>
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
          <Button size="xs" className="holo-btn" onClick={onBack}>Hangar</Button>
        </Flex>
        {H.toast && <Box {...glass} position="absolute" top="64px" left="50%" transform="translateX(-50%)" fontSize="sm" role="status" data-testid="space-toast">{H.toast}</Box>}
        {(H.landed || H.crashed) && <Box {...glass} position="absolute" top="40%" left="50%" transform="translate(-50%,-50%)" textAlign="center" p={4} data-testid="space-result">
          {H.crashed ? <CrashPanel cause={H.crashed} onRestart={() => act.current?.restart()} /> : <><Text className="holo-text" fontSize="lg" fontWeight={800}>Touchdown</Text>{H.landed && <Text fontSize="sm">{H.landed}</Text>}
          <Flex gap={2} mt={2} justify="center"><Text fontSize="xs">Pick a new destination, or throttle up to lift off.</Text></Flex></>}
        </Box>}
        <Text position="absolute" bottom={1} left={2} fontSize="10px" color="whiteAlpha.600">W/S/A/D/Q/E attitude · Shift/Ctrl throttle · Z/X full/cut · T/R/Y/U hold · G autopilot · , . warp · drag to look · wheel to zoom</Text>
      </>}
    
      {paused && <Box position="fixed" inset={0} zIndex={55} bg="rgba(0,0,0,.6)" display="flex" alignItems="center" justifyContent="center" role="dialog" aria-label="Paused" data-testid="pause">
        <Box className="holo-panel" p={5} minW="260px" textAlign="center" style={{ background: 'linear-gradient(160deg, rgba(8,28,44,.95), rgba(4,14,26,.97))', border: '1px solid rgba(110,220,255,.45)', borderRadius: 14, color: '#d6f4ff' }}>
          <Text fontWeight={800} letterSpacing=".15em" mb={3}>PAUSED</Text>
          <Flex direction="column" gap={2}>
            <Button className="holo-btn" onClick={() => setPaused(false)} data-testid="pause-resume">Resume</Button>
            <Button className="holo-btn" onClick={() => { setPaused(false); document.querySelector<HTMLButtonElement>('[data-testid=menu-toggle]')?.click(); }}>Settings and saves</Button>
            <Button className="holo-btn" onClick={() => { setPaused(false); onBack(); }}>Quit to hangar</Button>
          </Flex>
          <Text fontSize="xs" opacity={0.7} mt={3}>Esc to resume</Text>
        </Box>
      </Box>}
</Box>
  );
}
