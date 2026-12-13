// Profiler: rolling frame-time stats per named system (F3 overlay). Pure; the flight loop calls begin/end around systems.
export class Profiler {
	private acc = new Map<string, { sum: number; n: number; max: number }>(); private frames: number[] = []; counters: Record<string, number> = {};
	constructor(private now: () => number = () => performance.now(), private window = 120) {}
	time<T>(name: string, fn: () => T): T { const t0 = this.now(); try { return fn(); } finally { const d = this.now() - t0, a = this.acc.get(name) ?? { sum: 0, n: 0, max: 0 }; a.sum += d; a.n++; a.max = Math.max(a.max, d); this.acc.set(name, a); } }
	frame(ms: number) { this.frames.push(ms); if (this.frames.length > this.window) this.frames.shift(); }
	report() { const f = [...this.frames].sort((a, b) => a - b), avg = f.length ? f.reduce((a, b) => a + b, 0) / f.length : 0; return { fps: avg ? 1000 / avg : 0, avgMs: avg, p95Ms: f.length ? f[Math.floor(f.length * 0.95)] : 0, systems: [...this.acc].map(([name, a]) => ({ name, avgMs: a.sum / a.n, maxMs: a.max })).sort((x, y) => y.avgMs - x.avgMs), counters: { ...this.counters } }; }
	reset() { this.acc.clear(); this.frames = []; }
}
