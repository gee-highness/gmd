// src/lib/fly/game/scan.ts
// Orbital scanning (Elite surveys + Mass Effect probes): a body is mapped from a low orbit. Coverage grows with time spent below the scan ceiling, faster with
// more scanners, slower on bigger worlds; probes add a chunk. Features (ore, ice, helium-3, anomalies, ruins) are generated deterministically per body
// and revealed richest-first as coverage passes thresholds. A full map pays credits and science, and feeds the Codex.
import { type BodyId, bodyById } from '../worlds/bodies';
import { BODY_MULT } from './science';
export type FeatureKind = 'ore' | 'ice' | 'he3' | 'anomaly' | 'ruin' | 'wreck';
export interface Feature { id: string; kind: FeatureKind; lat: number; lon: number; richness: number }
export interface ScanState { coverage: number; found: string[]; probes: number; paid: boolean }
export const newScan = (): ScanState => ({ coverage: 0, found: [], probes: 6, paid: false });
const KINDS: FeatureKind[] = ['ore', 'ice', 'he3', 'anomaly', 'ruin', 'wreck'];
const rng = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const hash = (s: string) => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
/** 5..9 features per body, sorted richest first so early coverage shows the best finds. Deterministic. */
export function featuresOf(body: BodyId): Feature[] {
	const r = rng(hash(body)), n = 5 + Math.floor(r() * 5), out: Feature[] = [];
	for (let i = 0; i < n; i++) { const kind = KINDS[Math.floor(r() * KINDS.length)], lat = Math.asin(2 * r() - 1) * (180 / Math.PI), lon = r() * 360 - 180; out.push({ id: `${body}-${i}`, kind, lat: Math.round(lat * 10) / 10, lon: Math.round(lon * 10) / 10, richness: Math.round((0.2 + 0.8 * r()) * 100) / 100 }); }
	return out.sort((a, b) => b.richness - a.richness);
}
/** Highest altitude (m) at which the scanners can map the surface. */
export const scanCeiling = (body: BodyId, scanners: number) => bodyById(body).radiusKm * 1000 * (0.4 + 0.3 * Math.min(4, scanners));
/** Coverage per second (0..1) for one body: scanner count over surface area, normalised so a Moon takes ~6 minutes with 1 scanner. */
export function scanRate(body: BodyId, scanners: number): number {
	const moon = bodyById('Moon').radiusKm ** 2, area = bodyById(body).radiusKm ** 2; return (Math.max(1, scanners) * moon) / (area * 360);
}
export interface ScanStep { gained: number; revealed: Feature[]; complete: boolean; reward: { credits: number; science: number } | null }
export function stepScan(st: ScanState, body: BodyId, altM: number, scanners: number, dt: number): ScanStep {
	if (st.paid || altM > scanCeiling(body, scanners) || altM < 0) return { gained: 0, revealed: [], complete: false, reward: null };
	const before = st.coverage; st.coverage = Math.min(1, st.coverage + scanRate(body, scanners) * dt); return finish(st, body, before);
}
export function launchProbe(st: ScanState, body: BodyId, altM: number, scanners: number): { ok: boolean; note: string; step: ScanStep | null } {
	if (st.probes <= 0) return { ok: false, note: 'No probes left', step: null }; if (altM > scanCeiling(body, scanners) * 2) return { ok: false, note: 'Too far to launch a probe', step: null };
	if (st.paid) return { ok: false, note: 'Already fully mapped', step: null };
	st.probes--; const before = st.coverage; st.coverage = Math.min(1, st.coverage + 0.2); return { ok: true, note: `Probe away (${st.probes} left)`, step: finish(st, body, before) };
}
function finish(st: ScanState, body: BodyId, before: number): ScanStep {
	const feats = featuresOf(body), revealed: Feature[] = [];
	feats.forEach((f, i) => { const at = (i + 1) / (feats.length + 1); if (st.coverage >= at && !st.found.includes(f.id)) { st.found.push(f.id); revealed.push(f); } });
	let reward: ScanStep['reward'] = null; const complete = st.coverage >= 1;
	if (complete && !st.paid) { st.paid = true; const m = BODY_MULT[body] ?? 2; reward = { credits: Math.round(1500 * m), science: Math.round(8 * m) }; for (const f of feats) if (!st.found.includes(f.id)) { st.found.push(f.id); revealed.push(f); } }
	return { gained: st.coverage - before, revealed, complete, reward };
}
export const FEATURE_NAME: Record<FeatureKind, string> = { ore: 'Ore deposit', ice: 'Water ice', he3: 'Helium-3 seam', anomaly: 'Unknown signal', ruin: 'Ancient ruin', wreck: 'Ship wreck' };
