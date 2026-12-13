// src/lib/fly/quality.ts
// Quality tiers T0-T4 as data, a tier governor from measured frame time, and the draw-call/triangle budgets (docs/fly/TODO P2/P3).
export interface Tier { id: 0 | 1 | 2 | 3 | 4; name: string; pixelRatio: number; terrainSeg: number; shadows: boolean; atmosphere: boolean; bloom: boolean; drawCalls: number; triangles: number; contacts: number }
export const TIERS: Tier[] = [
	{ id: 0, name: 'Potato', pixelRatio: 0.6, terrainSeg: 33, shadows: false, atmosphere: false, bloom: false, drawCalls: 80, triangles: 200_000, contacts: 2 },
	{ id: 1, name: 'Low', pixelRatio: 0.85, terrainSeg: 49, shadows: false, atmosphere: true, bloom: false, drawCalls: 150, triangles: 600_000, contacts: 3 },
	{ id: 2, name: 'Medium', pixelRatio: 1, terrainSeg: 65, shadows: false, atmosphere: true, bloom: true, drawCalls: 250, triangles: 1_500_000, contacts: 5 },
	{ id: 3, name: 'High', pixelRatio: 1.5, terrainSeg: 97, shadows: true, atmosphere: true, bloom: true, drawCalls: 400, triangles: 3_000_000, contacts: 8 },
	{ id: 4, name: 'Ultra', pixelRatio: 2, terrainSeg: 129, shadows: true, atmosphere: true, bloom: true, drawCalls: 700, triangles: 6_000_000, contacts: 12 },
];
export const tierById = (id: number) => TIERS[Math.max(0, Math.min(4, Math.round(id)))];
/** Governor: step down after sustained slow frames (> 24 ms avg over 60 samples), step up after sustained fast ones (< 12 ms over 240). Thermal/battery guard caps at T2. */
export class Governor {
	tier: number; private slow = 0; private fast = 0; private n = 0; constructor(tier = 2, private cap = 4) { this.tier = tier; }
	setThermal(hot: boolean) { this.cap = hot ? 2 : 4; if (this.tier > this.cap) this.tier = this.cap; }
	sample(ms: number): number {
		this.n++; if (ms > 24) this.slow++; else this.slow = Math.max(0, this.slow - 1); if (ms < 12) this.fast++; else this.fast = 0;
		if (this.slow >= 60 && this.tier > 0) { this.tier--; this.slow = 0; this.fast = 0; } else if (this.fast >= 240 && this.tier < this.cap) { this.tier++; this.fast = 0; this.slow = 0; }
		return this.tier;
	}
}
/** Pick a start tier from a 10 s benchmark average frame time. */
export const tierFromBenchmark = (avgMs: number) => (avgMs > 40 ? 0 : avgMs > 24 ? 1 : avgMs > 16.7 ? 2 : avgMs > 9 ? 3 : 4);
export const withinBudget = (t: Tier, drawCalls: number, triangles: number) => drawCalls <= t.drawCalls && triangles <= t.triangles;

/** 10 s start-up benchmark: median frame ms picks the starting tier; battery saver / hot device caps at T2. */
export function benchmarkTier(frameMs: number[], opts: { lowBattery?: boolean; thermal?: boolean } = {}): Tier {
	const f = [...frameMs].sort((a, b) => a - b), med = f.length ? f[Math.floor(f.length / 2)] : 33; let id = med < 6 ? 4 : med < 9 ? 3 : med < 14 ? 2 : med < 24 ? 1 : 0;
	if ((opts.lowBattery || opts.thermal) && id > 2) id = 2; return tierById(id);
}
