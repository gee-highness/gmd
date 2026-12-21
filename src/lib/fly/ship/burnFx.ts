// The sounds and signals of the quiet, careful parts of flight: an engine lighting and cutting off for an orbit burn, the docking clamps
// closing and letting go, and the station's approach beacon. Synthesised, no files.

const ctxOf = (volume: number): AudioContext | null => {
	const AC = typeof window !== 'undefined' ? window.AudioContext : undefined;
	return AC && volume > 0 ? new AC() : null;
};
const noiseBuf = (ctx: AudioContext, secs: number) => { const b = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * secs), ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; };
const done = (ctx: AudioContext, secs: number) => void window.setTimeout(() => void ctx.close(), (secs + 0.5) * 1000);

/** Main engine lighting: a thump, a rising rumble that settles. */
export function ignitionSound(volume: number): void {
	const ctx = ctxOf(volume); if (!ctx) return; const t0 = ctx.currentTime, out = ctx.createGain(); out.gain.value = 0.35 * volume; out.connect(ctx.destination);
	const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(38, t0); o.frequency.exponentialRampToValueAtTime(62, t0 + 0.8);
	g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.5, t0 + 0.12); g.gain.exponentialRampToValueAtTime(0.18, t0 + 1.2); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 2.2);
	o.connect(g).connect(out); o.start(t0); o.stop(t0 + 2.3);
	const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), ng = ctx.createGain(); n.buffer = noiseBuf(ctx, 2); f.type = 'lowpass'; f.frequency.setValueAtTime(900, t0); f.frequency.exponentialRampToValueAtTime(220, t0 + 1.6);
	ng.gain.setValueAtTime(0.0001, t0); ng.gain.exponentialRampToValueAtTime(0.7, t0 + 0.08); ng.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.8); n.connect(f).connect(ng).connect(out); n.start(t0); n.stop(t0 + 2);
	done(ctx, 2.4);
}
/** Engine cut-off: the rumble drops away and the hull ticks as it unloads. */
export function cutoffSound(volume: number): void {
	const ctx = ctxOf(volume); if (!ctx) return; const t0 = ctx.currentTime, out = ctx.createGain(); out.gain.value = 0.3 * volume; out.connect(ctx.destination);
	const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(60, t0); o.frequency.exponentialRampToValueAtTime(24, t0 + 0.7);
	g.gain.setValueAtTime(0.4, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.8); o.connect(g).connect(out); o.start(t0); o.stop(t0 + 0.9);
	for (const dt of [0.35, 0.62, 1.1]) { const k = ctx.createOscillator(), kg = ctx.createGain(); k.type = 'square'; k.frequency.value = 900 + dt * 300; kg.gain.setValueAtTime(0.0001, t0 + dt); kg.gain.exponentialRampToValueAtTime(0.06, t0 + dt + 0.005); kg.gain.exponentialRampToValueAtTime(0.0001, t0 + dt + 0.05); k.connect(kg).connect(out); k.start(t0 + dt); k.stop(t0 + dt + 0.08); }
	done(ctx, 1.3);
}
/** Docking clamps: a dull clunk, a latch click and a hiss of air (closing), or the latch, a clunk and a hiss as they let go (opening). */
export function clampSound(volume: number, closing: boolean): void {
	const ctx = ctxOf(volume); if (!ctx) return; const t0 = ctx.currentTime, out = ctx.createGain(); out.gain.value = 0.45 * volume; out.connect(ctx.destination);
	const hit = (at: number, f0: number, f1: number, len: number, vol: number) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(f0, t0 + at); o.frequency.exponentialRampToValueAtTime(f1, t0 + at + len); g.gain.setValueAtTime(vol, t0 + at); g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + len); o.connect(g).connect(out); o.start(t0 + at); o.stop(t0 + at + len + 0.02); };
	const click = (at: number) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'square'; o.frequency.value = 2100; g.gain.setValueAtTime(0.0001, t0 + at); g.gain.exponentialRampToValueAtTime(0.14, t0 + at + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + 0.04); o.connect(g).connect(out); o.start(t0 + at); o.stop(t0 + at + 0.06); };
	if (closing) { hit(0, 120, 45, 0.35, 0.9); click(0.22); click(0.4); } else { click(0); hit(0.15, 90, 40, 0.4, 0.7); }
	const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), ng = ctx.createGain(), s = closing ? 0.5 : 0.25; n.buffer = noiseBuf(ctx, 1.5); f.type = 'highpass'; f.frequency.value = 2500;
	ng.gain.setValueAtTime(0.0001, t0 + s); ng.gain.exponentialRampToValueAtTime(0.25, t0 + s + 0.05); ng.gain.exponentialRampToValueAtTime(0.0001, t0 + s + 1.2); n.connect(f).connect(ng).connect(out); n.start(t0 + s); n.stop(t0 + s + 1.3);
	done(ctx, 2);
}

export type BeaconMode = 'far' | 'approach' | 'docked';
/** The station's approach beacon: how bright it is (0…1) and its colour at time t. It flashes slowly from afar and faster as you close, then holds steady green once captured. */
export function beacon(t: number, rangeM: number, docked: boolean): { level: number; rgb: [number, number, number]; mode: BeaconMode } {
	if (docked) return { level: 0.55 + 0.1 * Math.sin(t * 2), rgb: [0.3, 1, 0.45], mode: 'docked' };
	const hz = rangeM > 5000 ? 0.5 : rangeM > 800 ? 1 : rangeM > 200 ? 2 : 3.5, on = (t * hz) % 1 < 0.22, flash = on ? 1 : 0.12;
	return rangeM > 800 ? { level: flash, rgb: [1, 0.78, 0.35], mode: 'far' } : { level: flash, rgb: rangeM > 80 ? [1, 0.55, 0.2] : [0.5, 1, 0.5], mode: 'approach' };
}
