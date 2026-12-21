// src/lib/fly/audio.ts
// Engine, wind and touchdown sound for /fly (docs/plan-fly-game-ux.md §5): the sim had no audio at all before this.
// Per the physicality charter's rule 1, every sound is driven by a real simulated quantity (throttle/thrust
// fraction, airspeed, the real touchdown impact speed) - never a fixed loop or a hand-set timer.
//
// Split in two: the DSP parameter curves below are pure functions, unit-tested without a browser or Web Audio;
// `FlightAudio` is the thin, browser-only orchestration (oscillators, gain nodes, filters) that calls them each
// frame. Constructing `FlightAudio` where `AudioContext` doesn't exist (SSR, a browser without Web Audio) is a
// silent no-op - every method guards on `this.ctx` being set.
import { touchdownSound } from './fx/foley';

/** Engine note frequency (Hz): idles low, rises with thrust - never silent at zero thrust (a real idle hum). */
export function engineFrequency(thrustFraction: number): number {
	return 70 + 150 * Math.max(0, Math.min(1, thrustFraction));
}

/** Engine gain (0..1 linear, before the master/mute multiplier): a small idle floor plus a thrust-proportional rise. */
export function engineGain(thrustFraction: number): number {
	const f = Math.max(0, Math.min(1, thrustFraction));
	return 0.05 + 0.35 * f;
}

/** How much of the outside noise the air can carry, 0 (vacuum) to 1 (sea level): pressure amplitude follows the square root of density. */
export function airCarry(density: number): number {
	return Math.sqrt(Math.max(0, Math.min(1.225, density)) / 1.225);
}

/** Wind noise gain: silent at a standstill, ramps up with airspeed, capped (a jet doesn't get infinitely loud). */
export function windGain(speedMs: number): number {
	return Math.min(0.5, speedMs / 300);
}

/** Wind noise filter cutoff (Hz): a dull rumble at low speed, a bright hiss at high speed. */
export function windCutoffHz(speedMs: number): number {
	return 200 + Math.min(4000, speedMs * 8);
}

/** Touchdown thump gain (0..1), scaled by how hard the impact was relative to the gear's own rated sink rate. */
export function impactGain(impactSpeedMs: number, maxVzMs: number): number {
	return Math.min(1, 0.3 + 0.7 * (impactSpeedMs / Math.max(0.1, maxVzMs)));
}

/** Touchdown thump pitch (Hz): a harder impact reads as a lower, heavier thud, not a higher one. */
export function impactFrequency(impactSpeedMs: number, maxVzMs: number): number {
	const severity = Math.min(1, impactSpeedMs / Math.max(0.1, maxVzMs));
	return 160 - 90 * severity;
}

export interface AudioUpdate {
	/** 0..1, how hard the engines are working right now (hover + main thrust over their rated max). */
	thrustFraction: number;
	speedMs: number;
	muted: boolean;
	/** 0..1 master volume. */
	master: number;
	/** 0..1: how much of the engines you hear (quiet when you are out of the seat or underground). Defaults to 1. */
	presence?: number;
	/** Air density outside (kg/m³). Thin air carries no wind noise and no jet roar: only what comes through the hull. Defaults to sea level. */
	density?: number;
}

/** True if the active tab is backgrounded/hidden - used to drop gains to zero rather than running silent oscillators forever off-screen. */
const isHidden = () => typeof document !== 'undefined' && document.hidden;

const CLIPS = ['spaceEngineLow_000', 'thrusterFire_000', 'laserSmall_000', 'laserSmall_001', 'laserLarge_000', 'explosionCrunch_000', 'explosionCrunch_001', 'lowFrequency_explosion_000', 'impactMetal_000', 'forceField_000', 'doorOpen_000', 'doorClose_000'];
let activeAudio: { clip(name: string, gain?: number, rate?: number): void } | null = null;
/** Play a recorded clip on the running flight audio (does nothing if the audio is not up yet). */
export function sfx(name: string, gain = 1, rate = 1): void { activeAudio?.clip(name, gain, rate); }

export class FlightAudio {
	private ctx: AudioContext | null = null;
	private master: GainNode | null = null;
	private engineOsc: OscillatorNode | null = null;
	private engineGainNode: GainNode | null = null;
	private windSource: AudioBufferSourceNode | null = null;
	private windGainNode: GainNode | null = null;
	private windFilter: BiquadFilterNode | null = null;
	private disposed = false;
	private whine: OscillatorNode | null = null;
	private whineGain: GainNode | null = null;
	private roarGain: GainNode | null = null;
	private roarFilter: BiquadFilterNode | null = null;
	private rumbleGain: GainNode | null = null;
	private engineFilter: BiquadFilterNode | null = null;
	private engineOsc2: OscillatorNode | null = null;
	private engineBus: GainNode | null = null;
	/* recorded clips (Kenney's CC0 Sci-Fi Sounds, public/fly/sfx): a real engine and thruster loop under the synthesised note, and one-shots */
	private clips = new Map<string, AudioBuffer>();
	private handle: { clip(name: string, gain?: number, rate?: number): void } | null = null;
	private engLoop: { src: AudioBufferSourceNode; g: GainNode } | null = null;
	private thrLoop: { src: AudioBufferSourceNode; g: GainNode } | null = null;
	private sub: OscillatorNode | null = null;
	private fifth: OscillatorNode | null = null;
	private lfo: OscillatorNode | null = null;
	private gust: OscillatorNode | null = null;

	constructor() {
		const AC = typeof window !== 'undefined' ? (window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext) : undefined;
		if (!AC) return; // no Web Audio here (SSR, or a browser that lacks it) - every method below is then a no-op
		try {
			this.ctx = new AC();
			this.master = this.ctx.createGain();
			this.master.gain.value = 0;
			const comp = this.ctx.createDynamicsCompressor();
			this.master.connect(comp).connect(this.ctx.destination);
			/* a room made from nothing: decaying noise as an impulse response gives the cabin and the open air a tail */
			const verb = this.ctx.createConvolver(), actx = this.ctx; /* the echo is made a moment after start-up, not in the first frame */
			setTimeout(() => { const irLen = Math.floor(actx.sampleRate * 1.8), ir = actx.createBuffer(2, irLen, actx.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let lp = 0; for (let i = 0; i < irLen; i++) { const t = i / irLen; lp += (Math.random() * 2 - 1 - lp) * (0.5 - 0.42 * t); d[i] = lp * Math.pow(1 - t, 2.6) * 0.9; } } verb.buffer = ir; }, 700);
			 const verbSend = this.ctx.createGain(); verbSend.gain.value = 0.22; this.master.connect(verbSend).connect(verb).connect(comp);
			/* gentle saturation: the engine bus picks up harmonics as it works harder, like a real thing straining */
			const shaper = this.ctx.createWaveShaper(); { const n = 1024, c = new Float32Array(n); for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; c[i] = Math.tanh(x * 2.4) / Math.tanh(2.4); } shaper.curve = c; shaper.oversample = '2x'; }

			this.engineOsc = this.ctx.createOscillator();
			this.engineOsc.type = 'sawtooth';
			this.engineGainNode = this.ctx.createGain();
			this.engineGainNode.gain.value = 0;
			// the core: two slightly detuned saws through a filter that opens with thrust (a beating, living note)
			this.engineBus = this.ctx.createGain();
			this.engineBus.connect(shaper).connect(this.master);
			this.engineFilter = this.ctx.createBiquadFilter();
			this.engineFilter.type = 'lowpass';
			this.engineFilter.frequency.value = 260;
			this.engineFilter.Q.value = 1.4;
			this.engineOsc.connect(this.engineFilter).connect(this.engineGainNode).connect(this.engineBus);
			this.engineOsc.start();
			this.engineOsc2 = this.ctx.createOscillator();
			this.engineOsc2.type = 'sawtooth';
			this.engineOsc2.connect(this.engineFilter);
			this.engineOsc2.start();
			/* a sub-octave square for chest weight, a third saw a fifth up for body, and a slow wobble on pitch that makes the note breathe */
			const sub = this.ctx.createOscillator(); sub.type = 'square'; const subG = this.ctx.createGain(); subG.gain.value = 0.35; sub.connect(subG).connect(this.engineFilter); sub.start(); this.sub = sub;
			const fifth = this.ctx.createOscillator(); fifth.type = 'sawtooth'; const fifthG = this.ctx.createGain(); fifthG.gain.value = 0.18; fifth.connect(fifthG).connect(this.engineFilter); fifth.start(); this.fifth = fifth;
			const lfo = this.ctx.createOscillator(); lfo.frequency.value = 5.3; const lfoG = this.ctx.createGain(); lfoG.gain.value = 3.2; lfo.connect(lfoG); lfoG.connect(this.engineOsc.detune); lfoG.connect(this.engineOsc2.detune); lfoG.connect(sub.detune); lfo.start(); this.lfo = lfo;
			// turbine whine on top
			this.whine = this.ctx.createOscillator();
			this.whine.type = 'sine';
			this.whineGain = this.ctx.createGain();
			this.whineGain.gain.value = 0;
			this.whine.connect(this.whineGain).connect(this.engineBus);
			this.whine.start();

			// Looping filtered noise for wind: a short buffer of random samples, looped - cheap and has no audible seam at this length.
			const noiseLen = Math.floor(this.ctx.sampleRate * 2);
			const buf = this.ctx.createBuffer(1, noiseLen, this.ctx.sampleRate);
			const data = buf.getChannelData(0);
			{ let b = 0, p = 0; for (let i = 0; i < noiseLen; i++) { const w = Math.random() * 2 - 1; b = (b + 0.02 * w) / 1.02; p = 0.97 * p + 0.03 * w; data[i] = Math.max(-1, Math.min(1, w * 0.45 + p * 4 + b * 9)); } } /* pink-and-brown mix: far less hiss than white noise, much more weight */
			this.windSource = this.ctx.createBufferSource();
			this.windSource.buffer = buf;
			this.windSource.loop = true;
			this.windFilter = this.ctx.createBiquadFilter();
			this.windFilter.type = 'lowpass';
			this.windGainNode = this.ctx.createGain();
			this.windGainNode.gain.value = 0;
			const gust = this.ctx.createOscillator(); gust.frequency.value = 0.23; const gustG = this.ctx.createGain(); gustG.gain.value = 260; gust.connect(gustG).connect(this.windFilter.frequency); gust.start(); this.gust = gust;
			this.windSource.connect(this.windFilter).connect(this.windGainNode).connect(this.master);
			this.windSource.start();
			// jet roar and ground-shaking rumble from the same noise
			const branch = (type: BiquadFilterType, hz: number) => {
				const src = this.ctx!.createBufferSource(), f = this.ctx!.createBiquadFilter(), g = this.ctx!.createGain();
				src.buffer = buf; src.loop = true; f.type = type; f.frequency.value = hz; g.gain.value = 0;
				src.connect(f).connect(g).connect(this.engineBus!); src.start(0, Math.random());
				return { f, g };
			};
			const roar = branch('bandpass', 500), rumble = branch('lowpass', 90);
			this.roarFilter = roar.f; this.roarGain = roar.g; this.rumbleGain = rumble.g;
			this.handle = { clip: (n, g, r) => this.clip(n, g, r) }; activeAudio = this.handle;
			void this.loadClips();
		} catch {
			this.ctx = null; // Web Audio exists but construction failed for some reason - degrade to silent, never throw into the render loop
		}
	}

	private async loadClips(): Promise<void> {
		const ctx = this.ctx; if (!ctx) return;
		await Promise.all(CLIPS.map(async (n) => { try { const r = await fetch(`/fly/sfx/${n}.ogg`); if (!r.ok) return; this.clips.set(n, await ctx.decodeAudioData(await r.arrayBuffer())); } catch { /* a missing clip leaves the synthesised sound alone */ } }));
		if (this.disposed || this.ctx !== ctx) return;
		const loop = (name: string) => { const b = this.clips.get(name); if (!b) return null; const src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = b; src.loop = true; g.gain.value = 0; src.connect(g).connect(this.engineBus!); src.start(0, Math.random() * b.duration); return { src, g }; };
		this.engLoop = loop('spaceEngineLow_000'); this.thrLoop = loop('thrusterFire_000');
	}

	/** A recorded one-shot through the master bus; rate shifts pitch, a little random spread keeps repeats from sounding stamped. */
	clip(name: string, gain = 1, rate = 1): void {
		if (!this.ctx || this.disposed || !this.master) return;
		const b = this.clips.get(name); if (!b) return;
		try { const src = this.ctx.createBufferSource(), g = this.ctx.createGain(); src.buffer = b; src.playbackRate.value = rate * (0.94 + Math.random() * 0.12); g.gain.value = gain; src.connect(g).connect(this.master); src.start(); } catch { /* never worth interrupting flight */ }
	}

	/** Browsers suspend a context created without a user gesture; call this from inside a real click/keydown handler. */
	resume(): void {
		if (this.ctx && this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {});
	}

	/** Call every HUD tick (not every frame - the engine note doesn't need 60 Hz updates, and this avoids scheduling a param ramp per frame). */
	update(u: AudioUpdate): void {
		if (!this.ctx || this.disposed) return;
		const now = this.ctx.currentTime;
		const masterTarget = u.muted || isHidden() ? 0 : Math.max(0, Math.min(1, u.master));
		this.master!.gain.setTargetAtTime(masterTarget, now, 0.3);
		this.engineOsc!.frequency.setTargetAtTime(engineFrequency(u.thrustFraction), now, 0.15);
		this.engineGainNode!.gain.setTargetAtTime(engineGain(u.thrustFraction), now, 0.2);
		const thrust = Math.max(0, Math.min(1, u.thrustFraction)), presence = u.presence ?? 1, air = airCarry(u.density ?? 1.225);
		this.engineBus!.gain.setTargetAtTime(presence, now, 0.3);
		this.engineOsc2!.frequency.setTargetAtTime(engineFrequency(thrust) * 1.011, now, 0.15);
		this.sub!.frequency.setTargetAtTime(engineFrequency(thrust) * 0.5, now, 0.15); this.fifth!.frequency.setTargetAtTime(engineFrequency(thrust) * 1.5, now, 0.15);
		this.engineFilter!.frequency.setTargetAtTime(180 + (80 + 1500 * thrust) * air, now, 0.2);
		this.whine!.frequency.setTargetAtTime(620 + 2100 * thrust, now, 0.4);
		this.whineGain!.gain.setTargetAtTime((0.004 + 0.03 * thrust) * (0.25 + 0.75 * air), now, 0.3);
		this.roarFilter!.frequency.setTargetAtTime(420 + 900 * thrust, now, 0.2);
		this.roarGain!.gain.setTargetAtTime(0.7 * thrust * thrust * air, now, 0.2);
		this.rumbleGain!.gain.setTargetAtTime(1.5 * thrust, now, 0.2);
		/* the recorded engine runs underneath all the time and rises with thrust (it needs air to carry, the thruster burn less so); pitch follows thrust */
		if (this.engLoop) { this.engLoop.g.gain.setTargetAtTime((0.2 + 0.85 * thrust) * (0.45 + 0.55 * air), now, 0.25); this.engLoop.src.playbackRate.setTargetAtTime(0.8 + 0.55 * thrust, now, 0.3); }
		if (this.thrLoop) { this.thrLoop.g.gain.setTargetAtTime(0.85 * thrust * thrust * (0.55 + 0.45 * air), now, 0.2); this.thrLoop.src.playbackRate.setTargetAtTime(0.85 + 0.3 * thrust, now, 0.3); }
		this.windGainNode!.gain.setTargetAtTime(windGain(u.speedMs) * presence * air, now, 0.3);
		this.windFilter!.frequency.setTargetAtTime(windCutoffHz(u.speedMs), now, 0.3);
	}

	/** A short impact thump, keyed to the real touchdown speed (docs/fly/09-physicality-charter.md rule 1 again: not a stock "landing sound" clip). */
	touchdown(impactSpeedMs: number, maxVzMs: number): void {
		if (!this.ctx || this.disposed) return;
		try {
			const now = this.ctx.currentTime;
			// gear, struts and airframe taking the weight (fx/foley.ts), harder for a harder arrival
			const data = touchdownSound(this.ctx.sampleRate, impactSpeedMs / Math.max(0.1, maxVzMs), Math.floor(impactSpeedMs * 1000) + 1);
			const buf = this.ctx.createBuffer(1, data.length, this.ctx.sampleRate);
			buf.getChannelData(0).set(data);
			const src = this.ctx.createBufferSource(), gain = this.ctx.createGain();
			src.buffer = buf;
			gain.gain.value = impactGain(impactSpeedMs, maxVzMs);
			src.connect(gain).connect(this.master!);
			src.start(now);
		} catch { /* a failed one-shot sound is never worth interrupting flight for */ }
	}

	dispose(): void {
		if (this.disposed) return;
		this.disposed = true; if (activeAudio === this.handle) activeAudio = null;
		try { this.engLoop?.src.stop(); this.thrLoop?.src.stop(); } catch { /* already stopped */ }
		try { this.engineOsc?.stop(); } catch { /* already stopped */ }
		try { this.windSource?.stop(); } catch { /* already stopped */ }
		try { this.engineOsc2?.stop(); this.whine?.stop(); this.sub?.stop(); this.fifth?.stop(); this.lfo?.stop(); this.gust?.stop(); } catch { /* already stopped */ }
		void this.ctx?.close().catch(() => {});
		this.ctx = null;
	}
}
