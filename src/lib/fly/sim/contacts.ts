// src/lib/fly/sim/contacts.ts
// Space contacts, radar/missile lock and signature-based detection (docs/fly/15 research pass 3). Pure, deterministic.
import { ROSTER, signatures, type RosterShip } from '../ships/roster';
export type V3 = [number, number, number];
export type Guidance = 'ir' | 'em' | 'cs';
export interface Contact { id: string; ship: RosterShip; pos: V3; vel: V3; heat: number; power: number; hostile: boolean; hull: number; lock: number; locked: boolean }
const dist = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** Deterministic belt of contacts around a point (metres). */
export function spawnContacts(seed: number, centre: V3, count = 5): Contact[] {
	let s = seed >>> 0 || 1; const r = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
	return Array.from({ length: count }, (_, i) => {
		const ship = ROSTER[Math.floor(r() * ROSTER.length)]; const d = 2000 + r() * 18000, a = r() * 6.283, e = (r() - 0.5) * 1.2;
		return { id: `c${i}`, ship, pos: [centre[0] + d * Math.cos(a) * Math.cos(e), centre[1] + d * Math.sin(e), centre[2] + d * Math.sin(a) * Math.cos(e)] as V3, vel: [0, 0, 0] as V3, heat: r(), power: r(), hostile: r() < 0.4, hull: 1, lock: 0, locked: false };
	});
}
/** Max range (m) at which an observer with a scanner can detect a contact: grows with the strongest signature. */
export function detectionRange(c: Contact, scanners = 1): number { const g = signatures(c.ship, c.heat, c.power); return 4000 * (1 + 4 * Math.max(g.ir, g.em, g.cs)) * (0.6 + 0.4 * scanners); }
export const detected = (c: Contact, from: V3, scanners = 1) => dist(c.pos, from) <= detectionRange(c, scanners);
/** Seconds to lock by guidance type: IR fast, EM mid, CS slow; small cross-section is slower. */
export function lockTime(c: Contact, kind: Guidance): number { const g = signatures(c.ship, c.heat, c.power); const base = { ir: 1.5, em: 2.5, cs: 4 }[kind]; return base / Math.max(0.2, g[kind] + 0.3); }
/** Advance lock progress while the target is inside the cone (rad half-angle) and in range; resets when lost. */
export function stepLock(c: Contact, from: V3, fwd: V3, dt: number, kind: Guidance = 'ir', coneRad = 0.12, range = 10_000): Contact {
	const d = dist(c.pos, from); const dx: V3 = [(c.pos[0] - from[0]) / d, (c.pos[1] - from[1]) / d, (c.pos[2] - from[2]) / d];
	const ang = Math.acos(Math.max(-1, Math.min(1, dx[0] * fwd[0] + dx[1] * fwd[1] + dx[2] * fwd[2])));
	if (d > range || ang > coneRad) return { ...c, lock: 0, locked: false };
	const lock = Math.min(1, c.lock + dt / lockTime(c, kind)); return { ...c, lock, locked: lock >= 1 };
}
/** Weapon hit: damage to hull fraction, shield absorbs first. */
export function applyHit(c: Contact, dmg: number): Contact { const sh = c.ship.slots.shield ?? 0; const eff = dmg / (1 + 0.5 * sh); return { ...c, hull: Math.max(0, c.hull - eff) }; }
export const nearest = (cs: Contact[], from: V3) => [...cs].filter((c) => c.hull > 0).sort((a, b) => dist(a.pos, from) - dist(b.pos, from))[0];
