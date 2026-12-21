// src/lib/fly/perf/governor.ts - one frame-rate governor for every 3D scene (docs/fly/33).
// Follows the measured frame time: lowers the render resolution when slow, raises it after a long calm spell, and when even the
// lowest resolution cannot hold the rate it switches costly extras off a stage at a time (1 shadows + edge smoothing, 2 a lower
// resolution floor, 3 lower still). The stage is remembered between sessions (localStorage `fly.perf`), shared by all scenes.
import type * as THREE_NS from 'three';

export const PERF_KEY = 'fly.perf';
/** True for the graphics chips that cannot hold the full effects at 60 fps (laptop and integrated parts): they start on stage 2 (no edge smoothing, lighter sky, clouds and ground). `?perf=0` still forces the full look. */
export const isWeakGpu = (name: string): boolean => /intel|uhd|iris|\bmx ?\d{2,3}\b|\bgt ?[0-9]{3}m?\b|vega [0-9]\b|mali|adreno|powervr|swiftshader|llvmpipe/i.test(name);
let autoStage: number | null = null;
function detectStage(): number {
	if (autoStage !== null) return autoStage;
	try { const c = document.createElement('canvas'), g = c.getContext('webgl2') ?? c.getContext('webgl'), e = g?.getExtension('WEBGL_debug_renderer_info'); autoStage = g && e && isWeakGpu(String(g.getParameter(e.UNMASKED_RENDERER_WEBGL))) ? 2 : 0; g?.getExtension('WEBGL_lose_context')?.loseContext(); } catch { autoStage = 0; }
	return autoStage;
}
/** The remembered stage 0..3 (`?perf=N` in the address sets it, `?perf=0` resets it). */
export function perfStage(): number {
	try {
		const u = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('perf') : null;
		if (u !== null) localStorage.setItem(PERF_KEY, String(+u || 0));
		const kept = localStorage.getItem(PERF_KEY); return Math.max(0, Math.min(3, kept === null ? detectStage() : +kept || 0));
	} catch { return 0; }
}
export type PerfMode = 'auto' | 'full' | 'balanced' | 'lite';
/** What the player chose for the look-versus-speed trade: auto (the governor decides), full (all effects), balanced (stage 1) or lite (stage 2). */
export function perfMode(): PerfMode { try { const k = localStorage.getItem(PERF_KEY); return k === null ? 'auto' : +k <= 0 ? 'full' : +k === 1 ? 'balanced' : 'lite'; } catch { return 'auto'; } }
/** Remember the choice; it takes effect the next time a scene starts. */
export function setPerfMode(m: PerfMode): void { try { if (m === 'auto') localStorage.removeItem(PERF_KEY); else localStorage.setItem(PERF_KEY, m === 'full' ? '0' : m === 'balanced' ? '1' : '2'); } catch { /* storage unavailable */ } }
export const floorFor = (stage: number) => (stage >= 3 ? 0.3 : stage >= 2 ? 0.35 : 0.45);

export interface GovernorOptions {
	/** highest resolution ratio (default: the device's, up to 1.5) */ maxPr?: number;
	/** called after every resolution change so the scene resizes its buffers and camera */ fit?: () => void;
	/** called when the stage rises, for scene-specific extras */ onStage?: (stage: number) => void;
	/** scene name for the log */ name?: string;
}
export interface Governor { frame(now?: number): void; readonly stage: number; readonly pr: number; dispose(): void }

/** Pure decision step, exported for tests: given the smoothed frame time and state, what changes. */
export interface GovState { pr: number; ema: number; lastDown: number; calmSince: number; slow: number; stage: number }
export function govStep(s: GovState, t: number, maxPr: number): { next: GovState; resized: boolean; staged: boolean } {
	const floor = floorFor(s.stage); let { pr, lastDown, calmSince, slow, stage } = s, resized = false, staged = false;
	if (s.ema > 0.036 && pr > floor) { pr = Math.max(floor, pr * 0.85); resized = true; calmSince = t; lastDown = t; }
	else if (s.ema < 0.021 && pr < maxPr && t - lastDown > 20000 && t - calmSince > 8000) { pr = Math.min(maxPr, pr * 1.1); resized = true; calmSince = t; }
	else if (s.ema >= 0.021) calmSince = t;
	slow = s.ema > 0.05 && pr <= floor + 0.01 ? slow + 1 : 0;
	if (slow >= 5 && stage < 3) { stage++; slow = 0; staged = true; }
	return { next: { ...s, pr, lastDown, calmSince, slow, stage }, resized, staged };
}

export function createGovernor(renderer: THREE_NS.WebGLRenderer, o: GovernorOptions = {}): Governor {
	const maxPr = o.maxPr ?? Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 1.5);
	let s: GovState = { pr: Math.min(maxPr, renderer.getPixelRatio() || maxPr), ema: 1 / 60, lastDown: -1e9, calmSince: 0, slow: 0, stage: perfStage() };
	if (s.stage >= 1) renderer.shadowMap.enabled = false;
	let last = 0, govAt = 0;
	const frame = (now = performance.now()) => {
		if (typeof document !== 'undefined' && document.hidden) { last = now; return; }
		if (!last) { last = now; govAt = now; return; }
		const raw = (now - last) / 1000; last = now;
		s.ema += (Math.min(0.25, raw) - s.ema) * 0.08;
		if (now - govAt < 1200) return;
		govAt = now;
		const r = govStep(s, now, maxPr); s = r.next;
		if (r.resized) { renderer.setPixelRatio(s.pr); o.fit ? o.fit() : (() => { const c = renderer.domElement; renderer.setSize(Math.max(1, c.clientWidth || c.width), Math.max(1, c.clientHeight || c.height), false); })(); }
		if (r.staged) {
			try { localStorage.setItem(PERF_KEY, String(s.stage)); } catch { /* private mode */ }
			renderer.shadowMap.enabled = false; o.onStage?.(s.stage);
			try { navigator.sendBeacon?.('/api/lag', `PERF ${o.name ?? 'scene'} stage ${s.stage} pr ${s.pr.toFixed(2)} ema ${(s.ema * 1000).toFixed(0)}ms`); } catch { /* none */ }
		}
	};
	return { frame, get stage() { return s.stage; }, get pr() { return s.pr; }, dispose() { /* nothing held */ } };
}
