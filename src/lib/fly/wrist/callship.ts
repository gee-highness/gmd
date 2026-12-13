// src/lib/fly/wrist/callship.ts
// "Call my ship": summon any owned ship to where you are (the base elevator, a station or satellite that allows docking, a surface pad,
// an orbit). Pure rules and a small state machine; the Band and Juno both use it (docs/fly/24-wrist-computer-plan.md section 6).
export type LocKind = 'base' | 'station' | 'satellite' | 'surface' | 'orbit';
export interface Location { id: string; name: string; kind: LocKind; body: string; /** largest size class (0-4) it can host */ maxSize: number; /** has comms relay coverage */ signal: boolean; aliases: string[] }
export const LOCATIONS: Location[] = [
	{ id: 'vault-base', name: 'Vault base elevator', kind: 'base', body: 'Earth', maxSize: 4, signal: true, aliases: ['base', 'vault', 'home', 'elevator', 'hangar', 'my base'] },
	{ id: 'aegis-ring', name: 'Aegis Ring', kind: 'station', body: 'Earth', maxSize: 4, signal: true, aliases: ['aegis', 'aegis ring', 'ring station', 'earth station'] },
	{ id: 'leo-sat-7', name: 'LEO relay satellite 7', kind: 'satellite', body: 'Earth', maxSize: 1, signal: true, aliases: ['relay satellite', 'satellite', 'leo relay'] },
	{ id: 'tycho-station', name: 'Tycho Station', kind: 'station', body: 'Moon', maxSize: 3, signal: true, aliases: ['tycho', 'tycho station', 'moon station', 'lunar station'] },
	{ id: 'moon-tycho', name: 'Tycho landing pad', kind: 'surface', body: 'Moon', maxSize: 2, signal: true, aliases: ['tycho pad', 'moon pad', 'lunar pad', 'moon surface'] },
	{ id: 'ares-dock', name: 'Ares Dock', kind: 'station', body: 'Mars', maxSize: 4, signal: true, aliases: ['ares', 'ares dock', 'mars station'] },
	{ id: 'phobos-relay', name: 'Phobos relay', kind: 'satellite', body: 'Mars', maxSize: 2, signal: true, aliases: ['phobos', 'phobos relay'] },
	{ id: 'ceres-depot', name: 'Ceres Depot', kind: 'station', body: 'Ceres', maxSize: 3, signal: true, aliases: ['ceres', 'ceres depot', 'belt depot'] },
	{ id: 'europa-relay', name: 'Europa relay', kind: 'satellite', body: 'Europa', maxSize: 1, signal: false, aliases: ['europa', 'europa relay'] },
	{ id: 'titan-port', name: 'Titan Port', kind: 'station', body: 'Titan', maxSize: 4, signal: true, aliases: ['titan', 'titan port'] },
];
export const locationById = (id: string) => LOCATIONS.find((l) => l.id === id);
export function findLocation(text: string): Location | null { const t = text.toLowerCase(); let best: Location | null = null, bl = 0; for (const l of LOCATIONS) for (const a of [l.name.toLowerCase(), ...l.aliases]) if (t.includes(a) && a.length > bl) { best = l; bl = a.length; } return best; }
/** Mean orbit radius in AU (moons share their planet's); used for straight-line distance estimates. */
const AU: Record<string, number> = { Mercury: 0.39, Venus: 0.72, Earth: 1, Moon: 1, Mars: 1.52, Ceres: 2.77, Jupiter: 5.2, Europa: 5.2, Saturn: 9.54, Titan: 9.54 };
const KM_AU = 1.496e8;
export function distanceKm(a: string, b: string): number {
	if (a === b) return 20_000; const planet = (x: string) => (x === 'Moon' ? 'Earth' : x === 'Europa' ? 'Jupiter' : x === 'Titan' ? 'Saturn' : x);
	if ((a === 'Moon' && b === 'Earth') || (a === 'Earth' && b === 'Moon')) return 384_400; if (planet(a) === planet(b)) return 400_000;
	return Math.abs((AU[a] ?? 1) - (AU[b] ?? 1)) * KM_AU;
}
/** Average transit speed (km/s) by size class: big ships are slower. */
export const SPEED = [60, 40, 25, 15, 8] as const;
export const SIZE_FACTOR = [1, 1.5, 2.5, 4, 8] as const;
export interface ShipState { shipId: string; at: string; /** 'parked' | 'flying' (you are in it) | 'transit' (autonomous) | 'impounded' | 'destroyed' */ status: 'parked' | 'flying' | 'transit' | 'impounded' | 'destroyed'; fuelPct: number; hullPct: number }
export interface CallQuote { ok: boolean; reason?: string; fee: number; etaS: number; /** real seconds the player waits (capped) */ waitS: number; fuelUsedPct: number; distanceKm: number }
export interface CallCtx { credits: number; /** where the player is now (the destination of the call) */ here: string; /** size class of the ship 0-4 */ size: number; urgent?: boolean }
export function quoteCall(ship: ShipState, dest: Location, ctx: CallCtx, from?: Location): CallQuote {
	const src = from ?? locationById(ship.at); const bad = (reason: string): CallQuote => ({ ok: false, reason, fee: 0, etaS: 0, waitS: 0, fuelUsedPct: 0, distanceKm: 0 });
	if (ship.status === 'destroyed') return bad('That ship was destroyed. Buy or claim a replacement.'); if (ship.status === 'impounded') return bad('That ship is impounded. Clear your fines first.');
	if (ship.status === 'flying') return bad('You are flying that ship.'); if (ship.status === 'transit') return bad('That ship is already on its way.');
	if (!dest.signal) return bad(`No comms coverage at ${dest.name}. Deploy a relay beacon first.`);
	if (ctx.size > dest.maxSize) return bad(`${dest.name} cannot host a size S${ctx.size} ship (max S${dest.maxSize}).`);
	if (src && src.id === dest.id) return bad('That ship is already here.');
	if (ship.hullPct < 15) return bad('Hull too damaged to fly unmanned. Repair it first.');
	const km = distanceKm(src?.body ?? dest.body, dest.body), etaS = Math.round(km / SPEED[Math.max(0, Math.min(4, ctx.size))] * (ctx.urgent ? 0.6 : 1)), urg = ctx.urgent ? 2 : 1;
	const fee = Math.max(50, Math.round((50 + km * 0.0004) * SIZE_FACTOR[Math.max(0, Math.min(4, ctx.size))] * urg)), fuelUsed = Math.min(80, Math.round((km / 100_000) * 0.5 * 10) / 10 + 1);
	if (ship.fuelPct < fuelUsed) return bad(`Not enough fuel to fly it here (${fuelUsed}% needed). Refuel it first.`); if (ctx.credits < fee) return bad(`The call costs ${fee} cr; you have ${ctx.credits}.`);
	return { ok: true, fee, etaS, waitS: Math.max(8, Math.min(120, Math.round(etaS / 600))), fuelUsedPct: fuelUsed, distanceKm: km };
}
export type CallPhase = 'requested' | 'departing' | 'transit' | 'arriving' | 'docking' | 'done' | 'failed' | 'cancelled';
export interface Call { shipId: string; from: string; to: string; quote: CallQuote; phase: CallPhase; /** seconds elapsed of waitS */ t: number; log: string[] }
const PHASES: [CallPhase, number, (n: string, to: Location, from?: Location) => string][] = [
	['requested', 0, (n, to) => `Request sent to ${n}. Destination: ${to.name}.`], ['departing', 0.08, (n, _t, f) => `${n} is departing ${f?.name ?? 'its berth'}.`], ['transit', 0.2, (n) => `${n} is in transit.`],
	['arriving', 0.8, (n, to) => `${n} is approaching ${to.name}.`], ['docking', 0.92, (n, to) => `${n} is ${to.kind === 'base' ? 'rising on the elevator' : to.kind === 'surface' ? 'landing' : 'docking'} at ${to.name}.`], ['done', 1, (n, to) => `${n} is ready at ${to.name}.`],
];
export function startCall(ship: ShipState, name: string, dest: Location, ctx: CallCtx): Call | { error: string } {
	const q = quoteCall(ship, dest, ctx); if (!q.ok) return { error: q.reason ?? 'Cannot call.' }; return { shipId: ship.shipId, from: ship.at, to: dest.id, quote: q, phase: 'requested', t: 0, log: [PHASES[0][2](name, dest, locationById(ship.at))] };
}
/** Advance by dt real seconds; appends a log line whenever the phase changes. Pure: returns a new call. */
export function advanceCall(c: Call, dt: number, name: string): Call {
	if (c.phase === 'done' || c.phase === 'failed' || c.phase === 'cancelled') return c; const t = c.t + dt, f = Math.min(1, t / Math.max(1, c.quote.waitS)), to = locationById(c.to)!, from = locationById(c.from);
	let phase: CallPhase = c.phase, log = c.log; for (const [p, at, msg] of PHASES) if (f >= at && PHASES.findIndex((x) => x[0] === p) > PHASES.findIndex((x) => x[0] === phase)) { phase = p; log = [...log, msg(name, to, from)]; }
	return { ...c, t, phase, log };
}
/** Cancel in transit: the ship turns round (you still pay half the fee). Returns the refund (>= 0). */
export function cancelCall(c: Call): { call: Call; refund: number } { if (c.phase === 'done' || c.phase === 'failed' || c.phase === 'cancelled') return { call: c, refund: 0 }; return { call: { ...c, phase: 'cancelled', log: [...c.log, 'Call cancelled. The ship is returning.'] }, refund: Math.floor(c.quote.fee / 2) }; }
/** Apply a finished call to the fleet: the ship is parked at the destination with the fuel spent; credits are charged by the caller. */
export function finishCall(ships: ShipState[], c: Call): ShipState[] { if (c.phase !== 'done') return ships; return ships.map((s) => (s.shipId === c.shipId ? { ...s, at: c.to, status: 'parked', fuelPct: Math.max(0, +(s.fuelPct - c.quote.fuelUsedPct).toFixed(1)) } : s)); }
