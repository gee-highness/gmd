'use client';
// The holographic map (Tab): the real system in 3D, over the flight, which carries on underneath. Drag to turn, wheel to
// zoom from your ship to the whole system, right-drag to pan, double-click to centre, Home to come back. Click a world,
// a city or any spot of ground to go there; shape your orbit before you burn.
import { createGovernor, perfStage } from '@/lib/fly/perf/governor';
import { useEffect, useRef, useState } from 'react';
import { Box, Button, Flex, Input, Text } from '@chakra-ui/react';
import * as THREE from 'three';
import { BODIES, bodyById, type BodyId } from '@/lib/fly/worlds/bodies';
import { helioPos, type V3 } from '@/lib/fly/worlds/frames';
import { heightAt } from '@/lib/fly/worlds/terrain';
import { SITES } from '@/lib/fly/worlds/sites';
import { DESTINATIONS, destinationById, spotId } from '@/lib/fly/sim/quantum';
import { surfacePoint, groundAround } from '@/lib/fly/sim/spaceflight';
import { muOf, radiusOf } from '@/lib/fly/worlds/frames';
import { slopeAt } from '@/lib/fly/sim/touchdown';
import { orbitView } from '@/lib/fly/hud/orbitGlobe';
import { ellipse, latLonOf, rayBall } from '@/lib/fly/hud/holo';

export interface HoloShip { ref: BodyId | 'Sun'; pos: V3; vel: V3; jd: number; landed: boolean }
export interface HoloProps { ship: () => HoloShip; onJump: (dest: string) => void; onOrbit?: (at: 'apo' | 'peri', radius: number) => void; onMarker?: (dest: string) => void; onClose: () => void }
interface Card { title: string; lines: string[]; jump?: string; orbit?: string; marker?: string; mine?: boolean }

const U = 1e6; // one unit of the map is 1,000 km
const unit = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const MARS_LIKE: Record<string, number> = { Sun: 6.957e8 };

export default function HoloMap({ ship, onJump, onOrbit, onMarker, onClose }: HoloProps) {
	const host = useRef<HTMLDivElement>(null), labels = useRef<HTMLDivElement>(null), goTo = useRef<(name: string) => void>(() => {});
	const [card, setCard] = useState<Card | null>(null), [find, setFind] = useState(''), [show, setShow] = useState({ worlds: true, sites: true, orbit: true });
	const [want, setWant] = useState<{ low: number; high: number } | null>(null);
	const shows = useRef(show); shows.current = show;
	const wanted = useRef(want); wanted.current = want;

	useEffect(() => {
		const el = host.current!, tags = labels.current!;
		const renderer = new THREE.WebGLRenderer({ antialias: perfStage() < 1, alpha: true, logarithmicDepthBuffer: true }); const gov = createGovernor(renderer, { name: 'map' });
		renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1)); el.appendChild(renderer.domElement);
		const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, 1e-4, 1e8);
		const start = ship();
		const sceneAxes = (p: V3) => new THREE.Vector3(p[0], p[2], -p[1]); // ecliptic → three
		const worldOf = (id: BodyId | 'Sun', jd: number): V3 => (id === 'Sun' ? [0, 0, 0] : helioPos(id, jd));
		const shipAt = (s: HoloShip): V3 => add(worldOf(s.ref, s.jd), s.pos);
		let focus: BodyId | 'Sun' | 'ship' = start.ref === 'Sun' ? 'ship' : start.ref, pan: V3 = [0, 0, 0];
		let yaw = 0.7, pitch = 0.5, dist = (start.ref === 'Sun' ? 2e11 : radiusOf(start.ref) * 4) / U, easeDist = dist;

		/* the worlds, built as they are first looked at closely */
		const balls = new Map<string, THREE.Group>();
		const ball = (id: BodyId | 'Sun', jd: number) => {
			let g = balls.get(id); if (g) return g;
			g = new THREE.Group(); const sun = id === 'Sun', colour = new THREE.Color(sun ? '#ffd27a' : bodyById(id as BodyId).colour), R = (sun ? MARS_LIKE.Sun! : radiusOf(id as BodyId)) / U;
			const geo = new THREE.SphereGeometry(R, 72, 48), pos = geo.getAttribute('position'), col = new Float32Array(pos.count * 3);
			const sunDir = sun ? null : sceneAxes(unit(sub([0, 0, 0], worldOf(id, jd))));
			const n = new THREE.Vector3();
			for (let i = 0; i < pos.count; i++) {
				n.fromBufferAttribute(pos, i).normalize();
				let shade = 1;
				if (!sun && bodyById(id as BodyId).landable && id !== 'Earth') { const p = latLonOf(id as BodyId, jd, [n.x, -n.z, n.y]); shade = 1 + Math.max(-0.35, Math.min(0.35, heightAt(id as never, p.lat, p.lon) / 9000)); }
				const lit = sunDir ? 0.28 + 0.72 * Math.max(0, n.dot(sunDir)) : 1;
				col.set([colour.r * shade * lit, colour.g * shade * lit, colour.b * shade * lit], i * 3);
			}
			geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
			g.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.9 })));
			g.add(new THREE.LineSegments(new THREE.WireframeGeometry(new THREE.SphereGeometry(R * 1.002, 24, 16)), new THREE.LineBasicMaterial({ color: 0x49d6ff, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending })));
			scene.add(g); balls.set(id, g); return g;
		};
		const line = (color: number, opacity = 0.9) => { const l = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color, transparent: true, opacity })); l.frustumCulled = false; scene.add(l); return l; };
		const mine = line(0x7dffb0), wish = line(0xffc24a);
		const setPath = (l: THREE.Line, pts: V3[], centre: V3, f: V3) => { l.geometry.setFromPoints(pts.map((p) => sceneAxes(sub(add(centre, p), f)).divideScalar(U))); l.visible = pts.length > 1; };
		const rings = BODIES.filter((b) => !b.parent).map((b) => ({ b, l: line(0x2b6c8c, 0.45) }));

		let spots: { x: number; y: number; act: () => void; centre: () => void }[] = [];
		const tagPool: HTMLDivElement[] = [];
		const worldCard = (id: BodyId): Card => {
			const b = bodyById(id), dests = DESTINATIONS.filter((d) => d.body === id && d.kind !== 'orbit');
			return { title: b.name, lines: [`${Math.round(b.radiusKm).toLocaleString()} km radius`, b.landable ? (b.pressurePa ? 'Has air you fly through' : 'No air') : 'Gas: no ground to land on', ...(dests.length ? [`${dests.length} places to go; zoom in to see them`] : [])], jump: `orbit:${id}`, marker: `orbit:${id}` };
		};
		const spotCard = (body: BodyId, lat: number, lon: number, id: string, name: string, extra: string[]): Card => {
			const s = ship(), p = surfacePoint(body, s.jd, lat, lon, 0), day = unit(p).reduce((a, v, i) => a - v * unit(worldOf(body, s.jd))[i]!, 0) > 0;
			let slope = 0; try { slope = slopeAt(groundAround(body as never, lat, lon)); } catch { /* Earth's ground comes from its own tiles */ }
			return { title: name, lines: [day ? 'Daylight now' : 'Night now', body === 'Earth' ? 'Ground is measured on the way down' : slope < 10 ? `Level ground (${slope.toFixed(0)}°)` : `Steep: ${slope.toFixed(0)}°`, ...extra], jump: id, marker: id };
		};
		const centreOn = (id: BodyId | 'Sun' | 'ship', close?: number) => { focus = id; pan = [0, 0, 0]; if (close) easeDist = close; };
		goTo.current = (name: string) => {
			const q = name.trim().toLowerCase(); if (!q) return;
			const b = BODIES.find((x) => x.name.toLowerCase().includes(q) || x.id.toLowerCase() === q);
			if (b) { centreOn(b.id, (b.radiusKm * 1000 * 4) / U); setCard(worldCard(b.id)); return; }
			const d = DESTINATIONS.find((x) => x.name.toLowerCase().includes(q) && x.kind === 'surface');
			if (d) { centreOn(d.body, (radiusOf(d.body) * 2.6) / U); const s = ship(), dir = sceneAxes(unit(surfacePoint(d.body, s.jd, d.lat!, d.lon!, 0))); yaw = Math.atan2(dir.x, dir.z); pitch = Math.asin(Math.max(-1, Math.min(1, dir.y))); setCard(spotCard(d.body, d.lat!, d.lon!, d.id, d.name, [])); }
		};

		let raf = 0, built = 0;
		const draw = () => {
			raf = requestAnimationFrame(draw); gov.frame();
			const s = ship(), w = el.clientWidth, h = el.clientHeight;
			if (renderer.domElement.width !== Math.floor(w * renderer.getPixelRatio())) { renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); }
			const f = add(focus === 'ship' ? shipAt(s) : worldOf(focus, s.jd), pan);
			dist = Math.exp(Math.log(dist) + (Math.log(easeDist) - Math.log(dist)) * 0.18);
			camera.position.set(Math.cos(pitch) * Math.sin(yaw), Math.sin(pitch), Math.cos(pitch) * Math.cos(yaw)).multiplyScalar(dist); camera.lookAt(0, 0, 0); camera.near = Math.max(1e-4, dist * 0.001); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
			const px = h / (2 * Math.tan((camera.fov * Math.PI) / 360));
			const project = (abs: V3) => { const v = sceneAxes(sub(abs, f)).divideScalar(U), d = v.distanceTo(camera.position); v.project(camera); return { x: ((v.x + 1) / 2) * w, y: ((1 - v.y) / 2) * h, on: v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05, d }; };
			const marks: { x: number; y: number; text: string; color: string; act: () => void; centre: () => void }[] = [];
			for (const id of ['Sun', ...BODIES.map((b) => b.id)] as (BodyId | 'Sun')[]) {
				const abs = worldOf(id, s.jd), p = project(abs), R = id === 'Sun' ? MARS_LIKE.Sun! : radiusOf(id), size = (R / U / Math.max(1e-6, p.d)) * px;
				let g = balls.get(id);
				if (!g && (size > 3 || id === 'Sun' || id === focus) && built < 40) { g = ball(id, s.jd); built++; }
				if (!g && p.on && built < 40) { g = ball(id, s.jd); built++; }
				if (g) { g.position.copy(sceneAxes(sub(abs, f)).divideScalar(U)); g.scale.setScalar(Math.max(1, 3.5 / Math.max(1e-6, size))); }
				const parent = id !== 'Sun' ? bodyById(id).parent : null;
				const crowded = !!parent && Math.hypot(p.x - project(worldOf(parent, s.jd)).x, p.y - project(worldOf(parent, s.jd)).y) < 26;
				const near = focus !== 'ship' && focus !== 'Sun' && focus !== id ? project(worldOf(focus, s.jd)) : null, hidden = !!near && p.d > near.d && Math.hypot(p.x - near.x, p.y - near.y) < (radiusOf(focus as BodyId) / U / Math.max(1e-6, near.d)) * px; // behind the world being looked at
				if (p.on && shows.current.worlds && !crowded && !hidden && id !== 'Sun') marks.push({ x: p.x, y: p.y - Math.min(size, h / 3) - 8, text: bodyById(id).name, color: '#bff4ff', act: () => setCard(worldCard(id)), centre: () => centreOn(id, (R * 4) / U) });
				if (id !== 'Sun' && shows.current.sites && size > 70 && p.on) for (const d of SITES) {
					if (d.body !== id) continue;
					const rel = surfacePoint(id, s.jd, d.lat, d.lon, 0), q = project(add(abs, rel)), toCam = sceneAxes(unit(rel)).dot(camera.position.clone().sub(sceneAxes(sub(abs, f)).divideScalar(U)).normalize());
					if (q.on && toCam > 0.25) marks.push({ x: q.x, y: q.y, text: `◆ ${d.name}`, color: '#ffc24a', act: () => setCard(spotCard(id, d.lat, d.lon, d.id, d.name, [d.blurb])), centre: () => centreOn(id, (R * 1.8) / U) });
				}
			}
			for (const r of rings) {
				const pts: V3[] = [], p = helioPos(r.b.id, s.jd), rad = Math.hypot(p[0], p[1]);
				if (r.l.userData.done !== f.join()) { for (let i = 0; i <= 128; i++) pts.push([rad * Math.cos((i / 128) * 2 * Math.PI), rad * Math.sin((i / 128) * 2 * Math.PI), 0]); setPath(r.l, pts, [0, 0, 0], f); r.l.userData.done = f.join(); }
				r.l.visible = shows.current.worlds && dist > 5000;
			}
			/* the ship and the path it is on */
			const me = project(shipAt(s));
			if (me.on) marks.push({ x: me.x, y: me.y, text: '▲ You', color: '#7dffb0', act: () => setCard({ title: 'Your ship', lines: [s.ref === 'Sun' ? 'Between the worlds' : s.landed ? `On the ground, ${bodyById(s.ref).name}` : `Flying near ${bodyById(s.ref).name}`], mine: true }), centre: () => centreOn('ship', s.ref === 'Sun' ? easeDist : (radiusOf(s.ref) * 1.2) / U) });
			if (s.ref !== 'Sun' && !s.landed && shows.current.orbit) {
				const centre = worldOf(s.ref, s.jd), o = orbitView(s.pos, s.vel, muOf(s.ref), radiusOf(s.ref), 128);
				setPath(mine, o.path, centre, f);
				const goal = wanted.current;
				if (goal && o.high !== null && o.path.length > 66) { const P = unit(o.path[64]!), ahead = sub(o.path[65]!, o.path[64]!), k = ahead[0] * P[0] + ahead[1] * P[1] + ahead[2] * P[2], Q = unit([ahead[0] - P[0] * k, ahead[1] - P[1] * k, ahead[2] - P[2] * k]); setPath(wish, ellipse(P, Q, radiusOf(s.ref) + goal.low * 1000, radiusOf(s.ref) + goal.high * 1000), centre, f); } else wish.visible = false;
			} else { mine.visible = false; wish.visible = false; }
			spots = marks;
			while (tagPool.length < marks.length) { const d = document.createElement('div'); d.style.cssText = 'position:absolute;font:600 11px system-ui;white-space:nowrap;text-shadow:0 0 6px #001018;transform:translate(-50%,-50%);pointer-events:none'; tags.appendChild(d); tagPool.push(d); }
			tagPool.forEach((d, i) => { const m = marks[i]; d.style.display = m ? 'block' : 'none'; if (m) { d.textContent = m.text; d.style.color = m.color; d.style.left = `${m.x}px`; d.style.top = `${m.y}px`; } });
			renderer.render(scene, camera);
		};
		draw();

		let drag: { x: number; y: number; moved: number; button: number } | null = null;
		const down = (e: PointerEvent) => { drag = { x: e.clientX, y: e.clientY, moved: 0, button: e.button }; el.setPointerCapture(e.pointerId); };
		const move = (e: PointerEvent) => {
			if (!drag) return;
			const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
			if (drag.button === 2) { const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0), up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1), k = (dist * U * 1.2) / el.clientHeight, v = right.multiplyScalar(-dx * k).add(up.multiplyScalar(dy * k)); pan = add(pan, [v.x, -v.z, v.y]); }
			else { yaw -= dx * 0.006; pitch = Math.max(-1.5, Math.min(1.5, pitch + dy * 0.006)); }
		};
		const nearest = (e: MouseEvent) => { const r = el.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; return { x, y, hit: spots.map((m) => ({ m, d: Math.hypot((m.x - x) * 0.6, m.y - y) })).filter((c) => c.d < 16).sort((a, b) => a.d - b.d)[0]?.m }; };
		const up = (e: PointerEvent) => {
			const d = drag; drag = null; if (!d || d.moved > 6 || d.button !== 0) return;
			const n = nearest(e); if (n.hit) { n.hit.act(); return; }
			/* a bare spot of ground on the world being looked at */
			if (focus === 'ship' || focus === 'Sun' || !bodyById(focus).landable) { setCard(null); return; }
			const s = ship(), centre = sceneAxes(sub(worldOf(focus, s.jd), add(worldOf(focus, s.jd), pan))).divideScalar(U);
			const dir = new THREE.Vector3((n.x / el.clientWidth) * 2 - 1, 1 - (n.y / el.clientHeight) * 2, 0.5).unproject(camera).sub(camera.position).normalize(), from = camera.position.clone().sub(centre);
			const hit = rayBall([from.x, from.y, from.z], [dir.x, dir.y, dir.z], radiusOf(focus) / U);
			if (!hit) { setCard(null); return; }
			const p = latLonOf(focus, s.jd, [hit[0], -hit[2], hit[1]]), id = spotId(focus, p.lat, p.lon);
			setCard(spotCard(focus, p.lat, p.lon, id, destinationById(id)?.name ?? 'Spot', []));
		};
		const dbl = (e: MouseEvent) => nearest(e).hit?.centre();
		const wheel = (e: WheelEvent) => { e.preventDefault(); easeDist = Math.max(0.02, Math.min(2e7, easeDist * Math.exp(e.deltaY * 0.0012))); };
		const noMenu = (e: Event) => e.preventDefault();
		el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('dblclick', dbl); el.addEventListener('wheel', wheel, { passive: false }); el.addEventListener('contextmenu', noMenu);
		const key = (e: KeyboardEvent) => {
			const t = e.target as HTMLElement | null;
			if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); onClose(); return; }
			if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
			if (e.key === 'Home') { e.preventDefault(); e.stopPropagation(); const s = ship(); centreOn(s.ref === 'Sun' ? 'ship' : s.ref, (s.ref === 'Sun' ? 2e11 : radiusOf(s.ref) * 4) / U); }
		};
		window.addEventListener('keydown', key, true);
		return () => {
			cancelAnimationFrame(raf); window.removeEventListener('keydown', key, true);
			el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('dblclick', dbl); el.removeEventListener('wheel', wheel); el.removeEventListener('contextmenu', noMenu);
			scene.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); (m.material as THREE.Material | undefined)?.dispose(); });
			renderer.dispose(); renderer.domElement.remove(); tags.textContent = '';
		};
	// eslint-disable-next-line react-hooks/exhaustive-deps -- the map reads the live ship through ship(); it is built once
	}, []);

	const now = ship(), R = now.ref === 'Sun' ? 0 : radiusOf(now.ref), o = card?.mine && now.ref !== 'Sun' && !now.landed ? orbitView(now.pos, now.vel, muOf(now.ref), R, 8) : null;
	const plan = o && o.high !== null ? want ?? { low: Math.round(Math.max(0, o.low) / 1000), high: Math.round(o.high / 1000) } : null;
	return (
		<Box position="fixed" inset={0} zIndex={60} bg="rgba(2,8,18,0.86)" color="#d6f4ff" data-testid="holo-map" role="dialog" aria-label="Holographic map">
			<Box ref={host} position="absolute" inset={0} cursor="grab" style={{ touchAction: 'none' }} />
			<Box ref={labels} position="absolute" inset={0} pointerEvents="none" overflow="hidden" />
			<Flex position="absolute" top="8px" left="8px" gap={2} align="center" wrap="wrap">
				<Input size="sm" w="220px" placeholder="Find a world or city" value={find} onChange={(e) => setFind(e.target.value)} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') goTo.current(find); if (e.key === 'Escape') onClose(); }} aria-label="Find a place" data-testid="holo-find" />
				{(['worlds', 'sites', 'orbit'] as const).map((k) => <Button key={k} size="xs" className="holo-btn" aria-pressed={show[k]} opacity={show[k] ? 1 : 0.5} onClick={() => setShow((v) => ({ ...v, [k]: !v[k] }))}>{k === 'worlds' ? 'Worlds' : k === 'sites' ? 'Places' : 'My orbit'}</Button>)}
			</Flex>
			<Button position="absolute" top="8px" right="8px" size="sm" className="holo-btn" onClick={onClose} data-testid="holo-close">Close (Tab)</Button>
			<Text position="absolute" bottom="44px" left="8px" fontSize="xs" opacity={0.75} pointerEvents="none">Drag turns · wheel zooms · right-drag pans · double-click centres · Home returns · click anything, or any ground</Text>
			{card && <Box position="absolute" right="8px" top="56px" w="min(280px, 80vw)"><Box className="holo" p={3} data-testid="holo-card">
				<Text fontWeight={800}>{card.title}</Text>
				{card.lines.map((l) => <Text key={l} fontSize="xs" opacity={0.85}>{l}</Text>)}
				<Flex gap={2} mt={2} wrap="wrap">
					{card.jump && <Button size="xs" className="holo-btn" onClick={() => { onJump(card.jump!); onClose(); }} data-testid="holo-jump">{card.jump.startsWith('orbit:') ? 'Jump to orbit' : 'Land here'}</Button>}
					{card.marker && onMarker && !card.marker.startsWith('spot:') && <Button size="xs" variant="ghost" onClick={() => { onMarker(card.marker!); onClose(); }}>Set as marker</Button>}
				</Flex>
				{plan && onOrbit && <Box mt={2} fontSize="xs">
					<Text>Low point {plan.low.toLocaleString()} km</Text>
					<input type="range" min={20} max={Math.round((R * 2) / 1000)} value={plan.low} onChange={(e) => setWant({ low: +e.target.value, high: Math.max(+e.target.value, plan.high) })} aria-label="Wanted low point" style={{ width: '100%' }} />
					<Text>High point {plan.high.toLocaleString()} km</Text>
					<input type="range" min={20} max={Math.round((R * 6) / 1000)} value={plan.high} onChange={(e) => setWant({ low: Math.min(plan.low, +e.target.value), high: +e.target.value })} aria-label="Wanted high point" style={{ width: '100%' }} />
					<Flex gap={2} mt={1}>
						<Button size="xs" className="holo-btn" onClick={() => { onOrbit('apo', R + plan.high * 1000); onClose(); }}>Fly the high point</Button>
						<Button size="xs" className="holo-btn" onClick={() => { onOrbit('peri', R + plan.low * 1000); onClose(); }}>Fly the low point</Button>
					</Flex>
				</Box>}
			</Box></Box>}
		</Box>
	);
}
