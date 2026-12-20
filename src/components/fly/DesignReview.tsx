'use client';
// src/components/fly/DesignReview.tsx - every cyborg part on a turntable, with Approve and Reject. Only approved designs are ever shown in the game
// (npc/cyber/approval.ts); the answers are saved in this browser, so approving needs no new build. Pick a part on the left, look at it on the body,
// then press Approve or Reject. "Approve slot" says yes to every part of a slot at once.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Box, Button, Flex, Text } from '@chakra-ui/react';
import { ABILITY_TEXT, OPTIONS, SLOTS, SLOT_LABEL, defaultCyber, optionOf, rollCyber, statsOf, combinations, type Cyber, type Slot } from '@/lib/fly/npc/cyber/catalog';
import { isApproved, loadApprovals, saveApprovals, setApproved, type Approvals } from '@/lib/fly/npc/cyber/approval';
import { HAIR_STYLES, defaultLook, sanitizeLook, type Look } from '@/lib/fly/npc/look';
import type { Character } from '@/lib/fly/npc/character';

/** where the camera looks for each slot: height of the target (m), distance, turn (rad) */
const FOCUS: Record<Slot, { y: number; d: number; yaw: number }> = {
	head: { y: 1.5, d: 1.5, yaw: 0.45 }, neck: { y: 1.5, d: 0.9, yaw: 0.4 }, chest: { y: 1.3, d: 1.5, yaw: 0.35 }, shoulders: { y: 1.38, d: 1.35, yaw: 0.6 }, armL: { y: 1.12, d: 1.9, yaw: 0.6 }, armR: { y: 1.12, d: 1.9, yaw: -0.6 },
	waist: { y: 1.05, d: 1.5, yaw: 0.4 }, legs: { y: 0.62, d: 2.4, yaw: 0.45 }, back: { y: 1.2, d: 2.0, yaw: Math.PI - 0.5 }, finish: { y: 1.0, d: 3.2, yaw: 0.5 }, glow: { y: 1.0, d: 3.2, yaw: 0.5 },
};
const STAT_NAMES: [keyof ReturnType<typeof statsOf>['stats'], string, number][] = [['speed', 'Speed', 1], ['jump', 'Jump', 1], ['jets', 'Jet seconds', 0], ['glide', 'Glide', 0], ['armour', 'Armour', 0], ['carry', 'Carry kg', 20], ['air', 'Air min', 60], ['scan', 'Scan m', 40], ['hack', 'Hacking', 1], ['stealth', 'Stealth', 1], ['fire', 'Firepower', 0], ['power', 'Power', 0], ['mass', 'Weight kg', 0]];
const fmt = (v: number) => (Math.abs(v) < 10 && !Number.isInteger(v) ? v.toFixed(2) : String(Math.round(v)));

function Viewer({ look, slot, spin }: { look: Look; slot: Slot; spin: boolean }) {
	const host = useRef<HTMLDivElement>(null), apply = useRef<(l: Look, s: Slot, sp: boolean) => void>(() => {});
	const latest = useRef({ look, slot, spin }); latest.current = { look, slot, spin };
	useEffect(() => { apply.current(look, slot, spin); }, [look, slot, spin]);
	useEffect(() => {
		const el = host.current; if (!el) return; let alive = true, raf = 0, stop = () => {};
		void (async () => {
			const THREE = await import('three'), { createCharacter } = await import('@/lib/fly/npc/character'), { RoomEnvironment } = await import('three/examples/jsm/environments/RoomEnvironment.js');
			if (!alive) return;
			const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); renderer.setPixelRatio(Math.min(2, window.devicePixelRatio)); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05; el.appendChild(renderer.domElement);
			const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(28, 1, 0.05, 40), pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
			const key = new THREE.DirectionalLight(0xfff0dc, 2.2); key.position.set(1.5, 2.5, 2.5); scene.add(key); const rim = new THREE.DirectionalLight(0x6ad0ff, 1.8); rim.position.set(-2, 2, -2.2); scene.add(rim); scene.add(new THREE.HemisphereLight(0xdfe9ff, 0x2a2030, 0.5));
			const floor = new THREE.Mesh(new THREE.CircleGeometry(0.8, 48), new THREE.MeshStandardMaterial({ color: 0x12283a, roughness: 0.6, metalness: 0.3 })); floor.rotation.x = -Math.PI / 2; scene.add(floor);
			let cur: Character | null = null, busy = false, queued: Look | null = null, yaw = 0, want = FOCUS.chest, drag: number | null = null, auto = true, zoom = 1, t0 = performance.now(), ty = 1.2, td = 2, tyaw = 0.4;
			const show = async (l: Look) => {
				if (busy) { queued = l; return; } busy = true;
				const next = await createCharacter(THREE, l, undefined, { showAll: true, hairDetail: 1 });
				if (!alive) next?.dispose(); else if (next) { next.group.rotation.y = 0; scene.add(next.group); cur?.dispose(); cur = next; el.dataset.ready = '1'; }
				busy = false; if (queued && alive) { const q = queued; queued = null; void show(q); }
			};
			apply.current = (l, s, sp) => { want = FOCUS[s]; auto = sp; yaw = want.yaw; zoom = 1; void show(l); };
			const size = () => { const w = el.clientWidth || 600, h = el.clientHeight || 600; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }; size(); const ro = new ResizeObserver(size); ro.observe(el);
			const down = (e: PointerEvent) => { drag = e.clientX; auto = false; renderer.domElement.setPointerCapture(e.pointerId); }, move = (e: PointerEvent) => { if (drag !== null) { yaw += (e.clientX - drag) * 0.01; drag = e.clientX; } }, up = () => { drag = null; }, wheel = (e: WheelEvent) => { e.preventDefault(); zoom = Math.max(0.35, Math.min(2, zoom * (e.deltaY > 0 ? 1.1 : 0.9))); };
			renderer.domElement.addEventListener('pointerdown', down); renderer.domElement.addEventListener('pointermove', move); renderer.domElement.addEventListener('pointerup', up); renderer.domElement.addEventListener('wheel', wheel, { passive: false });
			const tick = () => {
				raf = requestAnimationFrame(tick); const t = (performance.now() - t0) / 1000;
				if (auto) yaw += 0.006; ty += (want.y - ty) * 0.08; td += (want.d * zoom - td) * 0.08; tyaw += (yaw - tyaw) * 0.25;
				cam.position.set(Math.sin(tyaw) * td, ty + td * 0.08, Math.cos(tyaw) * td); cam.lookAt(0, ty, 0);
				cur?.tick(t); cur?.drive({ jet: 0.5 + 0.5 * Math.sin(t * 2), effort: 0.5 + 0.5 * Math.sin(t) }); renderer.render(scene, cam);
			};
			apply.current(latest.current.look, latest.current.slot, latest.current.spin);
			tick();
			stop = () => { cancelAnimationFrame(raf); ro.disconnect(); cur?.dispose(); renderer.domElement.remove(); renderer.dispose(); pm.dispose(); };
		})();
		return () => { alive = false; stop(); };
	}, []);
	return <Box ref={host} position="absolute" inset={0} data-testid="design-view" />;
}

export default function DesignReview() {
	const [hair, setHair] = useState<Look['hairStyle']>('long'), [slot, setSlot] = useState<Slot>('chest'), [ap, setAp] = useState<Approvals>({}), [body, setBody] = useState<Cyber>(defaultCyber), [spin, setSpin] = useState(true), [note, setNote] = useState('');
	useEffect(() => { setAp(loadApprovals()); const q = new URLSearchParams(location.search), s = q.get('slot'); if (s && (SLOTS as readonly string[]).includes(s)) setSlot(s as Slot); const hs = q.get('hair'); if (hs) setHair(hs as Look['hairStyle']); const o = q.get('option'); if (o && s) setBody((b) => ({ ...b, [s]: o })); }, []);
	const look = useMemo(() => sanitizeLook({ ...defaultLook('female'), outfit: 'cyborg', cyber: body, height: 1.7, hairStyle: hair }), [body, hair]);
	const build = useMemo(() => statsOf(body), [body]);
	const choose = (id: string) => { setBody((b) => ({ ...b, [slot]: id })); };
	const mark = (id: string, on: boolean) => { const n = setApproved(ap, slot, id, on); setAp(n); saveApprovals(n); };
	const markSlot = (on: boolean) => { let n = ap; for (const o of OPTIONS[slot]) n = setApproved(n, slot, o.id, on); setAp(n); saveApprovals(n); };
	const count = (s: Slot) => OPTIONS[s].filter((o) => isApproved(s, o.id, ap)).length;
	const total = SLOTS.reduce((n, s) => n + OPTIONS[s].length, 0), yes = SLOTS.reduce((n, s) => n + count(s), 0);
	const colour = (k: 'plate' | 'under' | 'light') => <label style={{ fontSize: 12, display: 'flex', gap: 4, alignItems: 'center' }}>{k}<input type="color" aria-label={`${k} colour`} value={body[k]} onChange={(e) => setBody((b) => ({ ...b, [k]: e.target.value }))} style={{ width: 30, height: 20, background: 'transparent', border: 0 }} /></label>;
	return (
		<Flex position="fixed" inset={0} bg="#040b14" color="#d6f4ff" direction={{ base: 'column', md: 'row' }} data-testid="designs">
			<Box position="relative" flex={1} minH={{ base: '45%', md: 0 }}>
				<Viewer look={look} slot={slot} spin={spin} />
				<Box position="absolute" top={2} left={3} pointerEvents="none"><Text fontWeight={800} letterSpacing=".12em">CYBORG DESIGN REVIEW</Text><Text fontSize="xs" opacity={0.75}>{yes} of {total} parts approved · {combinations().toExponential(2)} bodies possible · drag to turn, wheel to zoom</Text></Box>
				<Flex position="absolute" bottom={2} left={3} gap={2} wrap="wrap" align="center">
					<Button size="xs" className="holo-btn" onClick={() => setSpin((s) => !s)}>{spin ? 'Stop turning' : 'Turn'}</Button>
					<Button size="xs" className="holo-btn" onClick={() => setBody(rollCyber(Date.now() >>> 0))} data-testid="roll">Roll a body</Button>
					<Button size="xs" className="holo-btn" onClick={() => setBody(defaultCyber())}>Starter body</Button>
					<select aria-label="Hair style" value={hair} onChange={(e) => setHair(e.target.value as Look['hairStyle'])} style={{ background: '#0b1a2a', color: '#d6f4ff', fontSize: 12, padding: '2px 4px' }}>{HAIR_STYLES.map((h) => <option key={h} value={h}>{h}</option>)}</select>
					{colour('plate')}{colour('under')}{colour('light')}
				</Flex>
				<Box position="absolute" top="52px" left={3} fontSize="xs" bg="rgba(4,11,20,.7)" border="1px solid rgba(110,220,255,.3)" borderRadius="md" p={2} maxW="260px">
					<Text fontWeight={700} mb={1}>This body plays like</Text>
					<Flex wrap="wrap" gap={x(1)}>{STAT_NAMES.map(([k, label, base]) => { const v = build.stats[k], d = v - base; return <Box key={k} px={1.5} py={0.5} bg="rgba(110,220,255,.12)" borderRadius="sm">{label} {fmt(v)}{d !== 0 && <Text as="span" color={d > 0 ? (k === 'mass' ? 'orange.300' : 'green.300') : (k === 'mass' ? 'green.300' : 'orange.300')}> ({d > 0 ? '+' : ''}{fmt(d)})</Text>}</Box>; })}</Flex>
					<Text mt={1} opacity={0.8}>Power draw leaves the jets and guns {Math.round(build.uptime * 100)}% fed.</Text>
					{build.abilities.length > 0 && <Text mt={1} opacity={0.9}>Can: {build.abilities.map((a) => ABILITY_TEXT[a].split(':')[0]!.split(' (')[0]!.toLowerCase()).join(' · ')}</Text>}
				</Box>
			</Box>
			<Flex direction="column" w={{ base: '100%', md: '470px' }} h={{ base: '55%', md: '100%' }} borderLeft="1px solid rgba(110,220,255,.3)">
				<Flex gap={1} p={2} wrap="wrap" borderBottom="1px solid rgba(110,220,255,.25)">
					{SLOTS.map((s) => <Button key={s} size="xs" className="holo-btn" aria-pressed={slot === s} outline={slot === s ? '2px solid #7fe0ff' : 'none'} onClick={() => setSlot(s)} data-testid={`slot-${s}`}>{SLOT_LABEL[s]} {count(s)}/{OPTIONS[s].length}</Button>)}
				</Flex>
				<Flex gap={2} px={2} py={1} align="center" borderBottom="1px solid rgba(110,220,255,.15)">
					<Text fontSize="xs" flex={1}>{SLOT_LABEL[slot]}: {count(slot)} of {OPTIONS[slot].length} approved</Text>
					<Button size="xs" className="holo-btn" onClick={() => markSlot(true)} data-testid="approve-slot">Approve slot</Button>
					<Button size="xs" className="holo-btn" onClick={() => markSlot(false)}>Reject slot</Button>
				</Flex>
				<Box flex={1} overflowY="auto" px={2} py={1}>
					{OPTIONS[slot].map((o) => {
						const ok = isApproved(slot, o.id, ap), no = ap[`${slot}:${o.id}`] === 0, sel = body[slot] === o.id;
						return (
							<Box key={o.id} p={2} my={1} borderRadius="md" border={`1px solid ${sel ? '#7fe0ff' : 'rgba(110,220,255,.2)'}`} bg={sel ? 'rgba(110,220,255,.1)' : 'transparent'} cursor="pointer" onClick={() => choose(o.id)} data-testid={`opt-${slot}-${o.id}`}>
								<Flex align="center" gap={2}><Text fontWeight={700} flex={1}>{o.name}</Text>
									<Button size="xs" className="holo-btn" outline={ok ? '2px solid #5dff9a' : 'none'} aria-pressed={ok} onClick={(e) => { e.stopPropagation(); mark(o.id, true); }} data-testid={`yes-${slot}-${o.id}`}>✓ Approve</Button>
									<Button size="xs" className="holo-btn" outline={no ? '2px solid #ff6b6b' : 'none'} aria-pressed={no} onClick={(e) => { e.stopPropagation(); mark(o.id, false); }}>✗ Reject</Button>
								</Flex>
								<Text fontSize="xs" opacity={0.85}>{o.blurb}</Text>
								<Flex wrap="wrap" gap={1} mt={1}>
									{Object.entries(o.d).map(([k, v]) => <Box key={k} px={1.5} fontSize="10px" bg="rgba(110,220,255,.12)" borderRadius="sm">{k} {(v as number) > 0 ? '+' : ''}{v}</Box>)}
									{(o.abilities ?? []).map((a) => <Box key={a} px={1.5} fontSize="10px" bg="rgba(255,190,90,.2)" borderRadius="sm" title={ABILITY_TEXT[a]}>{a}</Box>)}
								</Flex>
							</Box>
						);
					})}
				</Box>
				<Flex gap={2} p={2} borderTop="1px solid rgba(110,220,255,.25)" align="center">
					<Button size="xs" className="holo-btn" onClick={() => { void navigator.clipboard?.writeText(JSON.stringify(ap)); setNote('Approvals copied'); }}>Copy approvals</Button>
					<Text fontSize="xs" opacity={0.8}>{note || 'Saved in this browser as you go. The game only shows approved parts.'}</Text>
				</Flex>
			</Flex>
		</Flex>
	);
}
const x = (n: number) => n;
void optionOf;
