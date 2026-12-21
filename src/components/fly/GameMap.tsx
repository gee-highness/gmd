// src/components/fly/GameMap.tsx - the map (Tab): the same true-scale 3D Solar System as the /stars page (lib/solar/scene), at the game's own time,
// with your ship in it. Drag to turn, wheel or pinch to zoom, click a world to fly the view there and see where you can go. The close-up map with
// cities, ground spots and orbit shaping is one button away.
'use client';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Box, Button, Flex, Input, Text } from '@chakra-ui/react';
import { BODY_IDS, SolarScene, type BodyId as SolarId, type V3 } from '@/lib/solar/scene';
import { LADDER } from '@/lib/solar/ladder';
import { BODIES, bodyById, type BodyId } from '@/lib/fly/worlds/bodies';
import { helioPos, radiusOf } from '@/lib/fly/worlds/frames';
import { DESTINATIONS } from '@/lib/fly/sim/quantum';
import { loadGame } from '@/lib/fly/game/store';
import { missionMarkers } from '@/lib/fly/game/mapmarks';
import type { HoloShip } from './HoloMap';

const AU = 1.495978707e11;
/** ecliptic metres → the solar scene's axes, AU */
const toScene = (p: readonly number[]): V3 => [p[0]! / AU, p[2]! / AU, -p[1]! / AU];
const inScene = (id: string): id is SolarId => (BODY_IDS as string[]).includes(id);
const glass = { bg: 'rgba(10,10,14,0.72)', border: '1px solid rgba(255,255,255,0.14)', borderRadius: 'md' } as const;

export default function GameMap({ ship, onJump, onMarker, onDetail, onClose }: { ship: () => HoloShip; onJump: (dest: string) => void; onMarker?: (dest: string) => void; onDetail: () => void; onClose: () => void }) {
	const holder = useRef<HTMLDivElement>(null), scene = useRef<SolarScene | null>(null);
	const labels = useRef<Record<string, HTMLElement | null>>({}), me = useRef<HTMLDivElement>(null);
	const pointers = useRef(new Map<number, { x: number; y: number }>()), pinch = useRef(0), moved = useRef(0);
	const [picked, setPicked] = useState<BodyId | null>(null), [stop, setStop] = useState<string>(''), [find, setFind] = useState(''), [ready, setReady] = useState(false);
	const cb = useRef({ ship, onDetail, onClose }); cb.current = { ship, onDetail, onClose }; /* the flight re-renders many times a second: the map is built once */
	const reduce = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

	const fly = useCallback((id: BodyId) => {
		const ship = cb.current.ship;
		setPicked(id); setStop('');
		const s = scene.current; if (!s) return;
		const seen: SolarId = inScene(id) ? id : (bodyById(id).parent as SolarId) ?? 'Sun'; /* a moon the model does not draw: its planet, with room for it */
		void s.flyTo(seen, inScene(id) ? (radiusOf(id) * 5) / AU : (Math.hypot(...helioPos(id, ship().jd).map((v, i) => v - helioPos(seen as BodyId, ship().jd)[i]!) as [number, number, number]) * 2.4) / AU, reduce);
	}, [reduce]);
	const view = useCallback((id: string) => { const l = LADDER.find((x) => x.id === id); if (!l) return; setStop(id); setPicked(null); void scene.current?.flyTo(l.focus, l.distanceAu, reduce); }, [reduce]);

	useEffect(() => {
		const ship = () => cb.current.ship(), onDetail = () => cb.current.onDetail(), onClose = () => cb.current.onClose();
		const host = holder.current!; const el = document.createElement('canvas');
		el.setAttribute('role', 'img'); el.setAttribute('aria-label', 'The Solar System now. Drag to turn, scroll or pinch to zoom, click a world.');
		el.style.cssText = 'width:100%;height:100%;display:block;position:absolute;inset:0'; host.prepend(el);
		let sc: SolarScene;
		try { sc = new SolarScene(el, { dprCap: 1.5 }); } catch { el.remove(); onDetail(); return; } /* no WebGL for a second view: the close-up map takes over */
		scene.current = sc; void sc.loadTextures();
		const fit = () => { const r = host.getBoundingClientRect(); sc.resize(Math.max(1, Math.round(r.width)), Math.max(1, Math.round(r.height))); };
		fit(); const ro = new ResizeObserver(fit); ro.observe(host);
		/* open where you are: round your own world, or the inner planets when you are between worlds */
		const s0 = ship();
		if (s0.ref !== 'Sun' && inScene(s0.ref)) void sc.flyTo(s0.ref, (radiusOf(s0.ref) * 6) / AU, true); else void sc.flyTo('Sun', LADDER[1]!.distanceAu, true);
		let raf = 0, shown = false;
		const loop = () => {
			raf = requestAnimationFrame(loop);
			const s = ship(), list = sc.render(s.jd); if (!list) return;
			if (!shown) { shown = true; setReady(true); }
			/* labels: the body in view first, then the nearest; one that would sit on another is hidden */
			const placed: { x: number; y: number; w: number }[] = [];
			for (const l of [...list].sort((a, b) => (a.id === sc.displayFocus ? -1 : b.id === sc.displayFocus ? 1 : a.distanceAu - b.distanceAu))) {
				const node = labels.current[l.id]; if (!node) continue;
				const w = l.id.length * 7 + 22, clash = l.visible && placed.some((q) => Math.abs(q.x - l.x) < (q.w + w) / 2 && Math.abs(q.y - l.y) < 24), on = l.visible && !clash;
				if (on) placed.push({ x: l.x + w / 2, y: l.y, w });
				node.style.opacity = on ? '1' : '0'; node.style.pointerEvents = on ? 'auto' : 'none'; node.style.transform = `translate(${l.x + 8}px, ${l.y - 11}px)`;
			}
			const at = s.ref === 'Sun' ? toScene(s.pos) : inScene(s.ref) ? ((b: V3, r: V3): V3 => [b[0] + r[0], b[1] + r[1], b[2] + r[2]])(sc.bodyPosition(s.ref), toScene(s.pos)) : toScene(helioPos(s.ref, s.jd).map((v, i) => v + s.pos[i]!));
			const p = sc.project(at);
			if (me.current) { me.current.style.display = p.visible ? 'block' : 'none'; me.current.style.transform = `translate(${p.x}px, ${p.y}px)`; }
		};
		loop();
		const wheel = (e: WheelEvent) => { e.preventDefault(); sc.zoom(Math.exp(e.deltaY * 0.0014)); };
		host.addEventListener('wheel', wheel, { passive: false });
		const key = (e: KeyboardEvent) => {
			const t = e.target as HTMLElement | null;
			if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); onClose(); return; }
			if (!(t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) e.stopPropagation(); /* the flight underneath does not take keys meant for the map */
		};
		window.addEventListener('keydown', key, true);
		return () => { cancelAnimationFrame(raf); ro.disconnect(); window.removeEventListener('keydown', key, true); host.removeEventListener('wheel', wheel); sc.dispose(); el.remove(); scene.current = null; };
	}, []);

	const down = (e: React.PointerEvent) => { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved.current = 0; };
	const move = (e: React.PointerEvent) => {
		const prev = pointers.current.get(e.pointerId), s = scene.current; if (!prev || !s) return;
		pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved.current += Math.abs(e.clientX - prev.x) + Math.abs(e.clientY - prev.y);
		if (pointers.current.size === 1) s.orbit(-(e.clientX - prev.x) * 0.006, -(e.clientY - prev.y) * 0.006);
		else if (pointers.current.size === 2) { const [a, b] = [...pointers.current.values()]; const d = Math.hypot(a!.x - b!.x, a!.y - b!.y); if (pinch.current > 0 && d > 0) s.zoom(pinch.current / d); pinch.current = d; }
	};
	const up = (e: React.PointerEvent) => { pointers.current.delete(e.pointerId); if (pointers.current.size < 2) pinch.current = 0; };

	const search = () => {
		const q = find.trim().toLowerCase(); if (!q) return;
		const b = BODIES.find((x) => x.name.toLowerCase().includes(q) || x.id.toLowerCase() === q);
		const d = b ? null : DESTINATIONS.find((x) => x.name.toLowerCase().includes(q) && x.kind !== 'orbit');
		if (b) fly(b.id); else if (d) fly(d.body);
	};
	const body = picked ? bodyById(picked) : null;
	const places = picked ? DESTINATIONS.filter((d) => d.body === picked && d.kind !== 'orbit').slice(0, 12) : [];
	const jobs = picked === 'Moon' || picked === 'Earth' ? missionMarkers(loadGame().active).flatMap((m) => (picked === 'Moon' ? (m.node.startsWith('moon') ? m.jobs : []) : m.node.startsWith('moon') ? [] : m.jobs)) : [];
	const go = (dest: string) => { onJump(dest); onClose(); };

	return (
		<Box position="fixed" inset={0} zIndex={60} bg="#02030a" color="#e8edf5" data-testid="game-map" role="dialog" aria-label="Map">
			<style>{`[data-testid="tutorial"]{display:none !important}`}</style>
			<Box ref={holder} position="absolute" inset={0} cursor="grab" style={{ touchAction: 'none' }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
			<Box position="absolute" inset={0} pointerEvents="none" overflow="hidden">
				{BODY_IDS.map((id) => (
					<Box as="button" type="button" key={id} ref={(el: HTMLElement | null) => { labels.current[id] = el; }} position="absolute" left={0} top={0} opacity={0} pointerEvents="none" fontSize="xs" fontWeight={600} px={2} h="22px" borderRadius="full" bg="rgba(10,10,10,0.55)" border="1px solid rgba(255,255,255,0.14)" whiteSpace="nowrap" aria-label={`View ${id}`} onClick={() => fly(id as BodyId)}>{id}</Box>
				))}
				<Box ref={me} position="absolute" left={0} top={0} data-testid="map-you"><Box w="10px" h="10px" ml="-5px" mt="-5px" transform="rotate(45deg)" bg="#7dffb0" boxShadow="0 0 8px #7dffb0" /><Text fontSize="xs" fontWeight={700} color="#7dffb0" ml="8px" mt="-12px">You</Text></Box>
			</Box>
			{!ready && <Flex position="absolute" inset={0} align="center" justify="center" pointerEvents="none"><Text fontSize="sm" opacity={0.7}>Loading the Solar System…</Text></Flex>}
			<Flex position="absolute" top="8px" left="8px" gap={2} align="center">
				<Input size="sm" w="200px" placeholder="Find a world or place" value={find} onChange={(e) => setFind(e.target.value)} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') search(); if (e.key === 'Escape') onClose(); }} {...glass} />
			</Flex>
			<Flex position="absolute" top="8px" right="8px" gap={2}>
				<Button size="sm" {...glass} color="#e8edf5" onClick={onDetail} data-testid="map-detail">Surface and orbit map</Button>
				<Button size="sm" {...glass} color="#e8edf5" onClick={onClose} data-testid="holo-close">Close (Tab)</Button>
			</Flex>
			<Flex position="absolute" bottom="14px" left="50%" style={{ transform: 'translateX(-50%)' }} gap={1} p={1} {...glass} align="center">
				{LADDER.map((l) => <Button key={l.id} size="xs" variant={stop === l.id ? 'solid' : 'ghost'} colorScheme={stop === l.id ? 'orange' : undefined} color={stop === l.id ? undefined : 'inherit'} aria-pressed={stop === l.id} onClick={() => view(l.id)}>{l.label}</Button>)}
			</Flex>
			{body && (
				<Box position="absolute" right="8px" top="52px" w="min(270px, 80vw)" maxH="70vh" overflowY="auto" p={3} {...glass} data-testid="map-card">
					<Text fontWeight={800}>{body.name}</Text>
					<Text fontSize="xs" opacity={0.8}>{Math.round(body.radiusKm).toLocaleString()} km radius · {body.landable ? (body.pressurePa ? 'air you fly through' : 'no air') : 'gas: nowhere to land'}</Text>
					{jobs.length > 0 && <Text fontSize="xs" color="#ffd27a">◆ {jobs.join(' · ')}</Text>}
					<Button size="xs" mt={2} w="100%" colorScheme="orange" onClick={() => go(`orbit:${body.id}`)} data-testid="map-jump-orbit">Jump to orbit</Button>
					{places.map((d) => (
						<Flex key={d.id} gap={1} mt={1}>
							<Button size="xs" flex="1" justifyContent="flex-start" variant="outline" color="inherit" onClick={() => go(d.id)}>{d.name}</Button>
							{onMarker && <Button size="xs" variant="ghost" color="inherit" aria-label={`Set ${d.name} as marker`} onClick={() => { onMarker(d.id); onClose(); }}>◎</Button>}
						</Flex>
					))}
				</Box>
			)}
		</Box>
	);
}
