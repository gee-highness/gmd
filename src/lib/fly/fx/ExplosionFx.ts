// src/lib/fly/fx/ExplosionFx.ts
// three.js renderer for the explosion model: a hot flash sprite, a thin expanding gas shell, glowing instanced debris that cools from white to red to dark,
// a blast ring and smoke puffs in atmosphere. Positions are kept in the inertial frame and drawn relative to `origin` (floating origin).
import type * as T from 'three';
import { blastRadius, finished, fireballRadius, makeExplosion, stepExplosion, type Explosion, type V3 } from './explosion';
type Three = typeof import('three');
const heat = (K: number): [number, number, number] => { const t = Math.max(0, Math.min(1, (K - 400) / 1800)); return [Math.min(1, 0.3 + 1.6 * t), Math.min(1, 0.05 + 1.3 * t * t), Math.min(1, 0.9 * t * t * t)]; };
interface Live { e: Explosion; group: T.Group; flash: T.Sprite; shell: T.Mesh; ring: T.Mesh | null; inst: T.InstancedMesh; smoke: T.Points | null; smokeV: V3[]; light: T.PointLight }
export class ExplosionFx {
	private live: Live[] = []; private n = 0; private tex: T.Texture; private dummy;
	constructor(private THREE: Three, private scene: T.Scene) {
		this.dummy = new THREE.Object3D(); const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!; const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
		gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.2, 'rgba(255,230,160,0.9)'); gr.addColorStop(0.5, 'rgba(255,120,30,0.35)'); gr.addColorStop(1, 'rgba(255,60,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); this.tex = new THREE.CanvasTexture(c);
	}
	spawn(pos: V3, vel: V3, energy: number, mass: number, rho: number, seed = 1) {
		const T = this.THREE, e = makeExplosion(++this.n, pos, vel, energy, mass, rho, seed), group = new T.Group();
		const flash = new T.Sprite(new T.SpriteMaterial({ map: this.tex, blending: T.AdditiveBlending, depthWrite: false, transparent: true })); group.add(flash);
		const shell = new T.Mesh(new T.SphereGeometry(1, 24, 16), new T.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.25, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide })); group.add(shell);
		let ring: T.Mesh | null = null; if (!e.vacuum) { ring = new T.Mesh(new T.RingGeometry(0.92, 1, 64), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, depthWrite: false, side: T.DoubleSide })); group.add(ring); }
		const inst = new T.InstancedMesh(new T.TetrahedronGeometry(1), new T.MeshBasicMaterial({ color: 0xffffff }), e.debris.length); inst.frustumCulled = false; group.add(inst);
		let smoke: T.Points | null = null; const smokeV: V3[] = []; if (!e.vacuum) { const n = 120, p = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, r = Math.random(); smokeV.push([Math.cos(a) * r * 8, 6 + Math.random() * 14, Math.sin(a) * r * 8]); } smoke = new T.Points(new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(p, 3)), new T.PointsMaterial({ color: 0x222222, size: 30, transparent: true, opacity: 0.5, depthWrite: false, sizeAttenuation: true })); group.add(smoke); }
		const light = new T.PointLight(0xffb060, 0, 0, 1.5); group.add(light); this.scene.add(group); this.live.push({ e, group, flash, shell, ring, inst, smoke, smokeV, light });
		return e;
	}
	update(dt: number, origin: V3, toThree: (v: V3) => V3, camDistScale = 1) {
		for (const L of this.live) {
			stepExplosion(L.e, dt); const e = L.e, T = this.THREE; const o = toThree([e.pos[0] - origin[0], e.pos[1] - origin[1], e.pos[2] - origin[2]]);
			const size = Math.max(8, Math.cbrt(e.energy / 4.184e6) * 6) * camDistScale; L.group.position.set(o[0], o[1], o[2]);
			L.flash.scale.setScalar(size * (1 + 3 * e.t)); (L.flash.material as T.SpriteMaterial).opacity = e.flash; L.light.intensity = e.flash * 5e5 * camDistScale * camDistScale; L.light.distance = size * 40;
			const fr = Math.max(0.1, fireballRadius(e)) * camDistScale; L.shell.scale.setScalar(fr); (L.shell.material as T.MeshBasicMaterial).opacity = 0.35 * e.flash; L.shell.visible = e.flash > 0.01;
			if (L.ring) { const br = blastRadius(e) * camDistScale * 1.4; L.ring.scale.setScalar(Math.max(0.1, br)); L.ring.visible = e.t < 4; (L.ring.material as T.MeshBasicMaterial).opacity = 0.4 * Math.max(0, 1 - e.t / 4); L.ring.lookAt(L.group.position.clone().multiplyScalar(2)); }
			e.debris.forEach((d, i) => { this.dummy.position.set(...toThree([d.pos[0] - e.pos[0], d.pos[1] - e.pos[1], d.pos[2] - e.pos[2]])); this.dummy.position.multiplyScalar(1); this.dummy.rotation.set(d.spin[0] * e.t, d.spin[1] * e.t, d.spin[2] * e.t); this.dummy.scale.setScalar(Math.max(0.15, d.size) * camDistScale * 3); this.dummy.updateMatrix(); L.inst.setMatrixAt(i, this.dummy.matrix); const c = heat(d.temp); L.inst.setColorAt(i, new T.Color(c[0], c[1], c[2])); });
			L.inst.instanceMatrix.needsUpdate = true; if (L.inst.instanceColor) L.inst.instanceColor.needsUpdate = true;
			if (L.smoke) { const p = L.smoke.geometry.getAttribute('position') as T.BufferAttribute; L.smokeV.forEach((v, i) => p.setXYZ(i, v[0] * e.t * camDistScale, v[1] * e.t * camDistScale * 1.2, v[2] * e.t * camDistScale)); p.needsUpdate = true; (L.smoke.material as T.PointsMaterial).opacity = Math.max(0, 0.5 - e.t / 28); }
		}
		this.live = this.live.filter((L) => { if (!finished(L.e)) return true; this.scene.remove(L.group); L.group.traverse((o) => { const m = o as T.Mesh; m.geometry?.dispose(); (m.material as T.Material | undefined)?.dispose?.(); }); return false; });
	}
	get active() { return this.live.length; }
	dispose() { for (const L of this.live) this.scene.remove(L.group); this.live = []; this.tex.dispose(); }
}
