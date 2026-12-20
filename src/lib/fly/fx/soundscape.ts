// src/lib/fly/fx/soundscape.ts - the sounds of life on foot: room tone, the lift machinery, open air, footsteps and hatches.
// All synthesised (foley.ts models the impacts; the beds are filtered pink noise and machine tones), so there is nothing to
// download. Mix rules are pure and tested.
import { clunk, footstep, hatch, pinkNoise, type Floor } from './foley';

export type Place = 'vault' | 'lift' | 'surface' | 'seat' | 'suit';
export type Surface = Floor;
export interface Mix { /** mains hum */ hum: number; /** air handling */ vent: number; /** lift motor */ motor: number; /** open wind */ wind: number; /** distant city */ city: number; /** how much room echo */ echo: number }

/** Loudness of each bed for where you are; `lift` is how far up the lift is (0..1). */
export function ambienceMix(place: Place, lift = 0): Mix {
	const u = Math.max(0, Math.min(1, lift));
	if (place === 'vault') return { hum: 0.05, vent: 0.07, motor: 0, wind: 0, city: 0, echo: 0.35 };
	if (place === 'lift') return { hum: 0.05 * (1 - u), vent: 0.07 * (1 - u), motor: 0.14, wind: 0.12 * u, city: 0.08 * u * u, echo: 0.5 * (1 - u) };
	if (place === 'surface') return { hum: 0, vent: 0, motor: 0, wind: 0.12, city: 0.08, echo: 0.05 };
	if (place === 'suit') return { hum: 0.012, vent: 0.035, motor: 0, wind: 0, city: 0, echo: 0 }; // vacuum: only the suit's own fan
	return { hum: 0, vent: 0, motor: 0, wind: 0, city: 0, echo: 0 }; // in the seat the flight sounds take over
}

export interface Soundscape {
	resume(): void;
	/** 0..1 from the game's volume setting (0 when muted). */
	level(v: number): void;
	ambience(place: Place, lift?: number): void;
	step(surface: Surface, running?: boolean): void;
	/** A pressurised hatch: hiss then a latch. */
	hatch(): void;
	/** Heavy machinery locking home. */
	clunk(): void;
	/** The lift warning: two soft rising tones, repeating until stopped. */
	alarm(): () => void;
	dispose(): void;
}

export function createSoundscape(): Soundscape {
	const silent: Soundscape = { resume() {}, level() {}, ambience() {}, step() {}, hatch() {}, clunk() {}, alarm: () => () => {}, dispose() {} };
	const AC = typeof window !== 'undefined' ? (window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext) : undefined;
	if (!AC) return silent;
	try {
		const ctx = new AC(), out = ctx.createGain(), comp = ctx.createDynamicsCompressor();
		out.gain.value = 0.8; out.connect(comp).connect(ctx.destination);
		const noise = ctx.createBuffer(1, ctx.sampleRate * 5, ctx.sampleRate);
		setTimeout(() => noise.getChannelData(0).set(pinkNoise(noise.length, 11)), 400); // filled a moment after start-up
		const buffers = new Map<string, AudioBuffer>();
		/** Play a modelled sound, rendered once and kept, with a send to the room echo. */
		const play = (key: string, make: () => Float32Array, level: number, echoSend: number) => {
			let b = buffers.get(key);
			if (!b) { const d = make(); b = ctx.createBuffer(1, d.length, ctx.sampleRate); b.getChannelData(0).set(d); buffers.set(key, b); }
			const src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = b; src.playbackRate.value = 0.97 + Math.random() * 0.06; g.gain.value = level; src.connect(g).connect(out); if (echoSend > 0) g.connect(gain(verb, echoSend)); src.start();
		};
		// a hard-walled room: 1.6 s of decaying noise as the echo
		const verb = ctx.createConvolver();
		setTimeout(() => { const ir = ctx.createBuffer(2, Math.floor(ctx.sampleRate * 1.6), ctx.sampleRate); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3.2); } verb.buffer = ir; }, 600);
		 const wet = ctx.createGain(); wet.gain.value = 0.3; verb.connect(wet).connect(out);

		const gain = (to: AudioNode, v = 0) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
		const filter = (type: BiquadFilterType, hz: number, q: number, to: AudioNode) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = hz; f.Q.value = q; f.connect(to); return f; };
		const loop = (to: AudioNode, rate = 1) => { const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; s.playbackRate.value = rate; s.connect(to); s.start(0, Math.random() * 2); return s; };
		const tone = (type: OscillatorType, hz: number, to: AudioNode) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = hz; o.connect(to); o.start(); return o; };
		const lfo = (hz: number, depth: number, param: AudioParam) => { const g = ctx.createGain(); g.gain.value = depth; g.connect(param); tone('sine', hz, g); };

		const bed = { hum: gain(out), vent: gain(out), motor: gain(out), wind: gain(out), city: gain(out) };
		tone('sine', 55, bed.hum); tone('sine', 110.4, gain(bed.hum, 0.45)); tone('sine', 165, gain(bed.hum, 0.18));
		loop(filter('bandpass', 420, 0.5, bed.vent), 0.7);
		const motorLp = filter('lowpass', 380, 2, bed.motor), whine = tone('sawtooth', 62, gain(motorLp, 0.55));
		tone('square', 31, gain(motorLp, 0.3)); loop(filter('bandpass', 160, 1.2, gain(bed.motor, 1.4)), 0.4);
		const ticks = ctx.createGain(); ticks.gain.value = 0; ticks.connect(bed.motor); loop(filter('highpass', 3200, 1, ticks)); lfo(7, 0.12, ticks.gain);
		const gust = gain(bed.wind, 1), windLp = filter('lowpass', 520, 0.8, gust); loop(windLp, 0.8); lfo(0.13, 240, windLp.frequency); lfo(0.29, 90, windLp.frequency); lfo(0.11, 0.35, gust.gain); lfo(0.047, 0.25, gust.gain);
		const whistle = gain(bed.wind, 0.12), wf = filter('bandpass', 1150, 9, whistle); loop(wf, 1.1); lfo(0.17, 260, wf.frequency);
		loop(filter('lowpass', 210, 0.6, bed.city), 0.5); const far = gain(bed.city, 0.05); tone('triangle', 196, far); lfo(0.07, 0.05, far.gain);

		let echo = 0.3, place: Place = 'seat', lastLift = -1;
		const creak = window.setInterval(() => {
			if (ctx.state !== 'running') return;
			if (place === 'lift' && Math.random() < 0.6) play(`guide-${Math.floor(Math.random() * 3)}`, () => footstep(ctx.sampleRate, 'metal', 900 + Math.floor(Math.random() * 3), true), 0.25, 0.7);
			else if (place === 'vault' && Math.random() < 0.08) play('tick', () => footstep(ctx.sampleRate, 'metal', 977), 0.08, 1); // pipework ticking somewhere off
		}, 1300);
		return {
			resume() { if (ctx.state === 'suspended') void ctx.resume().catch(() => {}); },
			level(v) { out.gain.setTargetAtTime(0.8 * Math.max(0, Math.min(1, v)), ctx.currentTime, 0.2); },
			ambience(p, lift = 0) {
				const u = Math.round(lift * 50) / 50; if (p === place && u === lastLift) return; place = p; lastLift = u;
				const m = ambienceMix(p, u), now = ctx.currentTime;
				for (const k of ['hum', 'vent', 'motor', 'wind', 'city'] as const) bed[k].gain.setTargetAtTime(m[k], now, 0.5);
				whine.frequency.setTargetAtTime(52 + 26 * Math.sin(Math.PI * u), now, 0.4); echo = m.echo;
			},
			step(surface, running = false) {
				const v = Math.floor(Math.random() * 6);
				play(`${surface}-${running}-${v}`, () => footstep(ctx.sampleRate, surface, 101 + v * 37, running), 0.55, echo);
			},
			hatch() { play('hatch', () => hatch(ctx.sampleRate, 5), 0.75, echo); },
			clunk() { play('clunk', () => clunk(ctx.sampleRate, 6), 0.95, 0.5); },
			alarm() {
				const g = gain(out), horn = filter('bandpass', 950, 2.2, g); g.connect(gain(verb, 0.6)); const o = tone('square', 470, horn), o2 = tone('square', 474, horn);
				let n = 0;
				const beat = () => { const t = ctx.currentTime, f = n++ % 2 ? 590 : 470; o.frequency.setValueAtTime(f, t); o2.frequency.setValueAtTime(f * 1.008, t); g.gain.setTargetAtTime(0.05, t, 0.012); g.gain.setTargetAtTime(0.0001, t + 0.42, 0.03); };
				beat(); const id = window.setInterval(beat, 720);
				return () => { window.clearInterval(id); try { g.gain.cancelScheduledValues(ctx.currentTime); g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.1); o.stop(ctx.currentTime + 0.6); o2.stop(ctx.currentTime + 0.6); } catch { /* already closed */ } };
			},
			dispose() { window.clearInterval(creak); void ctx.close().catch(() => {}); },
		};
	} catch {
		return silent; // never let sound break the game
	}
}
