'use client';
// src/components/fly/BaseView.tsx
// First-person walk through the Vault base (docs/fly/23): WASD/arrows + drag to look (touch: left half moves, right half looks),
// collision from base/layout.ts, E / tap prompt to use a screen (opens the Terminal at that tab), launch console starts the yard sequence.
import { createGovernor, perfStage } from '@/lib/fly/perf/governor';
import { gfx } from '@/lib/fly/menu/settings';
import { Box, Button, Text } from '@chakra-ui/react';
import { useEffect, useRef, useState } from 'react';
import { EYE, GANTRY, SPAWN, moveWithCollision, roomAt, roomById, screenAt, type Screen } from '@/lib/fly/base/layout';
import { loadGame } from '@/lib/fly/game/store';
import { usePadFrames } from '@/components/input/usePad';
import { setupLook, type EnvHandle } from '@/lib/fly/gfx/env';
import { buildBase, type BaseScene } from './baseScene';
import Terminal from './Terminal';

export default function BaseView({ onBack, onLaunch }: { onBack: () => void; onLaunch: () => void }) {
  const host = useRef<HTMLDivElement>(null), use = useRef<() => void>(() => {});
  const [prompt, setPrompt] = useState<Screen | null>(null), [room, setRoom] = useState('Bay gallery'), [panel, setPanel] = useState<string | null>(null), [ready, setReady] = useState(false);
  const pad = useRef({ fwd: 0, side: 0, turn: 0, look: 0 });
  usePadFrames(({ pad: p, pressed }) => { pad.current = { fwd: -p.ly, side: p.lx, turn: p.rx, look: -p.ry }; for (const b of pressed) { if (b === 'cross') use.current(); else if (b === 'circle') { setPanel(null); } } });
  const panelRef = useRef<string | null>(null); panelRef.current = panel;
  const [rev, setRev] = useState(0); // bumps when the chosen ship changes (Band: Launch with this / a called ship arrives), rebuilding the scene with the new ship on the elevator
  useEffect(() => { const h = () => setRev((n) => n + 1); window.addEventListener('fly:shipChanged', h); return () => window.removeEventListener('fly:shipChanged', h); }, []);
  useEffect(() => {
    const el = host.current!; let alive = true, dispose = () => {};
    (async () => {
      const THREE = await import('three'); if (!alive) return;
      const renderer = new THREE.WebGLRenderer({ antialias: perfStage() < 1 }); renderer.setPixelRatio(gfx(window.devicePixelRatio).pr); el.appendChild(renderer.domElement);
      const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0b0818); scene.fog = new THREE.Fog(0x0b0818, 40, 400);
      const cam = new THREE.PerspectiveCamera(72, 1, 0.05, 1500); let envH: EnvHandle | null = null;
      void setupLook(THREE, renderer, scene, { intensity: 0.35, exposure: 1.1 }).then((h) => { if (alive) envH = h; else h.dispose(); });
      const sel = loadGame().hangar.selected ?? 'kestrel', base: BaseScene = await buildBase(THREE, scene, sel); if (!alive) { base.dispose(); return; } setReady(true);
      const q = new URLSearchParams(window.location.search); let x: number = SPAWN.x, z: number = SPAWN.z, yaw = Math.PI * 0 + (q.get('yaw') ? Number(q.get('yaw')) : 0), pitch = 0, bob = 0, t = 0, last = performance.now(), cur: Screen | null = null, curRoom = '';
      if (q.get('x')) { x = Number(q.get('x')); z = Number(q.get('z') ?? z); }
      const keys = new Set<string>(); const kd = (e: KeyboardEvent) => { if (panelRef.current) return; const k = e.key.toLowerCase(); keys.add(k); if (k === 'e' || k === 'enter') use.current(); }, ku = (e: KeyboardEvent) => keys.delete(e.key.toLowerCase());
      window.addEventListener('keydown', kd); window.addEventListener('keyup', ku);
      let drag: { id: number; lx: number; ly: number; left: boolean } | null = null, stick: { id: number; x0: number; y0: number; dx: number; dy: number } | null = null; const cv = renderer.domElement; cv.style.touchAction = 'none';
      const pd = (e: PointerEvent) => { if (panelRef.current) return; const left = e.pointerType === 'touch' && e.clientX < cv.clientWidth / 2; if (left) stick = { id: e.pointerId, x0: e.clientX, y0: e.clientY, dx: 0, dy: 0 }; else drag = { id: e.pointerId, lx: e.clientX, ly: e.clientY, left }; cv.setPointerCapture(e.pointerId); };
      const pm = (e: PointerEvent) => { if (stick && e.pointerId === stick.id) { stick.dx = (e.clientX - stick.x0) / 50; stick.dy = (e.clientY - stick.y0) / 50; } else if (drag && e.pointerId === drag.id) { yaw += (e.clientX - drag.lx) * 0.005; pitch = Math.max(-1.1, Math.min(1.1, pitch - (e.clientY - drag.ly) * 0.005)); drag.lx = e.clientX; drag.ly = e.clientY; } };
      const pu = (e: PointerEvent) => { if (stick?.id === e.pointerId) stick = null; if (drag?.id === e.pointerId) drag = null; };
      cv.addEventListener('pointerdown', pd); cv.addEventListener('pointermove', pm); cv.addEventListener('pointerup', pu); cv.addEventListener('pointercancel', pu);
      use.current = () => { if (!cur) return; if (cur.opens === 'launch') onLaunch(); else setPanel(cur.opens); };
      const gov = createGovernor(renderer, { fit: () => resize(), name: 'hall' }); const resize = () => { renderer.setSize(el.clientWidth, el.clientHeight); cam.aspect = el.clientWidth / el.clientHeight; cam.updateProjectionMatrix(); }; const ro = new ResizeObserver(resize); ro.observe(el); resize();
      // footsteps: a short filtered thud, duller in carpeted quarters, ringing on the gantry plate
      let audio: AudioContext | null = null; const step = () => { try { audio ??= new AudioContext(); const where = roomAt(x, z), o = audio.createOscillator(), g = audio.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(where === 'gantry' || where === 'bay' ? 150 : 90, audio.currentTime); o.frequency.exponentialRampToValueAtTime(40, audio.currentTime + 0.09); g.gain.setValueAtTime(0.05, audio.currentTime); g.gain.exponentialRampToValueAtTime(0.0008, audio.currentTime + 0.1); o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + 0.11); } catch { /* no audio */ } };
      let raf = 0; const loop = (now: number) => {
        raf = requestAnimationFrame(loop); gov.frame(now); const dt = Math.min(0.1, (now - last) / 1000); last = now; t += dt;
        if (!panelRef.current) {
          const gp = pad.current, dz = (v: number) => (Math.abs(v) < 0.15 ? 0 : v); pitch = Math.max(-1.1, Math.min(1.1, pitch + dz(gp.look) * 1.6 * dt));
          const turn = (keys.has('arrowright') ? 1 : 0) - (keys.has('arrowleft') ? 1 : 0) + dz(gp.turn) * 1.3; yaw += turn * 1.8 * dt; pitch = Math.max(-1.1, Math.min(1.1, pitch + ((keys.has('arrowup') ? 1 : 0) - (keys.has('arrowdown') ? 1 : 0)) * 1.2 * dt));
          let fwd = (keys.has('w') ? 1 : 0) - (keys.has('s') ? 1 : 0), side = (keys.has('d') ? 1 : 0) - (keys.has('a') ? 1 : 0); fwd += dz(gp.fwd); side += dz(gp.side); if (stick) { fwd -= Math.max(-1, Math.min(1, stick.dy)); side += Math.max(-1, Math.min(1, stick.dx)); }
          const len = Math.hypot(fwd, side); if (len > 1) { fwd /= len; side /= len; } const sp = (keys.has('shift') ? 4.2 : 2.4) * dt, fx = Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = Math.sin(yaw);
          if (len > 0.05) { [x, z] = moveWithCollision(x, z, (fx * fwd + rx * side) * sp, (fz * fwd + rz * side) * sp); const was = Math.floor(bob / Math.PI); bob += dt * 8 * Math.min(1, len); if (Math.floor(bob / Math.PI) !== was) step(); }
        }
        const s = screenAt(x, z, yaw); if (s?.id !== cur?.id) { cur = s; setPrompt(s); } const rm = roomAt(x, z), nm = rm === 'gantry' ? 'Lift gantry' : rm ? roomById(rm).name : ''; if (nm && nm !== curRoom) { curRoom = nm; setRoom(nm); }
        base.update({ t, x, z, bay: 1, near: cur?.id ?? null });
        const y = EYE + Math.sin(bob) * 0.025; cam.position.set(x, y, z); cam.rotation.order = 'YXZ'; cam.rotation.set(pitch, -yaw, 0); void GANTRY;
        renderer.render(scene, cam);
      }; raf = requestAnimationFrame(loop);
      dispose = () => { cancelAnimationFrame(raf); ro.disconnect(); window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); cv.removeEventListener('pointerdown', pd); cv.removeEventListener('pointermove', pm); cv.removeEventListener('pointerup', pu); envH?.dispose(); base.dispose(); renderer.dispose(); renderer.domElement.remove(); };
    })();
    return () => { alive = false; dispose(); };
  }, [rev]); // eslint-disable-line react-hooks/exhaustive-deps
  const glass = { className: 'holo', borderRadius: 'lg' } as const;
  return (
    <Box position="fixed" inset={0} bg="#0b0818" data-testid="base-view">
      <Box ref={host} position="absolute" inset={0} />
      <Box {...glass} position="absolute" top={2} left={2} px={3} py={2} fontSize="sm"><Text className="holo-text" fontWeight={800} data-testid="base-room">{room}</Text><Text fontSize="xs" opacity={0.75}>WASD move · drag or arrows look · E use · Shift run</Text></Box>
      <Button size="sm" className="holo-btn" position="absolute" top={2} right={2} onClick={onBack}>Leave base</Button>
      <Box position="absolute" top="50%" left="50%" w="6px" h="6px" borderRadius="full" bg="rgba(255,233,176,0.8)" transform="translate(-50%,-50%)" pointerEvents="none" />
      {prompt && !panel && <Button className="holo-btn" position="absolute" bottom="14%" left="50%" transform="translateX(-50%)" onClick={() => use.current()} data-testid="base-prompt">E · {prompt.opens === 'launch' ? 'Launch sequence' : prompt.label}</Button>}
      {!ready && <Text position="absolute" top="45%" left="50%" transform="translateX(-50%)" className="holo-text">Descending to the base…</Text>}
      {panel && <Box position="absolute" inset={0} overflow="auto" bg="rgba(11,8,24,0.88)" zIndex={5} data-testid="base-panel"><Terminal initialTab={panel} onBack={() => setPanel(null)} onFly={() => setPanel(null)} /></Box>}
    </Box>
  );
}
