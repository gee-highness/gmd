// src/components/fly/ShipYard.tsx
'use client';
// The Vault ship yard: a 3D bay with the chosen ship on a turntable (primitive models for now), ◄ ► to browse, a ship card with class, size, cargo, Δv,
// slots and which mission classes it qualifies for, and Buy / Select / Launch. Only the ship on show is built; the previous one is disposed.
import { gfx } from '@/lib/fly/menu/settings';
import { dealerFor, npcById } from '@/lib/fly/npc/cast';
import { loadNpc } from '@/lib/fly/npc/avatar';
import React, { useEffect, useRef, useState } from 'react';
import { Box, Button, Flex, Text } from '@chakra-ui/react';
import { ROSTER, CLASS_NEEDS, qualifies, rosterById, STYLE_OF } from '@/lib/fly/ships/roster';
import { loadShipModel, type ShipModel } from '@/lib/fly/ship/models';
import { FLEET, careerTier, shipById } from '@/lib/fly/game/fleet';
import { ships } from '@/lib/fly/game/career';
import { loadGame, saveGame } from '@/lib/fly/game/store';
import { deepSpaceShip } from '@/lib/fly/sim/handoff';
import { LAUNCH, seqAt, totalSeconds } from '@/lib/fly/game/launchseq';
import { landAt, landSeconds } from '@/lib/fly/game/landseq';
import { setupLook, type EnvHandle } from '@/lib/fly/gfx/env';
import { buildElevator, siren, LIFT_SCALE as K } from './elevator';
import { G0 } from '@/lib/fly/sim/spaceflight';

const glass = { className: 'holo', borderRadius: 'lg', p: 3, style: { position: 'absolute' as const } };
export default function ShipYard({ onBack, onLaunch, landing, onArrive }: { onBack: () => void; onLaunch: () => void; /** play the landing sequence (pad, lift down, surface doors close) instead of idling */ landing?: boolean; onArrive?: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const LEN = [10, 22, 40, 80, 160] as const; // hull length in metres per size class S0-S4
  const order = ROSTER.map((r) => r.id);
  const [save, setSave] = useState(() => loadGame());
  const [i, setI] = useState(() => Math.max(0, order.indexOf(loadGame().hangar.selected)));
  const [msg, setMsg] = useState('');
  const goRef = useRef(false); const [seqLabel, setSeqLabel] = useState(''); const play = useRef<(() => void) | null>(null); const skip = useRef<(() => void) | null>(null);
  const onLaunchRef = useRef(onLaunch); onLaunchRef.current = onLaunch; const landRef = useRef(!!landing), arriveRef = useRef(onArrive); arriveRef.current = onArrive;
  const [real, setReal] = useState(false);
  const swap = useRef<((id: string) => void) | null>(null), npcSwap = useRef<((id: string) => void) | null>(null);
  const id = order[(i + order.length) % order.length], r = rosterById(id)!, f = shipById(id)!;
  const owned = save.hangar.owned.includes(id), selected = save.hangar.selected === id;
  useEffect(() => { swap.current?.(id); npcSwap.current?.(dealerFor(id).id); }, [id]);
  useEffect(() => {
    const el = host.current; if (!el) return; let alive = true, dispose = () => {};
    void (async () => {
      const THREE = await import('three'); if (!alive) return;
      const renderer = new THREE.WebGLRenderer({ antialias: true }); renderer.setPixelRatio(gfx(window.devicePixelRatio).pr); el.appendChild(renderer.domElement);
      const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0b0818); scene.fog = new THREE.Fog(0x0b0818, 70 * K, 260 * K);
      const cam = new THREE.PerspectiveCamera(40, 1, 0.5, 600 * K);
      scene.add(new THREE.HemisphereLight(0xffe0b8, 0x2a1c3a, 0.8)); const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(10, 20, 14); scene.add(key);
      let envH: EnvHandle | null = null; void setupLook(THREE, renderer, scene, { intensity: 0.45, exposure: 1.0 }).then((h) => { if (alive) envH = h; else h.dispose(); }); const elev = buildElevator(THREE, scene); let stopSiren: (() => void) | null = null;
      const lift = new THREE.Group(); scene.add(lift); const arm = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 14), new THREE.MeshStandardMaterial({ color: 0xff8a3a })); arm.position.set(10 * K, 6 * K, 0); arm.scale.setScalar(K); scene.add(arm);
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(14, 14, 0.5, 32), new THREE.MeshBasicMaterial({ color: 0xffb040 })); pad.position.set(70 * K, -0.15, 0); pad.scale.set(K, 1, K); scene.add(pad);
      const hose = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 12, 8), new THREE.MeshStandardMaterial({ color: 0x66d0ff })); hose.position.set(-10 * K, elev.platformY(0) + 3 * K, 0); hose.scale.setScalar(K); hose.rotation.z = Math.PI / 2; scene.add(hose);
      let seqT = landRef.current ? 0 : -1; play.current = () => { seqT = 0; stopSiren?.(); stopSiren = siren(); }; skip.current = () => { goRef.current = true; seqT = (landRef.current ? landSeconds() : totalSeconds(LAUNCH)) + 1; };
      const turn = new THREE.Group(); lift.add(turn); let cur: ShipModel | null = null, radius = 22, token = 0, foot = 0;
      swap.current = (sid) => { const my = ++token; void loadShipModel(THREE, sid, LEN[rosterById(sid)?.size ?? 1]).then((m) => { radius = LEN[rosterById(sid)?.size ?? 1]; if (my !== token || !alive) { m.dispose(); return; } if (cur) { turn.remove(cur.root); cur.dispose(); } cur = m; foot = m.foot; m.setGear(1); turn.add(m.root); setReal(m.real); }); };
      swap.current(id);
      const npcG = new THREE.Group(); npcG.position.set(-17 * K, -7.5 * K, 9 * K); npcG.scale.setScalar(4.2 * K); npcG.rotation.y = Math.PI * 0.85; scene.add(npcG); let npcTok = 0;
      npcSwap.current = (nid) => { const my = ++npcTok, n = npcById(nid); if (!n) return; void loadNpc(THREE, n).then((m) => { if (my !== npcTok || !alive || !m) return; npcG.clear(); npcG.add(m); }); };
      npcSwap.current(dealerFor(id).id);
      const resize = () => { const w = el.clientWidth, h = el.clientHeight; renderer.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); };
      const ro = new ResizeObserver(resize); ro.observe(el); resize();
      let raf = 0, t = 0, last = performance.now(); const loop = (now: number) => { raf = requestAnimationFrame(loop); const dt = (now - last) / 1000; last = now; t += dt; let warn = false, lv = 0, hv = 0, rl = 0; if (seqT >= 0 && landRef.current) { seqT += dt; const q = landAt(seqT); setSeqLabel((p) => (p === q.label ? p : q.label)); lv = q.lift; hv = q.iris; rl = q.rail; warn = q.siren; if (q.siren && !stopSiren) stopSiren = siren(); if (!q.siren && stopSiren) { stopSiren(); stopSiren = null; } arm.position.x = 22 * K; if (q.done) { seqT = -1; landRef.current = false; setSeqLabel(''); stopSiren?.(); stopSiren = null; arriveRef.current?.(); } } else if (seqT >= 0) { seqT += dt; if (!goRef.current) seqT = Math.min(seqT, totalSeconds(LAUNCH) - 1.4); const q = seqAt(LAUNCH, seqT); setSeqLabel((p) => (p === q.label ? p : q.label)); lv = q.lift; hv = q.iris; rl = q.rail; warn = q.id === 'warn' || q.id === 'hatch' || q.id === 'lift' || q.id === 'settle'; arm.position.x = (22 - 12 * q.arm) * K; hose.position.x = (-10 - 8 * (1 - q.fuel)) * K; turn.rotation.y *= 1 - Math.min(1, dt * 2); if (q.done) { seqT = -1; setSeqLabel(''); stopSiren?.(); stopSiren = null; onLaunchRef.current(); } } else turn.rotation.y += dt * 0.35; elev.update(lv, hv, t, warn); const py = elev.platformY(lv); lift.position.set(70 * K * rl, py + foot, 0); arm.position.y = py + 6 * K; hose.position.y = py + 3 * K; const lx = lift.position.x, ly = lift.position.y, shake = warn && lv > 0 && lv < 1 ? 0.06 * radius / 22 : 0; cam.position.set(lx + radius * 1.4 + (Math.random() - 0.5) * shake, ly + radius * 0.55 + (Math.random() - 0.5) * shake, radius * 1.6); cam.lookAt(lx, ly - 1, 0); renderer.render(scene, cam); }; raf = requestAnimationFrame(loop);
      const kd = (e: KeyboardEvent) => { if (e.key === 'ArrowLeft') setI((x) => x - 1); if (e.key === 'ArrowRight') setI((x) => x + 1); }; window.addEventListener('keydown', kd);
      dispose = () => { envH?.dispose(); stopSiren?.(); elev.dispose(); cancelAnimationFrame(raf); ro.disconnect(); window.removeEventListener('keydown', kd); token++; if (cur) cur.dispose(); renderer.dispose(); renderer.domElement.remove(); };
    })();
    return () => { alive = false; dispose(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const sp = deepSpaceShip(id), dv = sp.ispS * G0 * Math.log((sp.dryKg + sp.fuelKg) / sp.dryKg);
  const act = (fn: (g: ReturnType<typeof loadGame>) => string | null) => { const g = structuredClone(save); const m = fn(g); saveGame(g); setSave(g); setMsg(m ?? ''); };
  const quals = Object.entries(CLASS_NEEDS).filter(([, n]) => qualifies(r, n).length === 0).map(([k]) => k);
  const tier = careerTier(save.earned);
  return (
    <Box position="fixed" inset={0} bg="#070b14" data-testid="ship-yard">
      <Box ref={host} position="absolute" inset={0} />
      <Box {...glass} top={2} left={2} w={{ base: '200px', md: '280px' }} fontSize="xs">
        <Text className="holo-text" fontWeight={800} fontSize="md" data-testid="yard-name">{r.name}</Text>
        <Text>{r.role} · {r.career} · S{r.size}</Text>
        <Text mt={1}>Cargo {r.cargoT} t · crew {r.crew} · Δv {(dv / 1000).toFixed(0)} km/s</Text>
        <Text>Slots: {Object.entries(r.slots).map(([k, v]) => `${k} ${v}`).join(' · ')}</Text>
        <Text mt={1} opacity={0.8}>Play styles: {(STYLE_OF[id] ?? []).join(' · ') || 'any'}</Text>
        <Text mt={1} data-testid="yard-dealer"><b>{dealerFor(id).name}</b>, {dealerFor(id).role}: “{dealerFor(id).line}”</Text>
        <Text mt={1} opacity={0.8}>Qualifies: {quals.length ? quals.join(', ') : 'none yet'}</Text>
        <Text mt={1} opacity={0.7}>{f.blurb} Model: {real ? 'built' : 'primitives (placeholder)'}.</Text>
        <Text mt={2} fontWeight={700}>{owned ? (selected ? 'Selected · owned' : 'Owned') : `${f.price.toLocaleString()} cr · tier ${f.tier}${tier < f.tier ? ' (locked)' : ''}`}</Text>
        <Flex gap={1} mt={1} wrap="wrap">
          {!owned && <Button size="xs" className="holo-btn" onClick={() => act((g) => ships.buy(g, id))} data-testid="yard-buy">Buy</Button>}
          {owned && !selected && <Button size="xs" className="holo-btn" onClick={() => act((g) => { g.hangar.selected = id; return null; })} data-testid="yard-select">Select</Button>}
          {selected && <Button size="xs" className="holo-btn" onClick={() => play.current?.()} data-testid="yard-launch">Raise lift</Button>}
        </Flex>
        {msg && <Text mt={1} color="orange.300">{msg}</Text>}
      </Box>
      {seqLabel && <Box {...glass} bottom="64px" left="50%" style={{ position: 'absolute', transform: 'translateX(-50%)' }} fontSize="sm" textAlign="center" data-testid="seq-label"><Text className="holo-text" fontWeight={800}>{seqLabel}</Text><Button size="xs" className="holo-btn" mt={1} onClick={() => skip.current?.()}>{landRef.current ? 'Skip' : 'Take off now'}</Button></Box>}
      <Box {...glass} top={2} right={2} fontSize="xs"><Text>{save.credits.toLocaleString()} cr · tier {tier}</Text><Button size="xs" className="holo-btn" mt={1} onClick={onBack}>Back</Button></Box>
      <Flex position="absolute" bottom={3} left="50%" transform="translateX(-50%)" gap={2} align="center" {...{ className: 'holo', borderRadius: 'full', p: 1 }} style={{ position: 'absolute' }}>
        <Button size="sm" className="holo-btn" onClick={() => setI((x) => x - 1)} aria-label="Previous ship" data-testid="yard-prev">◄</Button>
        <Text fontSize="xs" minW="64px" textAlign="center">{((i % order.length) + order.length) % order.length + 1} / {order.length}</Text>
        <Button size="sm" className="holo-btn" onClick={() => setI((x) => x + 1)} aria-label="Next ship" data-testid="yard-next">►</Button>
      </Flex>
    </Box>
  );
}
