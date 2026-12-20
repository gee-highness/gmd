// src/lib/fly/perf/trace.ts - names the work behind a freeze. Wrap a chunk of loading work in `timed('name', fn)`; if it takes
// longer than a frame's share the name and time are kept, and lag.log prints them next to the slow frame that followed.
const ring: string[] = [];
export function timed<T>(name: string, fn: () => T, over = 12): T {
	const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
	try { return fn(); } finally {
		const ms = (typeof performance !== 'undefined' ? performance.now() : 0) - t0;
		if (ms > over) { ring.push(`${name} ${Math.round(ms)}ms`); if (ring.length > 8) ring.shift(); }
	}
}
/** What was slow since the last call (and forget it). */
export function drainSlow(): string { if (!ring.length) return ''; const s = ` | SLOW ${ring.join(', ')}`; ring.length = 0; return s; }
