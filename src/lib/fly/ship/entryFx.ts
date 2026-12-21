// What re-entry looks and sounds like from aboard: a white-orange plasma sheath ahead of the ship, a long ragged tail of glowing gas
// behind it, a warm flicker through the windscreen, and the roar of the air. Driven by the same heat flux the skin heating uses.
import type * as T from 'three';
type Three = typeof T;

/** 0…1 from the stagnation heat flux (W/m²): nothing below ~30 kW/m², full by ~400 kW/m². Logarithmic, as the eye is. */
export const entryIntensity = (flux: number): number => (flux <= 3e4 ? 0 : Math.min(1, Math.log10(flux / 3e4) / 1.1));
/** Radio blackout: the plasma blocks signals while it is strong. */
export const blackout = (intensity: number): boolean => intensity > 0.55;

export function createEntryFx(THREE: Three, glowTex: T.Texture) {
	const group = new THREE.Group(); group.visible = false;
	const mk = (rgb: number, s: number) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: rgb, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false })); sp.scale.set(s, s, 1); group.add(sp); return sp; };
	const core = mk(0xfff1d0, 30), halo = mk(0xff7a2a, 70), outer = mk(0xff4a10, 140);
	const N = 90, pos = new Float32Array(N * 6), col = new Float32Array(N * 6), seed = Array.from({ length: N }, () => ({ a: Math.random() * 6.283, r: Math.random(), l: 0.4 + Math.random() }));
	const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
	const tail = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); tail.frustumCulled = false; group.add(tail);
	const z = new THREE.Vector3(0, 0, 1);
	return {
		group,
		/** `dir`: unit vector of travel through the air (scene axes); `len`: ship length, m. */
		update(t: number, intensity: number, dir: T.Vector3, len: number) {
			group.visible = intensity > 0.02; if (!group.visible) return;
			const flick = 0.82 + 0.18 * Math.sin(t * 31) * Math.sin(t * 17.3 + 1);
			group.position.set(0, 0, 0); group.quaternion.setFromUnitVectors(z, dir);
			core.position.set(0, 0, len * 0.55); halo.position.set(0, 0, len * 0.3); outer.position.set(0, 0, -len * 0.1);
			core.scale.setScalar(len * 1.4 * intensity * flick); halo.scale.setScalar(len * 3.2 * intensity * flick); outer.scale.setScalar(len * 7 * intensity);
			(core.material as T.SpriteMaterial).opacity = Math.min(1, intensity * 1.3); (halo.material as T.SpriteMaterial).opacity = 0.8 * intensity; (outer.material as T.SpriteMaterial).opacity = 0.35 * intensity;
			const tl = len * (3 + 14 * intensity);
			seed.forEach((s, i) => {
				const a = s.a + t * 0.7 * (i % 2 ? 1 : -1), r = (0.15 + s.r * 0.55) * len * (0.5 + intensity), jit = (Math.sin(t * 40 + i) * 0.15) * len;
				pos[i * 6] = Math.cos(a) * r * 0.4; pos[i * 6 + 1] = Math.sin(a) * r * 0.4; pos[i * 6 + 2] = -len * 0.2;
				pos[i * 6 + 3] = Math.cos(a) * r + jit; pos[i * 6 + 4] = Math.sin(a) * r + jit * 0.5; pos[i * 6 + 5] = -len * 0.2 - tl * s.l;
				col[i * 6] = 1 * intensity; col[i * 6 + 1] = 0.75 * intensity; col[i * 6 + 2] = 0.35 * intensity; col[i * 6 + 3] = 0.25 * intensity; col[i * 6 + 4] = 0.06 * intensity; col[i * 6 + 5] = 0;
			});
			geo.attributes['position']!.needsUpdate = true; geo.attributes['color']!.needsUpdate = true;
		},
		dispose() { geo.dispose(); (tail.material as T.Material).dispose(); [core, halo, outer].forEach((s) => s.material.dispose()); },
	};
}

/** The roar of the air: filtered noise whose loudness and brightness follow the intensity. Keep one and call `set` every frame. */
export function createEntryRoar() {
	let ctx: AudioContext | null = null, gain: GainNode | null = null, filt: BiquadFilterNode | null = null;
	const start = () => {
		const AC = typeof window !== 'undefined' ? window.AudioContext : undefined; if (!AC) return;
		ctx = new AC(); const b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
		const n = ctx.createBufferSource(); n.buffer = b; n.loop = true; filt = ctx.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = 300; gain = ctx.createGain(); gain.gain.value = 0;
		n.connect(filt).connect(gain).connect(ctx.destination); n.start();
	};
	return {
		set(intensity: number, volume: number) {
			if (intensity < 0.03 || volume <= 0) { if (gain && ctx) gain.gain.setTargetAtTime(0, ctx.currentTime, 0.3); return; }
			if (!ctx) start(); if (!ctx || !gain || !filt) return;
			gain.gain.setTargetAtTime(0.5 * intensity * volume, ctx.currentTime, 0.2); filt.frequency.setTargetAtTime(250 + 1800 * intensity, ctx.currentTime, 0.2);
		},
		stop() { if (ctx && ctx.state !== 'closed') void ctx.close(); ctx = null; },
	};
}
