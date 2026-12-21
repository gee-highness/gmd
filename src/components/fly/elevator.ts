// The Vault vehicle elevator, in the spirit of the big hangar lifts in GTA Online: a flat hazard-striped platform rides up a
// square shaft on hydraulic pistons while amber beacons sweep and chase lights run, two hatch leaves slide apart overhead first,
// and the ship rolls off onto the surface rail. Pure three.js, driven by one call per frame: update(lift, hatch, time, warn).
import type * as THREE_NS from 'three';
import { pbrMaterial, scaleUV, type SurfaceKind } from '@/lib/fly/gfx/pbr';
type T = typeof THREE_NS;
export const SHAFT = { half: 20, depth: 30, deckTop: -0.05, bay: -30, platform: 36 } as const;
export interface Elevator { root: THREE_NS.Group; platform: THREE_NS.Group; update(lift: number, hatch: number, t: number, warn: boolean): void; platformY(lift: number): number; dispose(): void }
/** The platform is 200 m x 200 m (base platform 36 units x LIFT_SCALE): room for a 160 m S4 capital ship with margin all round. */
export const PLATFORM_M = 200;
export const LIFT_SCALE = PLATFORM_M / SHAFT.platform;
/** Height of the shaft's concrete deck above the shaft floor, in Vault units: the Launch Hall's floor stands on it (docs/fly/36). */
export const FLOOR_Y = 30 * LIFT_SCALE - 0.06 + SHAFT.deckTop * LIFT_SCALE;
export function buildElevator(THREE: T, scene: THREE_NS.Scene, o: { northWall?: boolean; /** the pad is the floor of a hall whose public wing stands on its north side: no slab or hazard band there */ hall?: boolean } = {}): Elevator {
	const k = LIFT_SCALE, root = new THREE.Group(); root.scale.setScalar(k); scene.add(root);
	const { half, depth, deckTop, bay, platform: P } = SHAFT, own: { dispose(): void }[] = [], add = <O extends THREE_NS.Object3D>(o: O) => { root.add(o); return o; };
	const pb = (k: SurfaceKind, o: Parameters<typeof pbrMaterial>[2] = {}) => { const r = pbrMaterial(THREE, k, { size: 512, ...o }); own.push(r); return r.material; };
	const conc = pb('concrete', { color: 0x565a66 }), plate = pb('diamondPlate', { color: 0x55617a }), dark = pb('darkMetal'), steel = pb('brushedSteel', { color: 0xb4bcc8 }), haz = pb('hazard', { tint: 0xf2b418 }); dark.side = THREE.DoubleSide;
	const glow = new THREE.MeshBasicMaterial({ color: 0xffb454 }), metal = steel; own.push(glow);

	const hzMat = (_rx: number, _ry: number) => haz;
	// Surface slab with a square opening (four strips) and a hazard frame around it.
	const slab = (x: number, z: number, w: number, d: number) => { const m = new THREE.Mesh(scaleUV(new THREE.BoxGeometry(w, 1, d), 1.4), conc); m.position.set(x, deckTop - 0.5, z); add(m); };
	const S = 160; if (!o.hall) slab(0, -(half + S / 2), S * 2, S); slab(0, half + S / 2, S * 2, S); slab(-(half + S / 2), 0, S, half * 2); slab(half + S / 2, 0, S, half * 2);
	for (const [x, z, w, d] of ([[0, -half - 1.5, half * 2 + 6, 3], [0, half + 1.5, half * 2 + 6, 3], [-half - 1.5, 0, 3, half * 2], [half + 1.5, 0, 3, half * 2]] as const).filter((_, i) => !(o.hall && i === 0))) { const f = new THREE.Mesh(scaleUV(new THREE.PlaneGeometry(w, d), 1.5), hzMat(w / 6, d / 6)); f.rotation.x = -Math.PI / 2; f.position.set(x, deckTop + 0.02, z); add(f); }
	// Hatch leaves: two heavy plates that slide apart.
	const leafG = scaleUV(new THREE.BoxGeometry(half + 0.4, 0.15, half * 2 + 0.4), 0.9), leafL = new THREE.Mesh(leafG, plate), leafR = new THREE.Mesh(leafG, plate); leafL.position.y = leafR.position.y = deckTop - 0.085 /* a hair under the floor round it: no flicker where they meet */; add(leafL); add(leafR);
	for (const leaf of [leafL, leafR]) { const e = new THREE.Mesh(scaleUV(new THREE.BoxGeometry(1.6, 0.16, half * 2 + 0.4), 1.5), hzMat(0.3, 6)); e.position.y = 0.005; e.position.x = leaf === leafL ? half / 2 : -half / 2; leaf.add(e); }
	// Shaft walls (the two walls facing the camera are left out as a cutaway), guide rails and light strips.
	const wallH = Math.abs(bay) + 1; for (const [x, z, ry] of (o.northWall === false ? [[-half, 0, Math.PI / 2]] : [[-half, 0, Math.PI / 2], [0, -half, 0]]) as readonly (readonly [number, number, number])[]) { const w = new THREE.Mesh(scaleUV(new THREE.PlaneGeometry(half * 2, wallH), 1.2), dark); w.position.set(x, bay / 2 - 0.5, z); w.rotation.y = ry; add(w); for (let k = -3; k <= 3; k++) { const r = new THREE.Mesh(new THREE.BoxGeometry(ry ? 0.4 : 0.4, wallH, 0.4), metal); r.position.set(x + (ry ? 0.3 : k * 5.5), bay / 2 - 0.5, z + (ry ? k * 5.5 : 0.3)); add(r); } for (let y = deckTop - 2; y > bay; y -= 4) { const l = new THREE.Mesh(new THREE.BoxGeometry(ry ? 0.2 : 1.6, 0.25, ry ? 1.6 : 0.2), glow); l.position.set(x + (ry ? 0.35 : 0), y, z + (ry ? 0 : 0.35)); add(l); } }
	const bayFloor = new THREE.Mesh(scaleUV(new THREE.BoxGeometry(half * 2, 1, half * 2), 0.9), plate); bayFloor.position.y = bay - 0.5; add(bayFloor);
	const bayRing = new THREE.Mesh(new THREE.TorusGeometry(half * 0.7, 0.18, 8, 48), glow); bayRing.rotation.x = Math.PI / 2; bayRing.position.y = bay + 0.1; add(bayRing);
	// Platform: deck, hazard border, skirt, four hydraulic pistons, corner beacons and chase lights.
	const plat = new THREE.Group(); root.add(plat);
	const deck = new THREE.Mesh(scaleUV(new THREE.BoxGeometry(P, 1.2, P), 0.9), plate); deck.position.y = deckTop - 0.6; plat.add(deck);
	for (const [x, z, w, d] of [[0, -P / 2 + 1.2, P - 1, 2.4], [0, P / 2 - 1.2, P - 1, 2.4], [-P / 2 + 1.2, 0, 2.4, P - 5], [P / 2 - 1.2, 0, 2.4, P - 5]] as const) { const b = new THREE.Mesh(scaleUV(new THREE.PlaneGeometry(w, d), 1.5), hzMat(w / 5, d / 5)); b.rotation.x = -Math.PI / 2; b.position.set(x, deckTop + 0.02, z); plat.add(b); }
	const skirt = new THREE.Mesh(scaleUV(new THREE.BoxGeometry(P + 0.4, 2.4, P + 0.4), 0.8), dark); skirt.position.y = deckTop - 2.2; plat.add(skirt);
	const pistons: THREE_NS.Mesh[] = [], pg = new THREE.CylinderGeometry(0.9, 0.9, 1, 12), pm = new THREE.MeshStandardMaterial({ color: 0xd4dae4, metalness: 1, roughness: 0.18, roughnessMap: (steel as THREE_NS.MeshStandardMaterial).roughnessMap, normalMap: (steel as THREE_NS.MeshStandardMaterial).normalMap }); own.push(pg, pm);
	for (const [x, z] of [[-13, -13], [13, -13], [-13, 13], [13, 13]] as const) { const p = new THREE.Mesh(pg, pm); p.position.x = x; p.position.z = z; add(p); pistons.push(p); }
	const beacons: { head: THREE_NS.Mesh; cone: THREE_NS.Mesh }[] = [], coneG = new THREE.ConeGeometry(4, 14, 16, 1, true), coneM = new THREE.MeshBasicMaterial({ color: 0xffb454, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false }); own.push(coneG, coneM);
	for (const [x, z] of [[-P / 2 + 1, -P / 2 + 1], [P / 2 - 1, -P / 2 + 1], [-P / 2 + 1, P / 2 - 1], [P / 2 - 1, P / 2 - 1]] as const) { const post = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.3, 2.6, 8), metal); post.position.set(x, deckTop + 1.3, z); plat.add(post); const head = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 8), new THREE.MeshBasicMaterial({ color: 0xff9a2e })); head.position.set(x, deckTop + 2.8, z); plat.add(head); const cone = new THREE.Mesh(coneG, coneM); cone.rotation.z = Math.PI / 2; cone.position.set(x, deckTop + 2.8, z); const pivot = new THREE.Group(); pivot.position.set(x, deckTop + 2.8, z); cone.position.set(7, 0, 0); pivot.add(cone); plat.add(pivot); beacons.push({ head, cone: pivot as unknown as THREE_NS.Mesh }); }
	const chase: THREE_NS.Mesh[] = [], cl = new THREE.BoxGeometry(0.9, 0.25, 0.9); own.push(cl); for (let i = 0; i < 24; i++) { const m = new THREE.Mesh(cl, new THREE.MeshBasicMaterial({ color: 0x5b3a12 })); const u = i / 24 * 4, side = Math.floor(u), f = (u - side) * (P - 3) - (P - 3) / 2; m.position.set(side === 0 ? f : side === 2 ? -f : side === 1 ? (P - 3) / 2 : -(P - 3) / 2, deckTop + 0.2, side === 1 ? f : side === 3 ? -f : side === 0 ? -(P - 3) / 2 : (P - 3) / 2); plat.add(m); chase.push(m); }
	const lamp = new THREE.PointLight(0xffa850, 0, 60, 1.6); plat.add(lamp);
	// thin cool light lines set into the deck, framing the parking spot
	const lineM = new THREE.MeshBasicMaterial({ color: 0x3fc4ff }); own.push(lineM); for (const r of [P * 0.2, P * 0.36]) { const ring = new THREE.Mesh(new THREE.RingGeometry(r, r + 0.09, 96), lineM); ring.rotation.x = -Math.PI / 2; ring.position.y = deckTop + 0.03; plat.add(ring); }
	const local = (lift: number) => bay + 0.05 + (0 - bay - 0.05) * lift, platformY = (lift: number) => local(lift) * k;
	return {
		root, platform: plat, platformY,
		update(lift, hatch, t, warn) {
			const y = local(lift); plat.position.y = y; const open = Math.max(0, Math.min(1, hatch));
			leafL.position.x = -half / 2 - open * (half + 2); leafR.position.x = half / 2 + open * (half + 2);
			for (const p of pistons) { const h = Math.max(0.1, y + deckTop - 2.4 - bay); p.scale.y = h; p.position.y = bay + h / 2; }
			beacons.forEach((b, i) => { b.cone.rotation.y = t * (warn ? 5 : 0.6) + i * Math.PI / 2; (b.head.material as THREE_NS.MeshBasicMaterial).color.setHex(warn && Math.sin(t * 9 + i) > 0 ? 0xffe0a0 : 0xff9a2e); });
			coneM.opacity = warn ? 0.28 : 0.08; lamp.intensity = warn ? 55 + 25 * Math.sin(t * 9) : 14; lamp.position.y = deckTop + 6;
			const head = Math.floor(t * 18) % chase.length; chase.forEach((c, i) => (c.material as THREE_NS.MeshBasicMaterial).color.setHex(warn && ((i - head + chase.length) % chase.length) < 5 ? 0xffd070 : 0x5b3a12));
			bayRing.rotation.z = t * 0.3;
		},
		dispose() { scene.remove(root); for (const o of own) o.dispose(); },
	};
}
/** A two-tone rising and falling siren while the lift is working. Returns a function that stops it. Silent where audio is unavailable. */
export function siren(): () => void {
	try { const A = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext; const ctx = new A(), o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'triangle'; g.gain.value = 0.025; o.connect(g); g.connect(ctx.destination); o.start(); let n = 0; const id = window.setInterval(() => { o.frequency.setTargetAtTime(n++ % 2 ? 520 : 760, ctx.currentTime, 0.02); }, 450); return () => { window.clearInterval(id); try { g.gain.setTargetAtTime(0, ctx.currentTime, 0.08); window.setTimeout(() => { o.stop(); void ctx.close(); }, 400); } catch { /* closed */ } }; } catch { return () => {}; }
}
