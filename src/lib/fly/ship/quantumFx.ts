// What a quantum jump looks and sounds like: star streaks rushing past along the direction of travel, and a rising spool whine
// that breaks into a roar. Synthesised, no files.
import type * as T from 'three';
type Three = typeof T;

export function createStreaks(THREE: Three, count = 420) {
	const pos = new Float32Array(count * 6), seed: { a: number; r: number; z: number }[] = [];
	for (let i = 0; i < count; i++) seed.push({ a: Math.random() * Math.PI * 2, r: 12 + Math.random() * 180, z: Math.random() * 800 - 400 });
	const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
	const mat = new THREE.LineBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
	const object = new THREE.LineSegments(geo, mat); object.frustumCulled = false; object.visible = false;
	const z = new THREE.Vector3(0, 0, 1);
	return {
		object,
		/** `strength` 0…1; `dir` is the way we are going, in scene axes. */
		update(dt: number, at: T.Vector3, dir: T.Vector3, strength: number) {
			object.visible = strength > 0.01; mat.opacity = Math.min(1, strength);
			if (!object.visible) return;
			object.position.copy(at); object.quaternion.setFromUnitVectors(z, dir);
			const len = 4 + 90 * strength * strength;
			seed.forEach((s, i) => {
				s.z -= dt * 900 * strength; if (s.z < -400) s.z += 800;
				const x = Math.cos(s.a) * s.r, y = Math.sin(s.a) * s.r;
				pos.set([x, y, s.z, x, y, s.z + len], i * 6);
			});
			geo.attributes['position']!.needsUpdate = true;
		},
		dispose() { geo.dispose(); mat.dispose(); },
	};
}

/** Spool whine then jump roar. `volume` 0…1; returns a stop function. */
export function quantumSound(volume: number, spoolS: number, jumpS: number): () => void {
	const AC = typeof window !== 'undefined' ? window.AudioContext : undefined;
	if (!AC || volume <= 0) return () => {};
	const ctx = new AC(), out = ctx.createGain(), t0 = ctx.currentTime, go = t0 + spoolS, end = go + jumpS;
	out.gain.value = 0.35 * volume; out.connect(ctx.destination);
	const osc = ctx.createOscillator(), og = ctx.createGain(); osc.type = 'sawtooth';
	osc.frequency.setValueAtTime(70, t0); osc.frequency.exponentialRampToValueAtTime(900, go); osc.frequency.exponentialRampToValueAtTime(120, go + 1.2);
	og.gain.setValueAtTime(0.0001, t0); og.gain.exponentialRampToValueAtTime(0.25, go); og.gain.exponentialRampToValueAtTime(0.001, go + 1.4);
	osc.connect(og).connect(out); osc.start(t0); osc.stop(go + 1.5);
	const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = buf.getChannelData(0);
	for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
	const noise = ctx.createBufferSource(), f = ctx.createBiquadFilter(), ng = ctx.createGain(); noise.buffer = buf; noise.loop = true; f.type = 'lowpass';
	f.frequency.setValueAtTime(100, go - 0.1); f.frequency.exponentialRampToValueAtTime(1400, go + 0.4); f.frequency.exponentialRampToValueAtTime(90, end);
	ng.gain.setValueAtTime(0.0001, go - 0.1); ng.gain.exponentialRampToValueAtTime(0.9, go + 0.15); ng.gain.exponentialRampToValueAtTime(0.001, end + 0.5);
	noise.connect(f).connect(ng).connect(out); noise.start(go - 0.1); noise.stop(end + 0.6);
	const timer = window.setTimeout(() => void ctx.close(), (spoolS + jumpS + 1) * 1000);
	return () => { window.clearTimeout(timer); if (ctx.state !== 'closed') void ctx.close(); };
}
