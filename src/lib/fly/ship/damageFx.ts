// How a hurt ship behaves: the engine runs unevenly (surging and dropping out), and the cabin crackles with sparks now and then.
/** How hurt the ship feels, 0…1: engine damage, or a hull below 40 %. */
export const hurt = (engineDamage: number, hull: number): number => Math.max(0, Math.min(1, Math.max(engineDamage, (0.4 - hull) / 0.4)));

/** Thrust multiplier (0…1) at time t seconds for damage d: smooth and full when healthy, ragged with brief dropouts as d grows. */
export function sputter(t: number, d: number): number {
	if (d <= 0.02) return 1;
	const wob = 0.5 + 0.5 * Math.sin(t * 9.3) * Math.sin(t * 3.7 + 1.3), drop = Math.sin(t * 2.1) * Math.sin(t * 5.3 + 0.7) > 1 - 0.9 * d ? 0.15 : 1;
	return Math.max(0.15, (1 - 0.45 * d * (1 - wob)) * drop);
}

/** A short electrical crackle: true on the frames a spark should fire, about every 4 s when badly hurt, never when healthy. */
export const sparkDue = (t: number, dt: number, d: number): boolean => d > 0.25 && Math.floor((t * d) / 1.3) !== Math.floor(((t - dt) * d) / 1.3);

export function sparkSound(volume: number): void {
	const AC = typeof window !== 'undefined' ? window.AudioContext : undefined; if (!AC || volume <= 0) return;
	const ctx = new AC(), t0 = ctx.currentTime, b = ctx.createBuffer(1, ctx.sampleRate * 0.4, ctx.sampleRate), d = b.getChannelData(0);
	for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (Math.random() < 0.08 ? 1 : 0.1) * Math.exp(-i / (ctx.sampleRate * 0.12));
	const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); n.buffer = b; f.type = 'highpass'; f.frequency.value = 1800; g.gain.value = 0.5 * volume; n.connect(f).connect(g).connect(ctx.destination); n.start(t0);
	window.setTimeout(() => void ctx.close(), 700);
}

/** Cabin lamp level (0.2…1) at time t for damage d: steady when healthy, stuttering and browning out as the ship is hurt. */
export function lampLevel(t: number, d: number): number {
	if (d <= 0.1) return 1;
	const out = Math.sin(t * 7.1) * Math.sin(t * 2.9 + 0.4) > 1 - 1.1 * d ? 0.2 : 1;
	return Math.max(0.2, out * (1 - 0.35 * d * (0.5 + 0.5 * Math.sin(t * 23))));
}
