'use client';
// src/components/fly/CharacterView.tsx - a turntable view of one person built from a Look.
import { perfStage } from '@/lib/fly/perf/governor';
import { useEffect, useRef, useState } from 'react';
import { Box, Text } from '@chakra-ui/react';
import type { Look } from '@/lib/fly/npc/look';
import type { Character } from '@/lib/fly/npc/character';

export default function CharacterView({ look, focus = 'body' }: { look: Look; focus?: 'body' | 'face' | 'head' | 'feet' }) {
	const host = useRef<HTMLDivElement>(null), rebuild = useRef<((l: Look) => void) | null>(null), view = useRef(focus), latest = useRef(look);
	const [missing, setMissing] = useState(false), [loading, setLoading] = useState(true);
	view.current = focus; latest.current = look;

	useEffect(() => {
		const el = host.current; if (!el) return;
		let alive = true, dispose = () => {};
		void (async () => {
			const THREE = await import('three'), { createCharacter } = await import('@/lib/fly/npc/character');
			if (!alive) return;
			const renderer = new THREE.WebGLRenderer({ antialias: perfStage() < 1, alpha: true }); renderer.setPixelRatio(Math.min(perfStage() >= 1 ? 1.25 : 2, window.devicePixelRatio));
			renderer.toneMapping = THREE.ACESFilmicToneMapping; el.appendChild(renderer.domElement);
			const { RoomEnvironment } = await import('three/examples/jsm/environments/RoomEnvironment.js');
			if (!alive) return;
			const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(28, 1, 0.05, 40);
			const pmrem = new THREE.PMREMGenerator(renderer); scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.55; // so metal has something to reflect
			scene.add(new THREE.HemisphereLight(0xdfe9ff, 0x2a2030, 1.3));
			const key = new THREE.DirectionalLight(0xfff0dc, 2.2); key.position.set(1.5, 2.5, 2.5); scene.add(key);
			const rim = new THREE.DirectionalLight(0x6ad0ff, 1.4); rim.position.set(-2, 2, -2); scene.add(rim);
			const floor = new THREE.Mesh(new THREE.CircleGeometry(0.7, 48), new THREE.MeshStandardMaterial({ color: 0x12283a, roughness: 0.8 })); floor.rotation.x = -Math.PI / 2; scene.add(floor);

			let cur: Character | null = null, ticket = 0, busy = false, queued: Look | null = null, yaw = 0.35, drag: number | null = null;
			const show = async (l: Look) => {
				if (busy) { queued = l; return; }
				busy = true; const my = ++ticket; setLoading(true);
				const next = await createCharacter(THREE, l, undefined, { hairDetail: 1 });
				if (!alive || my !== ticket) next?.dispose();
				else if (next) { next.group.rotation.y = yaw; scene.add(next.group); cur?.dispose(); cur = next; el.dataset.ready = '1'; setMissing(false); }
				else setMissing(true);
				busy = false;
				if (queued && alive) { const q = queued; queued = null; void show(q); } else if (alive) setLoading(false);
			};
			rebuild.current = (l) => void show(l);
			void show(latest.current);

			const down = (e: PointerEvent) => { drag = e.clientX; el.setPointerCapture(e.pointerId); };
			const move = (e: PointerEvent) => { if (drag === null) return; yaw += (e.clientX - drag) * 0.012; drag = e.clientX; };
			const up = () => { drag = null; };
			let zoom = 1, lift = 0; // wheel: closer (down to a hand's breadth from the boots); the view follows the pointer height
			const wheel = (e: WheelEvent) => { e.preventDefault(); zoom = Math.min(1, Math.max(0.12, zoom * Math.exp(e.deltaY * 0.0015))); };
			const hover = (e: PointerEvent) => { const r = el.getBoundingClientRect(); lift = 1 - (e.clientY - r.top) / Math.max(1, r.height); };
			el.addEventListener('wheel', wheel, { passive: false }); el.addEventListener('pointermove', hover);
			el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up);
			const size = () => { const w = el.clientWidth, h = el.clientHeight; if (!w || !h) return; renderer.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); };
			const ro = new ResizeObserver(size); ro.observe(el); size();
			const at = new THREE.Vector3(0, 0.92, 0), eye = new THREE.Vector3(0, 1.1, 4.2);
			let raf = 0;
			const loop = (now: number) => {
				raf = requestAnimationFrame(loop);
				const head = view.current === 'head', face = view.current === 'face' || head, feet = view.current === 'feet', h = latest.current.height;
				at.lerp(new THREE.Vector3(0, feet ? 0.2 : head ? h - 0.3 : face ? h - 0.13 : h * 0.54, 0), 0.12);
				eye.lerp(new THREE.Vector3(0, feet ? 0.34 : head ? h - 0.25 : face ? h - 0.1 : h * 0.62, feet ? 1.15 : head ? 2.1 : face ? 1.25 : h * 2.45), 0.12);
				const focus = at.clone(), from = eye.clone(); if (zoom < 1 && !feet) { focus.y = at.y + (lift * h * 0.9 - at.y) * (1 - zoom); from.y = focus.y + (eye.y - at.y) * zoom; from.z = eye.z * zoom; }
				cam.position.copy(from); cam.lookAt(focus);
				if (cur) { cur.group.rotation.y = yaw; cur.tick(now / 1000); }
				renderer.render(scene, cam);
			};
			raf = requestAnimationFrame(loop);
			dispose = () => {
				cancelAnimationFrame(raf); ro.disconnect(); el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('wheel', wheel); el.removeEventListener('pointermove', hover);
				cur?.dispose(); floor.geometry.dispose(); renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove();
			};
		})();
		return () => { alive = false; rebuild.current = null; dispose(); };
	}, []);
	useEffect(() => { rebuild.current?.(look); }, [look]);

	return (
		<Box position="relative" w="100%" h="100%" minH="260px">
			<Box ref={host} position="absolute" inset={0} cursor="grab" style={{ touchAction: 'none' }} data-testid="character-view" />
			{loading && !missing && <Box position="absolute" inset={0} display="flex" flexDirection="column" alignItems="center" justifyContent="center" gap={3} pointerEvents="none" data-testid="character-loading" role="status" aria-live="polite" style={{ background: 'rgba(3,10,20,.45)' }}>
				<style>{'@keyframes charspin{to{transform:rotate(360deg)}} @keyframes charpulse{0%,100%{opacity:.45}50%{opacity:1}}'}</style>
				<div style={{ width: 46, height: 46, borderRadius: '50%', border: '3px solid rgba(110,220,255,.25)', borderTopColor: '#7fe0ff', animation: 'charspin 0.9s linear infinite' }} />
				<Text fontSize="sm" color="#bfefff" style={{ animation: 'charpulse 1.4s ease-in-out infinite' }}>Building your character…</Text>
			</Box>}
			{missing && <Text position="absolute" top="40%" left={4} right={4} textAlign="center" fontSize="sm" data-testid="character-missing">The 3D preview needs the character pack. On this computer run: node scripts/fly-people-build.mjs. Your choices are still saved.</Text>}
		</Box>
	);
}
