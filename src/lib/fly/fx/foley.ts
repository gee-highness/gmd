// src/lib/fly/fx/foley.ts - everyday sounds built from how they are made: an impact is a short burst of friction noise plus the
// object's own ringing modes dying away; air released from a seal is a hiss that falls as the pressure drops. Pure sample
// generators (no Web Audio), so they are tested directly and cached as buffers by the player.

export type Floor = 'metal' | 'carpet' | 'concrete';
/** One resonance of a struck body: frequency (Hz), how long it takes to fall by 60 dB (s), and its share of the blow. */
export interface Mode { hz: number; t60: number; amp: number }

/** Small seeded generator, so each variant is repeatable. */
export function rng(seed: number): () => number {
	let n = seed >>> 0 || 1;
	return () => { n ^= n << 13; n >>>= 0; n ^= n >>> 17; n ^= n << 5; n >>>= 0; return n / 4294967296; };
}

/** A thick steel deck plate on a frame: inharmonic modes, the low ones lasting longest. */
export const PLATE: Mode[] = [{ hz: 112, t60: 0.32, amp: 0.55 }, { hz: 287, t60: 0.42, amp: 0.3 }, { hz: 614, t60: 0.36, amp: 0.2 }, { hz: 1038, t60: 0.24, amp: 0.13 }, { hz: 1763, t60: 0.14, amp: 0.08 }, { hz: 2910, t60: 0.08, amp: 0.05 }];
/** Concrete barely rings: two dull, quickly damped modes. */
export const SLAB: Mode[] = [{ hz: 96, t60: 0.07, amp: 0.8 }, { hz: 233, t60: 0.045, amp: 0.3 }];
export const PADDED: Mode[] = [{ hz: 72, t60: 0.08, amp: 0.7 }];
/** A heavy steel latch or a lift deck meeting its stops. */
export const LATCH: Mode[] = [{ hz: 190, t60: 0.5, amp: 0.4 }, { hz: 431, t60: 0.6, amp: 0.3 }, { hz: 897, t60: 0.45, amp: 0.2 }, { hz: 1522, t60: 0.3, amp: 0.13 }, { hz: 2647, t60: 0.18, amp: 0.08 }];

/** Add a blow at `at` seconds: `click` seconds of filtered noise (the contact) and the body's modes (the ring). */
export function strike(out: Float32Array, rate: number, at: number, modes: Mode[], level: number, click: number, bright: number, r: () => number) {
	const start = Math.floor(at * rate);
	let lp = 0, prev = 0;
	const k = 1 - Math.exp((-2 * Math.PI * bright) / rate), nClick = Math.floor(click * rate);
	for (let i = 0; i < nClick && start + i < out.length; i++) {
		lp += k * (r() * 2 - 1 - lp);
		const hp = lp - prev * 0.85; prev = lp; // the scrape has no deep bass of its own
		out[start + i] += hp * level * 1.6 * Math.pow(1 - i / nClick, 2);
	}
	for (const m of modes) {
		const f = m.hz * (0.96 + 0.08 * r()), phase = r() * 0.4, decay = Math.exp(-6.91 / (m.t60 * rate)), w = (2 * Math.PI * f) / rate;
		let env = m.amp * level * (0.8 + 0.4 * r());
		for (let i = 0; start + i < out.length && env > 0.0004; i++) {
			out[start + i] += Math.sin(w * i + phase) * env * Math.min(1, i / (rate * 0.0015));
			env *= decay;
		}
	}
}

/** Never louder than full scale, and faded out at the very end so there is no click. */
function finish(out: Float32Array, rate: number) {
	const fade = Math.floor(rate * 0.02);
	let peak = 0;
	for (let i = 0; i < out.length; i++) peak = Math.max(peak, Math.abs(out[i]));
	const g = peak > 0.95 ? 0.95 / peak : 1;
	for (let i = 0; i < out.length; i++) out[i] *= g * Math.min(1, (out.length - 1 - i) / fade);
	return out;
}

/** A boot: the heel lands, then about a tenth of a second later the sole rolls down. Running hits harder and rolls faster. */
export function footstep(rate: number, floor: Floor, seed: number, running = false): Float32Array {
	const r = rng(seed), out = new Float32Array(Math.floor(rate * 0.55));
	const modes = floor === 'metal' ? PLATE : floor === 'concrete' ? SLAB : PADDED;
	const bright = floor === 'metal' ? 5200 : floor === 'concrete' ? 3400 : 900;
	const heel = (running ? 0.42 : 0.28) * (floor === 'carpet' ? 0.5 : 1), gap = (running ? 0.045 : 0.085) + r() * 0.025;
	strike(out, rate, 0.002, modes, heel, floor === 'carpet' ? 0.03 : 0.012, bright, r);
	strike(out, rate, gap, modes, heel * 0.45, floor === 'concrete' ? 0.055 : floor === 'carpet' ? 0.06 : 0.03, bright * 0.8, r);
	return finish(out, rate);
}

/** A pressure seal letting go (a hiss that dies as the pressure equalises) and then the latch. */
export function hatch(rate: number, seed: number): Float32Array {
	const r = rng(seed), out = new Float32Array(Math.floor(rate * 1.7));
	let lp = 0;
	const n = Math.floor(rate * 0.95);
	for (let i = 0; i < n; i++) {
		const u = i / n, k = 0.75 - 0.55 * u, x = r() * 2 - 1;
		lp += k * (x - lp);
		out[i] += (x - lp * 0.75) * 0.17 * Math.min(1, i / (rate * 0.008)) * Math.pow(1 - u, 1.8);
	}
	strike(out, rate, 0.82, LATCH, 0.4, 0.015, 4200, r);
	strike(out, rate, 0.9, LATCH, 0.18, 0.008, 3600, r);
	return finish(out, rate);
}

/** Tonnes of lift deck settling on its stops: a deep thud, the steel ringing, a second bounce and a rattle of loose fittings. */
export function clunk(rate: number, seed: number): Float32Array {
	const r = rng(seed), out = new Float32Array(Math.floor(rate * 1.9));
	strike(out, rate, 0.002, [{ hz: 34, t60: 0.7, amp: 1 }, { hz: 61, t60: 0.5, amp: 0.6 }], 0.7, 0.09, 700, r);
	strike(out, rate, 0.004, LATCH, 0.45, 0.02, 3000, r);
	strike(out, rate, 0.14, LATCH, 0.2, 0.012, 2600, r);
	for (let i = 0; i < 7; i++) strike(out, rate, 0.2 + i * 0.045 + r() * 0.03, PLATE, 0.07 * (1 - i / 9), 0.004, 5000, r);
	return finish(out, rate);
}

/** Landing gear meeting the ground at `severity` 0..1: tyre-like thud, strut and airframe clatter. */
export function touchdownSound(rate: number, severity: number, seed: number): Float32Array {
	const s = Math.max(0, Math.min(1, severity)), r = rng(seed), out = new Float32Array(Math.floor(rate * 1.2));
	strike(out, rate, 0.002, [{ hz: 52, t60: 0.35 + 0.3 * s, amp: 1 }, { hz: 128, t60: 0.2, amp: 0.45 }], 0.25 + 0.6 * s, 0.07, 900, r);
	strike(out, rate, 0.03, PLATE, 0.1 + 0.35 * s, 0.02, 3200, r);
	if (s > 0.4) for (let i = 0; i < 5; i++) strike(out, rate, 0.1 + i * 0.06 + r() * 0.03, LATCH, 0.12 * s, 0.006, 4000, r);
	return finish(out, rate);
}

/** Pink noise (equal energy per octave): the spectrum of wind, air handling and distant traffic. */
export function pinkNoise(length: number, seed: number): Float32Array {
	const r = rng(seed), out = new Float32Array(length);
	let b0 = 0, b1 = 0, b2 = 0;
	for (let i = 0; i < length; i++) {
		const w = r() * 2 - 1;
		b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913;
		out[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + w * 0.1848) * 0.16));
	}
	return out;
}
