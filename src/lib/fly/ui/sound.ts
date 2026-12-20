// src/lib/fly/ui/sound.ts - the menu sound pack: short synthesised cues (no audio files, so nothing to download or license). Rules are pure; `play` needs WebAudio.
export type Cue = 'click' | 'confirm' | 'back' | 'toggle';
export interface Tone { /** Hz */ from: number; to: number; /** seconds */ at: number; dur: number; type: 'sine' | 'triangle'; gain: number }

export const CUES: Record<Cue, Tone[]> = {
	click: [{ from: 660, to: 520, at: 0, dur: 0.05, type: 'triangle', gain: 0.18 }],
	confirm: [{ from: 520, to: 520, at: 0, dur: 0.08, type: 'sine', gain: 0.18 }, { from: 780, to: 780, at: 0.07, dur: 0.12, type: 'sine', gain: 0.18 }],
	back: [{ from: 520, to: 320, at: 0, dur: 0.09, type: 'sine', gain: 0.18 }],
	toggle: [{ from: 440, to: 660, at: 0, dur: 0.07, type: 'triangle', gain: 0.16 }],
};

/** Which cue a pressed control should make, from what it says it is. Pure. */
export function cueFor(c: { label: string; role?: string | null; pressed?: string | null; disabled?: boolean }): Cue | null {
	if (c.disabled) return null;
	const l = c.label.trim().toLowerCase();
	if (c.pressed != null || c.role === 'switch' || c.role === 'checkbox') return 'toggle';
	if (/^(←|✕|⌂)|\b(back|close|cancel|quit|dismiss)\b/.test(l)) return 'back';
	if (/\b(launch|accept|buy|select|save|confirm|start|set course|take off|unlock|hire)\b/.test(l)) return 'confirm';
	return 'click';
}

/** Final loudness from the settings buses (0..1); 0 means silent. */
export const uiVolume = (audio: { master: number; ui: number }) => Math.min(1, Math.max(0, audio.master * audio.ui));

export function play(ctx: AudioContext, cue: Cue, volume: number) {
	if (volume <= 0) return;
	for (const t of CUES[cue]) {
		const osc = ctx.createOscillator(), g = ctx.createGain(), t0 = ctx.currentTime + t.at;
		osc.type = t.type;
		osc.frequency.setValueAtTime(t.from, t0);
		osc.frequency.exponentialRampToValueAtTime(t.to, t0 + t.dur);
		g.gain.setValueAtTime(0.0001, t0);
		g.gain.exponentialRampToValueAtTime(t.gain * volume, t0 + 0.008);
		g.gain.exponentialRampToValueAtTime(0.0001, t0 + t.dur);
		osc.connect(g).connect(ctx.destination);
		osc.start(t0);
		osc.stop(t0 + t.dur + 0.02);
	}
}
