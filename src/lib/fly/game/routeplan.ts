// src/lib/fly/game/routeplan.ts - map route planner: legs between nodes with delta-v and time, fuel check, cheapest path (Dijkstra). Pure.
export interface Leg { from: string; to: string; dv: number; hours: number }
export interface Plan { path: string[]; dv: number; hours: number; legs: Leg[] }
export function plan(legs: Leg[], from: string, to: string, by: 'dv' | 'hours' = 'dv'): Plan | null {
	if (from === to) return { path: [from], dv: 0, hours: 0, legs: [] };
	const dist = new Map<string, number>([[from, 0]]), prev = new Map<string, Leg>(), done = new Set<string>();
	for (;;) {
		let u: string | null = null, best = Infinity; for (const [k, v] of dist) if (!done.has(k) && v < best) { best = v; u = k; }
		if (u === null) return null; if (u === to) break; done.add(u);
		for (const l of legs) if (l.from === u && l.dv >= 0 && l.hours >= 0) { const d = best + l[by]; if (d < (dist.get(l.to) ?? Infinity)) { dist.set(l.to, d); prev.set(l.to, l); } }
	}
	const out: Leg[] = []; for (let n = to; n !== from;) { const l = prev.get(n)!; out.unshift(l); n = l.from; }
	return { path: [from, ...out.map((l) => l.to)], dv: out.reduce((s, l) => s + l.dv, 0), hours: out.reduce((s, l) => s + l.hours, 0), legs: out };
}
/** Can the ship fly the plan with `dvLeft` m/s and a reserve fraction? */
export const feasible = (p: Plan | null, dvLeft: number, reserve = 0.1) => !!p && p.dv <= dvLeft * (1 - reserve);
/** Default route graph (two-way): typical Δv m/s and hours for the Earth–Moon neighbourhood. */
const E: [string, string, number, number][] = [['earth', 'leo', 9400, 0.2], ['leo', 'geo', 3800, 5], ['leo', 'moon-orbit', 3900, 72], ['geo', 'moon-orbit', 1500, 90], ['moon-orbit', 'moon', 1900, 1]];
export const NODES = ['earth', 'leo', 'geo', 'moon-orbit', 'moon'];
export const LEGS: Leg[] = E.flatMap(([a, b, dv, hours]) => [{ from: a, to: b, dv, hours }, { from: b, to: a, dv: a === 'earth' || b === 'moon' ? dv * 0.1 : dv, hours }]);
/** Flight destination (body id used by the course command) for a route node. */
export const bodyOf = (node: string): string => (node.startsWith('moon') ? 'Moon' : 'Earth');
