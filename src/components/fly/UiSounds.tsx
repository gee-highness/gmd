'use client';
import { useEffect } from 'react';
import { loadSettings } from '@/lib/fly/menu/settings';
import { cueFor, play, uiVolume } from '@/lib/fly/ui/sound';

/** One listener for every button and tab in /fly, so no screen has to remember to make a sound. */
export default function UiSounds() {
	useEffect(() => {
		let ctx: AudioContext | null = null;
		const onClick = (e: MouseEvent) => {
			const el = (e.target as HTMLElement | null)?.closest?.('button,[role="button"],[role="tab"],[role="switch"]') as HTMLButtonElement | null;
			if (!el) return;
			const cue = cueFor({ label: el.getAttribute('aria-label') ?? el.textContent ?? '', role: el.getAttribute('role'), pressed: el.getAttribute('aria-pressed'), disabled: el.disabled });
			if (!cue) return;
			try {
				const volume = uiVolume(loadSettings(localStorage).audio);
				if (volume <= 0) return;
				ctx ??= new AudioContext();
				if (ctx.state === 'suspended') void ctx.resume();
				play(ctx, cue, volume);
			} catch { /* no audio on this device */ }
		};
		document.addEventListener('click', onClick, true);
		return () => { document.removeEventListener('click', onClick, true); void ctx?.close(); };
	}, []);
	return null;
}
