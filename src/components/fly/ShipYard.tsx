// src/components/fly/ShipYard.tsx
'use client';
// The Vault ship yard: a 3D bay with the chosen ship on a turntable (primitive models for now), ◄ ► to browse, a ship card with class, size, cargo, Δv,
// slots and which mission classes it qualifies for, and Buy / Select / Launch. Only the ship on show is built; the previous one is disposed.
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
import { G0 } from '@/lib/fly/sim/spaceflight';

const glass = { className: 'holo', borderRadius: 'lg', p: 3, style: { position: 'absolute' as const } };
export default function ShipYard({ onBack, onLaunch }: { onBack: () => void; onLaunch: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const order = ROSTER.map((r) => r.id);
  const [save, setSave] = useState(() => loadGame());
  const [i, setI] = useState(() => Math.max(0, order.indexOf(loadGame().hangar.selected)));
  const [msg, setMsg] = useState('');
  const [seqLabel, setSeqLabel] = useState(''); const play = useRef<(() => void) | null>(null); const skip = useRef<(() => void) | null>(null);
  const onLaunchRef = useRef(onLaunch); onLaunchRef.current = onLaunch;
  const [real, setReal] = useState(false);
  const swap = useRef<((id: string) => void) | null>(null), npcSwap = useRef<((id: string) => void) | null>(null);
  const id = order[(i + order.length) % order.length], r = rosterById(id)!, f = shipById(id)!;
  const owned = save.hangar.owned.includes(id), selected = save.hangar.selected === id;
  useEffect(() => { swap.current?.(id); npcSwap.current?.(dealerFor(id).id); }, [id]);
  useEffect(() => {
    const el = host.current; if (!el) return; let alive = true, dispose = () => {};
    void (async () => {
      const THREE = await import('three'); if (!alive) return;
      const renderer = new THREE.WebGLRenderer({ antialias: true }); renderer.setPixelRatio(Math.min(2, window.devicePixelRatio)); el.appendChild(renderer.domElement);
      const scene = new THREE.Scene(); scene.background = new THREE.Color(0x070b14); scene.fog = new THREE.Fog(0x070b14, 60, 220);
      const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 600);
      scene.add(new THREE.HemisphereLight(0xbfe8ff, 0x202838, 0.9)); const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(10, 20, 14); scene.add(key);
      const floor = new THREE.Mesh(new THREE.CylinderGeometry(34, 36, 1, 48), new THREE.MeshStandardMaterial({ color: 0x1a2230, metalness: 0.7, roughness: 0.4 })); floor.position.y = -8; scene.add(floor);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(30, 0.25, 8, 64), new THREE.MeshBasicMaterial({ color: 0x6eebff })); ring.rotation.x = Math.PI / 2; ring.position.y = -7.4; scene.add(ring);
      const lift = new THREE.Group(); scene.add(lift); const arm = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 14), new THREE.MeshStandardMaterial({ color: 0xff8a3a })); arm.position.set(10, 6, 0); scene.add(arm);
      const irisM = new THREE.MeshStandardMaterial({ color: 0x10151f }); const irisL = new THREE.Mesh(new THREE.BoxGeometry(34, 1, 68), irisM), irisR = irisL.clone(); irisL.position.set(-17, 46, 0); irisR.position.set(17, 46, 0); scene.add(irisL, irisR);
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(14, 14, 0.5, 32), new THREE.MeshBasicMaterial({ color: 0xffb040 })); pad.position.set(70, -7.5, 0); scene.add(pad);
      const hose = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 12, 8), new THREE.MeshStandardMaterial({ color: 0x66d0ff })); hose.position.set(-10, -4, 0); hose.rotation.z = Math.PI / 2; scene.add(hose);
      let seqT = -1; play.current = () => { seqT = 0; }; skip.current = () => { seqT = totalSeconds(LAUNCH) + 1; };
      const turn = new THREE.Group(); lift.add(turn); let cur: ShipModel | null = null, radius = 22, token = 0;
      swap.current = (sid) => { const my = ++token; void loadShipModel(THREE, sid, 22).then((m) => { if (my !== token || !alive) { m.dispose(); return; } if (cur) { turn.remove(cur.root); cur.dispose(); } cur = m; turn.add(m.root); setReal(m.real); }); };
      swap.current(id);
      const npcG = new THREE.Group(); npcG.position.set(-17, -7.5, 9); npcG.scale.setScalar(4.2); npcG.rotation.y = Math.PI * 0.85; scene.add(npcG); let npcTok = 0;
      npcSwap.current = (nid) => { const my = ++npcTok, n = npcById(nid); if (!n) return; void loadNpc(THREE, n).then((m) => { if (my !== npcTok || !alive || !m) return; npcG.clear(); npcG.add(m); }); };
      npcSwap.current(dealerFor(id).id);
      const resize = () => { const w = el.clientWidth, h = el.clientHeight; renderer.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); };
      const ro = new ResizeObserver(resize); ro.observe(el); resize();
      let raf = 0, t = 0, last = performance.now(); const loop = (now: number) => { raf = requestAnimationFrame(loop); const dt = (now - last) / 1000; last = now; t += dt; if (seqT >= 0) { seqT += dt; const q = seqAt(LAUNCH, seqT); setSeqLabel((p) => (p === q.label ? p : q.label)); lift.position.set(70 * q.rail, 26 * q.lift, 0); arm.position.x = 22 - 12 * q.arm; hose.position.x = -10 - 8 * (1 - q.fuel); irisL.position.x = -17 - 18 * q.iris; irisR.position.x = 17 + 18 * q.iris; turn.rotation.y *= 1 - Math.min(1, dt * 2); if (q.done) { seqT = -1; setSeqLabel(''); onLaunchRef.current(); } } else turn.rotation.y += dt * 0.35; const lx = lift.position.x, ly = lift.position.y; cam.position.set(lx + radius * 1.4, ly + radius * 0.55, radius * 1.6); cam.lookAt(lx, ly - 1, 0); renderer.render(scene, cam); }; raf = requestAnimationFrame(loop);
      const kd = (e: KeyboardEvent) => { if (e.key === 'ArrowLeft') setI((x) => x - 1); if (e.key === 'ArrowRight') setI((x) => x + 1); }; window.addEventListener('keydown', kd);
      dispose = () => { cancelAnimationFrame(raf); ro.disconnect(); window.removeEventListener('keydown', kd); token++; if (cur) cur.dispose(); renderer.dispose(); renderer.domElement.remove(); };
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
          {selected && <Button size="xs" className="holo-btn" onClick={() => play.current?.()} data-testid="yard-launch">Launch</Button>}
        </Flex>
        {msg && <Text mt={1} color="orange.300">{msg}</Text>}
      </Box>
      {seqLabel && <Box {...glass} bottom="64px" left="50%" style={{ position: 'absolute', transform: 'translateX(-50%)' }} fontSize="sm" textAlign="center" data-testid="seq-label"><Text className="holo-text" fontWeight={800}>{seqLabel}</Text><Button size="xs" className="holo-btn" mt={1} onClick={() => skip.current?.()}>Skip</Button></Box>}
      <Box {...glass} top={2} right={2} fontSize="xs"><Text>{save.credits.toLocaleString()} cr · tier {tier}</Text><Button size="xs" className="holo-btn" mt={1} onClick={onBack}>Back</Button></Box>
      <Flex position="absolute" bottom={3} left="50%" transform="translateX(-50%)" gap={2} align="center" {...{ className: 'holo', borderRadius: 'full', p: 1 }} style={{ position: 'absolute' }}>
        <Button size="sm" className="holo-btn" onClick={() => setI((x) => x - 1)} aria-label="Previous ship" data-testid="yard-prev">◄</Button>
        <Text fontSize="xs" minW="64px" textAlign="center">{((i % order.length) + order.length) % order.length + 1} / {order.length}</Text>
        <Button size="sm" className="holo-btn" onClick={() => setI((x) => x + 1)} aria-label="Next ship" data-testid="yard-next">►</Button>
      </Flex>
    </Box>
  );
}
