'use client';
// src/components/fly/CyberFx.tsx - the sci-fi cyberpunk look laid over the picture: vignette, CRT scan lines with a slow roll, neon
// edge fringes (magenta left, cyan right), a faint neon haze, and short glitch bursts now and then or when something hits you.
// Pure CSS layers: no shader, no extra render pass, so it costs the GPU almost nothing. 0 turns it off (?cyber=0, or localStorage fly.cyberfx).
import { useEffect, useRef, useState } from 'react';

const KEY = 'fly.cyberfx';
/** How strong the look is, 0 to 1. */
export function cyberLevel(): number {
	try {
		const q = new URLSearchParams(window.location.search).get('cyber');
		if (q !== null && q !== '') return Math.max(0, Math.min(1, Number(q)));
		const v = localStorage.getItem(KEY);
		if (v !== null && v !== '') return Math.max(0, Math.min(1, Number(v)));
	} catch { /* no storage */ }
	return 0.7;
}
export const setCyberLevel = (v: number) => { try { localStorage.setItem(KEY, String(Math.max(0, Math.min(1, v)))); } catch { /* no storage */ } };

const CSS = `
@keyframes cfxRoll { from { transform: translateY(-6px); } to { transform: translateY(0); } }
@keyframes cfxGlitch { 0% { opacity: 0; transform: translateX(0); } 10% { opacity: 1; transform: translateX(-14px); } 25% { opacity: .85; transform: translateX(10px); } 45% { opacity: 1; transform: translateX(-6px); } 70% { opacity: .6; transform: translateX(4px); } 100% { opacity: 0; transform: translateX(0); } }
@keyframes cfxPulse { 0%,100% { opacity: .55; } 50% { opacity: .8; } }
`;

export function CyberFx({ reducedMotion = false }: { reducedMotion?: boolean }) {
	const [level] = useState(cyberLevel);
	const [glitch, setGlitch] = useState(0);
	const y = useRef(30);
	useEffect(() => {
		if (level <= 0 || reducedMotion) return;
		let off = 0;
		const on = () => { y.current = 8 + Math.random() * 80; setGlitch((n) => n + 1); };
		const loop = () => { on(); off = window.setTimeout(loop, 11000 + Math.random() * 16000); };
		off = window.setTimeout(loop, 6000);
		window.addEventListener('fly:glitch', on);
		return () => { window.clearTimeout(off); window.removeEventListener('fly:glitch', on); };
	}, [level, reducedMotion]);
	if (level <= 0) return null;
	const L = level, fill = { position: 'absolute', inset: 0, pointerEvents: 'none' } as const;
	return (
		<div aria-hidden data-testid="cyber-fx" style={{ position: 'absolute', inset: 0, zIndex: 3, pointerEvents: 'none', overflow: 'hidden' }}>
			<style>{CSS}</style>
			<div style={{ ...fill, background: `radial-gradient(ellipse at 50% 50%, rgba(0,0,0,0) 52%, rgba(2,6,18,${0.5 * L}) 100%)` }} />
			<div style={{ ...fill, background: `linear-gradient(180deg, rgba(40,220,255,${0.07 * L}) 0%, rgba(0,0,0,0) 22%, rgba(0,0,0,0) 72%, rgba(255,40,190,${0.09 * L}) 100%)`, mixBlendMode: 'screen' }} />
			<div style={{ ...fill, boxShadow: `inset 22px 0 46px -22px rgba(255,40,200,${0.5 * L}), inset -22px 0 46px -22px rgba(40,230,255,${0.5 * L})`, animation: reducedMotion ? undefined : 'cfxPulse 5s ease-in-out infinite' }} />
			<div style={{ ...fill, top: -6, bottom: -6, backgroundImage: 'repeating-linear-gradient(180deg, rgba(0,0,0,0) 0px, rgba(0,0,0,0) 2px, rgba(0,0,0,0.9) 3px)', opacity: 0.1 * L, animation: reducedMotion ? undefined : 'cfxRoll 0.9s linear infinite' }} />
			{glitch > 0 && !reducedMotion && (
				<div key={glitch} style={{ position: 'absolute', left: 0, right: 0, top: `${y.current}%`, height: 26 + (glitch % 3) * 14, pointerEvents: 'none', animation: 'cfxGlitch 0.22s steps(6) 1 forwards', background: `linear-gradient(90deg, rgba(255,40,200,${0.22 * L}), rgba(40,230,255,${0.22 * L}))`, mixBlendMode: 'screen', borderTop: `1px solid rgba(120,240,255,${0.5 * L})`, borderBottom: `1px solid rgba(255,80,210,${0.4 * L})` }} />
			)}
		</div>
	);
}
