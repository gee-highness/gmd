// NPC AI: perception, utility choice, sim-LOD traffic, difficulty presets and the scripted policies (aim, dogfight steering, docking, formation, route choice) and authored dialogue.
type V = [number, number, number];
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], len = (a: V) => Math.hypot(a[0], a[1], a[2]), dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], mul = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k], add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
// ---- Perception
export interface Seen { id: string; pos: V; radar: number; ir: number; comms: boolean }
/** A target is noticed if it is in range of the sensor that suits it (radar by cross-section, IR by heat, comms if it is talking) and not blocked by a body. */
export function perceives(me: V, t: Seen, o: { radarRange: number; irRange: number; blockers?: { c: V; r: number }[] }): { seen: boolean; by: string } {
	const d = sub(t.pos, me), dist = len(d); for (const b of o.blockers ?? []) { const u = mul(d, 1 / dist), w = sub(b.c, me), s = dot(w, u); if (s > 0 && s < dist && len(sub(w, mul(u, s))) < b.r) return { seen: false, by: 'blocked' }; }
	if (dist < o.radarRange * Math.sqrt(t.radar)) return { seen: true, by: 'radar' }; if (dist < o.irRange * Math.sqrt(t.ir)) return { seen: true, by: 'ir' }; if (t.comms && dist < o.radarRange * 3) return { seen: true, by: 'comms' }; return { seen: false, by: 'none' };
}
export interface Memory { id: string; pos: V; t: number }
export const remember = (m: Memory[], id: string, pos: V, t: number): Memory[] => [...m.filter((x) => x.id !== id), { id, pos, t }].slice(-12);
export const recall = (m: Memory[], id: string, now: number, forget = 120) => { const e = m.find((x) => x.id === id); return e && now - e.t < forget ? e : null; };
export interface Rumour { about: string; place: string; day: number }
export const spreadRumour = (known: Rumour[], r: Rumour, cap = 8): Rumour[] => [...known.filter((x) => x.about !== r.about), r].sort((a, b) => b.day - a.day).slice(0, cap);
// ---- Utility AI
export interface Personality { bravery: number; greed: number; loyalty: number }
export type Act = 'attack' | 'flee' | 'trade' | 'patrol' | 'dock' | 'help';
export function utility(p: Personality, s: { hull: number; fuel: number; enemyNear: boolean; cargoValue: number; allyInTrouble: boolean }): { act: Act; scores: Record<Act, number> } {
	const sc: Record<Act, number> = { attack: s.enemyNear ? 0.3 + 0.6 * p.bravery * s.hull : 0, flee: s.enemyNear ? (1 - p.bravery) * (1.2 - s.hull) + (s.hull < 0.3 ? 0.6 : 0) : 0, trade: 0.2 + 0.5 * p.greed * Math.min(1, s.cargoValue / 1000), patrol: 0.25 * p.loyalty, dock: s.fuel < 0.2 ? 0.9 : 0.05, help: s.allyInTrouble ? 0.4 + 0.5 * p.loyalty : 0 };
	const act = (Object.keys(sc) as Act[]).reduce((a, b) => (sc[b] > sc[a] ? b : a)); return { act, scores: sc };
}
// ---- Sim-LOD traffic
export interface Lane { from: string; to: string; ships: number; value: number }
/** Distant traffic is statistical: per day each lane delivers ships×value/6, so the economy sees real shipping without simulating each hull. */
export const laneFlow = (l: Lane, days: number) => ({ units: Math.round((l.ships * days) / 6), value: Math.round((l.value * l.ships * days) / 6) });
/** Promote the nearest `cap` statistical ships to real entities; the rest stay numbers. */
export const promote = (ships: { id: string; d: number }[], cap: number) => [...ships].sort((a, b) => a.d - b.d).slice(0, cap).map((s) => s.id);
// ---- Difficulty
export interface Difficulty { name: string; aimNoise: number; reaction: number; hpMul: number; dmgMul: number; lead: boolean }
export const PRESETS: Difficulty[] = [{ name: 'Relaxed', aimNoise: 0.25, reaction: 1.2, hpMul: 0.7, dmgMul: 0.6, lead: false }, { name: 'Normal', aimNoise: 0.1, reaction: 0.6, hpMul: 1, dmgMul: 1, lead: true }, { name: 'Veteran', aimNoise: 0.04, reaction: 0.3, hpMul: 1.3, dmgMul: 1.3, lead: true }, { name: 'Ace', aimNoise: 0.01, reaction: 0.12, hpMul: 1.6, dmgMul: 1.6, lead: true }];
/** Slider 0..1 interpolates between presets. */
export function fromSlider(x: number): Difficulty { const f = Math.min(1, Math.max(0, x)) * (PRESETS.length - 1), i = Math.min(PRESETS.length - 2, Math.floor(f)), t = f - i, a = PRESETS[i], b = PRESETS[i + 1], l = (p: number, q: number) => p + (q - p) * t; return { name: t < 0.5 ? a.name : b.name, aimNoise: l(a.aimNoise, b.aimNoise), reaction: l(a.reaction, b.reaction), hpMul: l(a.hpMul, b.hpMul), dmgMul: l(a.dmgMul, b.dmgMul), lead: t < 0.5 ? a.lead : b.lead }; }
// ---- Policies
/** Aim point with target lead (first-order) and skill noise from a seeded unit sample. */
export function aimPoint(me: V, myV: V, tp: V, tv: V, speed: number, d: Difficulty, noise: V = [0, 0, 0]): V { const rel = sub(tp, me), rv = sub(tv, myV); let t = len(rel) / speed; if (d.lead) { t = len(add(rel, mul(rv, t))) / speed; } const p = d.lead ? add(tp, mul(rv, t)) : tp; return add(p, mul(noise, d.aimNoise * len(rel))); }
/** Dogfight steering: close when far, break when under the enemy's nose, otherwise pursue; returns a desired heading vector and throttle. */
export function dogfight(me: V, fwd: V, tp: V, tfwd: V): { heading: V; throttle: number; mode: 'pursue' | 'break' | 'extend' } { const rel = sub(tp, me), d = len(rel), u = mul(rel, 1 / d); const underNose = dot(tfwd, mul(u, -1)) > 0.95 && d < 1500; if (underNose) { const side: V = [fwd[1] * u[2] - fwd[2] * u[1], fwd[2] * u[0] - fwd[0] * u[2], fwd[0] * u[1] - fwd[1] * u[0]]; return { heading: mul(side, 1 / (len(side) || 1)), throttle: 1, mode: 'break' }; } if (d < 150) return { heading: mul(u, -1), throttle: 1, mode: 'extend' }; return { heading: u, throttle: d > 800 ? 1 : 0.6, mode: 'pursue' }; }
/** Docking controller: speed command that shrinks with range (stop-distance profile), aligned to the port axis. */
export function dockingCmd(rangeM: number, closingMs: number, align: number): { speed: number; ok: boolean; abort: boolean } { const target = Math.min(20, Math.max(0.1, rangeM * 0.05)), abort = align < 0.5 && rangeM < 50; return { speed: align > 0.9 ? target : target * 0.3, ok: rangeM < 5 && closingMs < 0.5 && align > 0.98, abort }; }
/** Formation: slot positions in the leader's frame (echelon right), and the velocity to reach the slot. */
export const slotOffset = (i: number, gap = 40): V => [gap * (i + 1), 0, -gap * (i + 1) * 0.8];
export const formationCmd = (me: V, leader: V, leaderV: V, i: number, gap = 40): V => { const slot = add(leader, slotOffset(i, gap)); return add(leaderV, mul(sub(slot, me), 0.1)); };
/** Route choice from simulated markets: best (sell - buy) per distance among the offers, ignoring the current place. */
export function bestRoute(prices: Record<string, Record<string, number>>, dist: (a: string, b: string) => number, here: string): { good: string; to: string; margin: number } | null { let best: { good: string; to: string; margin: number } | null = null; for (const [to, p] of Object.entries(prices)) { if (to === here) continue; for (const [good, sell] of Object.entries(p)) { const buy = prices[here]?.[good]; if (buy === undefined) continue; const m = (sell - buy) / Math.max(1, dist(here, to)); if (m > 0 && (!best || m > best.margin)) best = { good, to, margin: m }; } } return best; }
// ---- Dialogue
export interface Line { id: string; text: string; needs?: string[]; next?: string[] }
export const DIALOGUE: Line[] = [
	{ id: 'hello', text: 'Welcome. Need a hand with something?', next: ['job', 'rumour', 'bye'] },
	{ id: 'job', text: 'There is work on the board. Pays on delivery, no questions asked of the honest.', next: ['bye'] },
	{ id: 'rumour', text: 'Word is a wreck cloud is drifting near the lower orbits. Good scrap for a tug.', needs: ['salvage'], next: ['bye'] },
	{ id: 'wanted', text: 'You are hot, pilot. Cool off before you dock here.', needs: ['wanted'] },
	{ id: 'bye', text: 'Fly safe.' },
];
const BARKS: Record<string, string[]> = { fear: ['Mayday, taking fire!', 'I am hit, breaking off!'], hail: ['{n}, you are cleared for approach.', '{n}, hold at the marker.'], idle: ['Quiet shift.', 'Fuel prices are a joke.'] };
/** Context-aware bark: deterministic by seed so a replay is identical. */
export const bark = (kind: keyof typeof BARKS, name: string, seed: number) => BARKS[kind][Math.abs(Math.floor(seed)) % BARKS[kind].length].replace('{n}', name);
export const available = (l: Line, flags: string[]) => !l.needs || l.needs.every((n) => flags.includes(n));
export const choices = (from: string, flags: string[]) => (DIALOGUE.find((l) => l.id === from)?.next ?? []).map((id) => DIALOGUE.find((l) => l.id === id)!).filter((l) => l && available(l, flags));
