// What a quantum jump looks and sounds like: star streaks rushing past along the direction of travel, and a rising spool whine
// that breaks into a roar. Synthesised, no files.
import type * as T from 'three';
type Three = typeof T;

export function createStreaks(THREE: Three, count = 700) {
	const pos = new Float32Array(count * 6), col = new Float32Array(count * 6);
	/* each star has its own distance from the line of flight, speed, length and tint: some blue-white, some warm, so the tunnel is not a uniform comb */
	const seed: { a: number; r: number; z: number; v: number; l: number; t: number }[] = [];
	for (let i = 0; i < count; i++) seed.push({ a: Math.random() * Math.PI * 2, r: 10 + Math.pow(Math.random(), 0.7) * 190, z: Math.random() * 800 - 400, v: 0.6 + Math.random() * 0.8, l: 0.5 + Math.random(), t: Math.random() });
	const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
	const mat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
	const object = new THREE.LineSegments(geo, mat); object.frustumCulled = false; object.visible = false;
	const z = new THREE.Vector3(0, 0, 1);
	return {
		object,
		/** `strength` 0…1; `dir` is the way we are going, in scene axes. The streak is bright at its head and fades along its tail. */
		update(dt: number, at: T.Vector3, dir: T.Vector3, strength: number) {
			object.visible = strength > 0.01; mat.opacity = Math.min(1, strength * 1.2);
			if (!object.visible) return;
			object.position.copy(at); object.quaternion.setFromUnitVectors(z, dir);
			const stretch = 3 + 120 * strength * strength * strength;
			seed.forEach((s, i) => {
				s.z -= dt * 1100 * strength * strength * s.v; if (s.z < -400) s.z += 800;
				/* the tunnel opens as the speed rises: stars slide outward from the line of flight */
				const open = 1 + 0.6 * strength, x = Math.cos(s.a) * s.r * open, y = Math.sin(s.a) * s.r * open, len = stretch * s.l;
				pos[i * 6] = x; pos[i * 6 + 1] = y; pos[i * 6 + 2] = s.z; pos[i * 6 + 3] = x; pos[i * 6 + 4] = y; pos[i * 6 + 5] = s.z + len;
				const warm = s.t < 0.25, rr = warm ? 1 : 0.55 + 0.3 * s.t, gg = warm ? 0.82 : 0.85 + 0.1 * s.t, bb = warm ? 0.6 : 1, near = 1 - Math.min(1, Math.abs(s.z) / 400);
				/* the stars slide toward -z (back past the ship), so the bright head is the -z end (index 0) and the dark tail trails toward +z, up the line of flight */
				col[i * 6] = rr * (0.35 + 0.65 * near); col[i * 6 + 1] = gg * (0.35 + 0.65 * near); col[i * 6 + 2] = bb * (0.35 + 0.65 * near);
				col[i * 6 + 3] = 0; col[i * 6 + 4] = 0; col[i * 6 + 5] = 0;
			});
			geo.attributes['position']!.needsUpdate = true; geo.attributes['color']!.needsUpdate = true;
		},
		dispose() { geo.dispose(); mat.dispose(); },
	};
}

/** A flash that fills the view (drive engaging, dropping out): a sheet in front of the camera, additive, tinted. */
export function createFlash(THREE: Three) {
	const mat = new THREE.MeshBasicMaterial({ color: 0xcfeaff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, fog: false });
	const object = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), mat); object.position.set(0, 0, -1); object.renderOrder = 10_000; object.frustumCulled = false; object.visible = false;
	return { object, set(v: number, tint?: number) { object.visible = v > 0.005; mat.opacity = Math.min(1, v); if (tint !== undefined) mat.color.setHex(tint); }, dispose() { object.geometry.dispose(); mat.dispose(); } };
}

/** The jump's camera and flash envelope. `t` is seconds into the phase; returns the screen flash 0…1 and a field-of-view kick in degrees. */
export function jumpEnvelope(phase: 'spool' | 'jump' | 'arrived' | 'none', t: number, duration: number): { flash: number; fov: number; shake: number } {
	if (phase === 'spool') return { flash: 0, fov: 0, shake: 0.002 + 0.01 * Math.min(1, t / 2.5) ** 2 };
	if (phase === 'jump') { /* engaging: a white-blue flash and the view stretches forward at once, then settles into the tunnel */
		const k = Math.exp(-t * 5), e = Math.min(1, Math.min(t, duration - t) / 0.8); return { flash: 0.85 * k, fov: 12 * k + 8 * e, shake: 0.012 * k };
	}
	if (phase === 'arrived') { /* dropping out: a flash, and the view snaps in tighter than normal and eases back */
		const k = Math.exp(-t * 3.2); return { flash: 0.7 * k, fov: -9 * k * Math.cos(t * 5), shake: 0.02 * k };
	}
	return { flash: 0, fov: 0, shake: 0 };
}

/** The thump and rumble of dropping out of the drive. */
export function arrivalSound(volume: number): void {
	const AC = typeof window !== 'undefined' ? window.AudioContext : undefined;
	if (!AC || volume <= 0) return;
	const ctx = new AC(), t0 = ctx.currentTime, out = ctx.createGain(); out.gain.value = 0.4 * volume; out.connect(ctx.destination);
	const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(110, t0); o.frequency.exponentialRampToValueAtTime(32, t0 + 0.9);
	g.gain.setValueAtTime(0.9, t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + 1.1); o.connect(g).connect(out); o.start(t0); o.stop(t0 + 1.2);
	const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
	const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), ng = ctx.createGain(); n.buffer = buf; f.type = 'bandpass'; f.frequency.setValueAtTime(1800, t0); f.frequency.exponentialRampToValueAtTime(200, t0 + 0.8);
	ng.gain.setValueAtTime(0.5, t0); ng.gain.exponentialRampToValueAtTime(0.001, t0 + 0.9); n.connect(f).connect(ng).connect(out); n.start(t0); n.stop(t0 + 1);
	window.setTimeout(() => void ctx.close(), 1800);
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
