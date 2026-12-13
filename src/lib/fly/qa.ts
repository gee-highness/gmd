// QA and platform logic: save schema migrations, profile vs save, storage quota, deterministic replay, economy soak, AI provenance/evaluation, memory ceilings, capability check, release page data.
import { rng } from './core/rng';
import { makeMarket, catchUp, midPrice, buy, sell } from './game/economy';
// ---- Save schema migrations (versioned, ordered)
export interface Migration { from: number; to: number; run: (s: Record<string, unknown>) => Record<string, unknown> }
export const MIGRATIONS: Migration[] = [{ from: 1, to: 2, run: (s) => ({ ...s, hangar: s.hangar ?? { owned: ['kestrel'], selected: 'kestrel' }, paint: s.paint ?? [] }) }, { from: 2, to: 3, run: (s) => ({ ...s, vaultTier: s.vaultTier ?? 0, parked: s.parked ?? [], claims: s.claims ?? [], crew: s.crew ?? [] }) }];
export const LATEST = 3;
export function migrateTo(raw: Record<string, unknown>, target = LATEST): { save: Record<string, unknown>; steps: number } | null { let s = { ...raw }, v = Number(s.version), steps = 0; if (!Number.isInteger(v) || v < 1 || v > target) return null; while (v < target) { const m = MIGRATIONS.find((x) => x.from === v); if (!m) return null; s = { ...m.run(s), version: m.to }; v = m.to; steps++; } return { save: s, steps }; }
export const SAVE_PARTS = ['hangar', 'rep', 'wanted', 'markets', 'active', 'flags', 'vaultTier', 'parked', 'claims'] as const;
export const schemaComplete = (s: Record<string, unknown>) => SAVE_PARTS.filter((k) => !(k in s));
// ---- Profile vs saves (settings travel with the player, not the slot)
export interface Profile { callsign: string; settings: Record<string, unknown>; achievements: string[] }
export const splitProfile = (blob: { callsign?: string; settings?: Record<string, unknown>; achievements?: string[] } & Record<string, unknown>): { profile: Profile; rest: Record<string, unknown> } => { const { callsign, settings, achievements, ...rest } = blob; return { profile: { callsign: callsign ?? '', settings: settings ?? {}, achievements: achievements ?? [] }, rest }; };
// ---- Storage quota
export const bytesOf = (v: unknown) => new TextEncoder().encode(JSON.stringify(v)).length;
export const QUOTA: Record<string, number> = { web: 5_000_000, android: 50_000_000, ios: 25_000_000, desktop: 500_000_000 };
export function quotaPlan(platform: keyof typeof QUOTA, used: number, incoming: number, slots: { id: string; bytes: number; savedAt: number }[]): { ok: boolean; evict: string[]; warn: boolean } { const q = QUOTA[platform], free = q - used; if (incoming <= free) return { ok: true, evict: [], warn: used + incoming > q * 0.8 }; const evict: string[] = []; let gain = free; for (const s of [...slots].sort((a, b) => a.savedAt - b.savedAt)) { if (gain >= incoming) break; evict.push(s.id); gain += s.bytes; } return { ok: gain >= incoming, evict, warn: true }; }
// ---- Deterministic replay
export interface Frame { t: number; input: number }
export interface World { x: number; v: number; r: number }
export const stepWorld = (w: World, input: number, dt: number, rand: () => number): World => { const a = input * 2 + (rand() - 0.5) * 0.01; const v = w.v + a * dt; return { x: w.x + v * dt, v, r: w.r + rand() }; };
export function replay(seed: number, frames: Frame[], dt = 1 / 120): World { const r = rng(seed); let w: World = { x: 0, v: 0, r: 0 }; for (const f of frames) w = stepWorld(w, f.input, dt, r.next); return w; }
export const checksum = (w: World) => Math.round(w.x * 1e6) ^ Math.round(w.v * 1e6) ^ Math.round(w.r * 1e6);
// ---- Economy soak
export function soak(days: number, seed = 1): { min: number; max: number; nan: number; finalDay: number; negative: number } {
	const m = makeMarket('soak-' + seed, { blackMarket: true }), r = rng(seed), ids = Object.keys(m.stock); let lo = Infinity, hi = -Infinity, nan = 0, neg = 0;
	for (let d = 0; d < days; d++) { catchUp(m, 24); for (let k = 0; k < 3; k++) { const id = ids[r.int(ids.length)]; try { if (r.next() < 0.5) buy(m, id, 1 + r.int(30)); else sell(m, id, 1 + r.int(30)); } catch { /* out of stock is fine */ } } for (const id of ids) { const p = midPrice(m, id); if (!Number.isFinite(p)) nan++; else { lo = Math.min(lo, p); hi = Math.max(hi, p); } if (m.stock[id] < 0) neg++; } }
	return { min: lo, max: hi, nan, finalDay: days, negative: neg };
}
// ---- AI governance
export interface Provenance { policy: string; seed: number; dataHash: string; bytes: number; trainedOn: string }
export const MAX_POLICY_BYTES = 1_000_000;
export const provenanceOk = (p: Provenance) => p.bytes <= MAX_POLICY_BYTES && p.dataHash.length >= 8 && Number.isInteger(p.seed) && p.policy.length > 0;
export interface Scenario { id: string; winRateMin: number; collisionsMax: number; fuelMax: number }
export const SCENARIOS: Scenario[] = [{ id: 'dogfight-1v1', winRateMin: 0.4, collisionsMax: 0.1, fuelMax: 0.5 }, { id: 'dock-station', winRateMin: 0.95, collisionsMax: 0.02, fuelMax: 0.1 }, { id: 'convoy-escort', winRateMin: 0.6, collisionsMax: 0.05, fuelMax: 0.4 }];
export const evaluate = (s: Scenario, r: { winRate: number; collisions: number; fuel: number }): string[] => [r.winRate < s.winRateMin ? `${s.id}: win rate ${r.winRate} < ${s.winRateMin}` : '', r.collisions > s.collisionsMax ? `${s.id}: collisions ${r.collisions} > ${s.collisionsMax}` : '', r.fuel > s.fuelMax ? `${s.id}: fuel ${r.fuel} > ${s.fuelMax}` : ''].filter(Boolean);
/** AI cannot cheat physics: an NPC's commanded acceleration is clipped to what its thrust and fuel allow. */
export function clipAi(cmdAccel: number, thrustN: number, massKg: number, fuelKg: number, mdot: number, dt: number): { accel: number; fuelKg: number } { const max = thrustN / massKg, a = Math.min(Math.abs(cmdAccel), max) * Math.sign(cmdAccel), use = Math.abs(a) / max * mdot * dt; if (fuelKg <= 0) return { accel: 0, fuelKg: 0 }; return { accel: use > fuelKg ? a * (fuelKg / use) : a, fuelKg: Math.max(0, fuelKg - use) }; }
// ---- Memory ceilings
export const MEMORY_MB: Record<number, number> = { 0: 700, 1: 1000, 2: 1500, 3: 2500, 4: 4000 };
export const withinMemory = (tier: number, usedMb: number, deviceGb: number) => usedMb <= MEMORY_MB[tier] && usedMb <= deviceGb * 1024 * 0.5;
export const growth = (samplesMb: number[]) => { const n = samplesMb.length; if (n < 2) return 0; const xm = (n - 1) / 2, ym = samplesMb.reduce((a, b) => a + b, 0) / n; let num = 0, den = 0; samplesMb.forEach((y, i) => { num += (i - xm) * (y - ym); den += (i - xm) ** 2; }); return num / den; };
export const leaking = (samplesMb: number[], mbPerSampleMax = 0.05) => growth(samplesMb) > mbPerSampleMax;
// ---- Capability check and release page
export interface Caps { webgl2: boolean; webgpu: boolean; cores: number; memGb: number; touch: boolean; mobile: boolean }
export function recommendTier(c: Caps): { tier: number; reason: string } { if (!c.webgl2) return { tier: -1, reason: 'WebGL2 required' }; let t = c.memGb >= 8 && c.cores >= 8 ? 4 : c.memGb >= 6 && c.cores >= 6 ? 3 : c.memGb >= 4 ? 2 : c.memGb >= 2 ? 1 : 0; if (c.mobile) t = Math.min(t, 2); return { tier: t, reason: `${c.cores} cores, ${c.memGb} GB${c.mobile ? ', mobile cap' : ''}` }; }
export type Platform = 'android' | 'windows' | 'linux' | 'mac' | 'web';
export const primaryDownload = (ua: string): Platform => (/android/i.test(ua) ? 'android' : /windows/i.test(ua) ? 'windows' : /mac os/i.test(ua) ? 'mac' : /linux|x11/i.test(ua) ? 'linux' : 'web');
export const pwaBadge = (o: { online: boolean; installed: boolean; swReady: boolean }) => (o.installed ? (o.online ? 'Installed' : 'Installed · offline') : o.swReady ? (o.online ? 'Ready offline' : 'Offline ready') : 'Needs first online visit');
export const POLICY = 'No tracking, no analytics, no accounts. The game works offline; the only network use is optional map data and, if you enable it, update checks.';
export const releaseNotes = (v: string, items: string[]) => `# ${v}\n${items.map((i) => `- ${i}`).join('\n')}\n\n${POLICY}`;
export const downloadRow = (name: string, bytes: number, sha: string) => ({ name, size: bytes >= 1e9 ? (bytes / 1e9).toFixed(2) + ' GB' : (bytes / 1e6).toFixed(1) + ' MB', sha256: sha });
