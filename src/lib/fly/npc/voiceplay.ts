// In-game voice playback: file lookup, subtitle cues, lip-sync-lite mouth openness, and a priority queue with ducking.
import { fileFor } from './voice';
import type { Node } from './script';
export const VOICE_ROOT = '/fly/voice/';
export const voiceUrl = (n: Pick<Node, 'npc' | 'id'>) => `${VOICE_ROOT}${fileFor(n as Node)}`;
export const WPM = 150;
/** Estimated speaking time in seconds; used when the audio file is missing or its length is unknown. */
export const estimate = (text: string) => Math.max(1.2, text.trim().split(/\s+/).filter(Boolean).length / (WPM / 60) + 0.4);
export interface Cue { from: number; to: number; text: string }
/** Split into subtitle cues of readable size, timed by word count across the clip duration. */
export function cues(text: string, dur: number = estimate(text), maxChars = 70): Cue[] {
	const parts = text.replace(/\s+/g, ' ').trim().split(/(?<=[.!?…])\s+/).flatMap((s) => { if (s.length <= maxChars) return [s]; const out: string[] = []; let cur = ''; for (const w of s.split(' ')) { if ((cur + ' ' + w).trim().length > maxChars && cur) { out.push(cur); cur = w; } else cur = (cur + ' ' + w).trim(); } if (cur) out.push(cur); return out; }).filter(Boolean);
	const words = parts.map((p) => p.split(' ').length), total = words.reduce((a, b) => a + b, 0) || 1; let t = 0;
	return parts.map((p, i) => { const len = dur * words[i] / total, c = { from: t, to: t + len, text: p }; t += len; return c; });
}
export const cueAt = (cs: Cue[], t: number): Cue | null => cs.find((c) => t >= c.from && t < c.to) ?? null;
/** Mouth openness 0..1: syllable-rate wobble, closed in pauses between sentences and outside the clip. */
export function mouth(t: number, dur: number, text: string): number {
	if (t < 0 || t > dur) return 0; const cs = cues(text, dur), c = cueAt(cs, t); if (!c) return 0;
	const edge = Math.min(t - c.from, c.to - t); if (edge < 0.06) return 0.05;
	const rate = 7 + (text.length % 3), wob = 0.5 + 0.5 * Math.sin(t * rate * Math.PI * 2) * Math.sin(t * 3.1 + text.length);
	return Math.max(0, Math.min(1, 0.15 + 0.7 * wob));
}
// ---- Queue
export interface Line { id: string; npc: string; text: string; priority: number; dur?: number; interrupt?: boolean }
export interface Playing { line: Line; t: number; dur: number }
export interface Queue { now: Playing | null; waiting: Line[]; heard: string[]; muted: boolean; volume: number; subtitles: boolean; maxWait: number }
export const newQueue = (): Queue => ({ now: null, waiting: [], heard: [], muted: false, volume: 1, subtitles: true, maxWait: 6 });
const start = (q: Queue, l: Line): Queue => ({ ...q, now: { line: l, t: 0, dur: l.dur ?? estimate(l.text) }, heard: [...q.heard, l.id].slice(-50) });
/** Add a line: urgent lines (higher priority or interrupt) cut in; others wait. Duplicates of the playing/waiting line are dropped. */
export function say(q: Queue, l: Line): Queue {
	if (q.now?.line.id === l.id || q.waiting.some((w) => w.id === l.id)) return q;
	if (!q.now) return start(q, l);
	if (l.interrupt || l.priority > q.now.line.priority + 1) return start({ ...q, waiting: [q.now.line.priority >= 3 ? { ...q.now.line, dur: Math.max(1, q.now.dur - q.now.t) } : null, ...q.waiting].filter(Boolean) as Line[] }, l);
	const waiting = [...q.waiting, l].sort((a, b) => b.priority - a.priority).slice(0, q.maxWait); return { ...q, waiting };
}
export function tick(q: Queue, dt: number): Queue { if (!q.now) return q; const t = q.now.t + dt; if (t < q.now.dur) return { ...q, now: { ...q.now, t } }; const [next, ...rest] = q.waiting; const done: Queue = { ...q, now: null, waiting: rest }; return next ? start(done, next) : done; }
/** Music/engine ducking while someone speaks: 1 = normal. */
export const duck = (q: Queue) => q.now && !q.muted ? 0.45 : 1;
export const caption = (q: Queue): { who: string; text: string } | null => { if (!q.now || !q.subtitles) return null; const c = cueAt(cues(q.now.line.text, q.now.dur), q.now.t); return c ? { who: q.now.line.npc, text: c.text } : null; };
export const gain = (q: Queue) => q.muted ? 0 : Math.max(0, Math.min(1, q.volume));
