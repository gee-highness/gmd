// Gameplay rules batch: flight-assist cruise, staging readout, flight recorder, mass relays, Paragon/Renegade, fleet orders, crew stations, damage and leaks, cargo shift, ship quirks, newsfeed, time capsules, tourist mode, Vault automation, interiors, consoles.
type V = [number, number, number];
// ---- Assisted cruise (supercruise): in-system fast travel, speed scales with distance to the nearest mass, drops out near bodies
export const CRUISE_MIN_ALT = 50_000;
export function cruiseSpeed(distToNearestMassM: number, bodyRadiusM: number, ceilingMs = 2e7): number { const alt = distToNearestMassM - bodyRadiusM; if (alt < CRUISE_MIN_ALT) return 0; return Math.min(ceilingMs, 3 * Math.pow(alt, 0.75)); }
export const cruiseEta = (distM: number, speed: number) => (speed > 0 ? distM / speed : Infinity);
export const cruiseDropout = (distToTargetM: number, targetRadiusM: number) => distToTargetM < targetRadiusM * 5 + 20_000;
export const cruiseAllowed = (o: { shipsNearby: number; massLocked: boolean; heat: number; ftlReady: boolean }) => !o.massLocked && o.heat < 0.9 && o.ftlReady && o.shipsNearby < 3;
// ---- Staging / Δv per stage
export interface Stage { name: string; dryKg: number; propKg: number; ispS: number }
export function stagingDv(stages: Stage[], payloadKg: number): { stage: string; dv: number }[] { const out: { stage: string; dv: number }[] = []; for (let i = 0; i < stages.length; i++) { const above = stages.slice(i + 1).reduce((a, s) => a + s.dryKg + s.propKg, 0) + payloadKg, m0 = above + stages[i].dryKg + stages[i].propKg, m1 = above + stages[i].dryKg; out.push({ stage: stages[i].name, dv: stages[i].ispS * 9.80665 * Math.log(m0 / m1) }); } return out; }
export const totalDv = (s: Stage[], payload: number) => stagingDv(s, payload).reduce((a, b) => a + b.dv, 0);
// ---- Flight recorder / ghost replay
export interface Sample { t: number; pos: V; q: [number, number, number, number] }
export function record(buf: Sample[], s: Sample, minDt = 0.25, cap = 20_000): Sample[] { const last = buf[buf.length - 1]; if (last && s.t - last.t < minDt) return buf; const n = [...buf, s]; return n.length > cap ? n.filter((_, i) => i % 2 === 0) : n; }
export function ghostAt(buf: Sample[], t: number): Sample | null { if (!buf.length || t < buf[0].t || t > buf[buf.length - 1].t) return null; let lo = 0, hi = buf.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (buf[m].t <= t) lo = m; else hi = m; } const a = buf[lo], b = buf[hi], k = b.t === a.t ? 0 : (t - a.t) / (b.t - a.t); return { t, pos: [a.pos[0] + (b.pos[0] - a.pos[0]) * k, a.pos[1] + (b.pos[1] - a.pos[1]) * k, a.pos[2] + (b.pos[2] - a.pos[2]) * k], q: a.q }; }
// ---- Mass relays (optional fast-travel network)
export interface Relay { id: string; at: string; to: string[]; fee: number }
export const RELAYS: Relay[] = [{ id: 'r-earth', at: 'Earth L2', to: ['r-mars', 'r-jup'], fee: 500 }, { id: 'r-mars', at: 'Mars L1', to: ['r-earth', 'r-jup'], fee: 600 }, { id: 'r-jup', at: 'Jupiter L4', to: ['r-earth', 'r-mars', 'r-sat'], fee: 900 }, { id: 'r-sat', at: 'Saturn L1', to: ['r-jup'], fee: 1000 }];
export function relayPath(from: string, to: string): string[] | null { const q: string[][] = [[from]], seen = new Set([from]); while (q.length) { const p = q.shift()!, at = p[p.length - 1]; if (at === to) return p; for (const n of RELAYS.find((r) => r.id === at)?.to ?? []) if (!seen.has(n)) { seen.add(n); q.push([...p, n]); } } return null; }
export const relayCost = (path: string[]) => path.slice(0, -1).reduce((a, id) => a + (RELAYS.find((r) => r.id === id)?.fee ?? 0), 0);
export const relayUsable = (heat: number, wanted: number) => wanted < 3 && heat < 0.8;
// ---- Paragon / Renegade
export interface Morals { paragon: number; renegade: number }
export const MORAL_DELTAS: Record<string, [number, number]> = { rescue: [3, 0], spare: [2, 0], donate: [1, 0], bribe: [0, 1], intimidate: [0, 2], betray: [0, 4], ruthless: [0, 3], honest: [2, 0] };
export const moral = (m: Morals, act: string): Morals => { const d = MORAL_DELTAS[act] ?? [0, 0]; return { paragon: Math.min(100, m.paragon + d[0]), renegade: Math.min(100, m.renegade + d[1]) }; };
export const alignment = (m: Morals) => (m.paragon - m.renegade > 15 ? 'Paragon' : m.renegade - m.paragon > 15 ? 'Renegade' : 'Pragmatist');
export const unlocksOption = (m: Morals, opt: 'charm' | 'intimidate') => (opt === 'charm' ? m.paragon >= 20 : m.renegade >= 20);
// ---- Fleet orders and trade-route automation (X4 style)
export type Order = 'hold' | 'patrol' | 'trade' | 'escort' | 'mine' | 'return';
export interface FleetShip { id: string; order: Order; at: string; cargo: number; profit: number }
export const ORDERS: Order[] = ['hold', 'patrol', 'trade', 'escort', 'mine', 'return'];
export const giveOrder = (f: FleetShip[], id: string, o: Order): FleetShip[] => f.map((s) => (s.id === id ? { ...s, order: o } : s));
/** One automation day: traders earn route margin × cargo (minus 10% upkeep); miners fill cargo; others cost upkeep. */
export function fleetDay(f: FleetShip[], margin: number): { fleet: FleetShip[]; income: number } { let income = 0; const fleet = f.map((s) => { if (s.order === 'trade') { const e = Math.round(s.cargo * margin * 0.9); income += e; return { ...s, profit: s.profit + e }; } if (s.order === 'mine') return { ...s, cargo: s.cargo + 8 }; if (s.order === 'hold' || s.order === 'return') return s; income -= 20; return { ...s, profit: s.profit - 20 }; }); return { fleet, income }; }
export const stationCost = (modules: number) => 20_000 * modules * (1 + 0.1 * modules);
// ---- Crew stations and injuries (FTL style)
export type Station = 'helm' | 'guns' | 'shields' | 'engines' | 'medbay' | 'repair';
export const STATIONS: Station[] = ['helm', 'guns', 'shields', 'engines', 'medbay', 'repair'];
export interface Hand { id: string; at: Station | null; hp: number; skill: number }
export const man = (c: Hand[], id: string, st: Station): Hand[] => c.map((h) => (h.id === id ? { ...h, at: st } : h.at === st ? { ...h, at: null } : h));
export const stationBonus = (c: Hand[], st: Station) => { const h = c.find((x) => x.at === st && x.hp > 0); return h ? 1 + 0.1 * h.skill * (h.hp / 100) : 1; };
export const injure = (c: Hand[], st: Station, dmg: number): Hand[] => c.map((h) => (h.at === st ? { ...h, hp: Math.max(0, h.hp - dmg), at: h.hp - dmg <= 0 ? null : h.at } : h));
export const heal = (c: Hand[], medbayCrew: boolean, dt: number): Hand[] => c.map((h) => (h.hp > 0 && h.hp < 100 ? { ...h, hp: Math.min(100, h.hp + (medbayCrew ? 4 : 0.5) * dt) } : h));
// ---- Modules: damage, fires, leaks and visible/fixable repair
export interface Module { id: string; hp: number; fire: boolean; leak: number }
export const hit = (m: Module, dmg: number, hot: boolean): Module => ({ ...m, hp: Math.max(0, m.hp - dmg), fire: m.fire || (hot && dmg > 10), leak: m.leak + (dmg > 15 ? 0.2 : 0) });
export const burn = (m: Module, dt: number, o2: number): Module => (m.fire ? (o2 < 0.1 ? { ...m, fire: false } : { ...m, hp: Math.max(0, m.hp - 2 * dt) }) : m);
export const leakSigns = (m: Module) => ({ hiss: Math.min(1, m.leak), frost: m.leak > 0.15, location: m.leak > 0 ? m.id : null });
export const patch = (m: Module, tool: 'patch kit' | 'welder' | 'none'): Module => (tool === 'none' ? m : { ...m, leak: tool === 'patch kit' ? 0 : Math.max(0, m.leak - 0.3), hp: tool === 'welder' ? Math.min(100, m.hp + 20) : m.hp });
export const partCargo = { 'hull plate': 5, 'coolant pump': 2, 'power cell': 3 } as Record<string, number>;
export const repairWithPart = (m: Module, part: keyof typeof partCargo, stock: Record<string, number>): { m: Module; stock: Record<string, number>; ok: boolean } => ((stock[part] ?? 0) > 0 ? { m: { ...m, hp: Math.min(100, m.hp + partCargo[part] * 6) }, stock: { ...stock, [part]: stock[part] - 1 }, ok: true } : { m, stock, ok: false });
// ---- Cargo shift under thrust
export interface Crate { x: number; secured: boolean; mass: number; v: number }
export function shiftCargo(c: Crate[], accel: number, dt: number, friction = 3): Crate[] { return c.map((k) => { if (k.secured || Math.abs(accel) <= friction) return { ...k, v: k.secured ? 0 : k.v * 0.5 }; const v = k.v - (accel - Math.sign(accel) * friction) * dt; return { ...k, v, x: k.x + v * dt }; }); }
export const sloppyHold = (c: Crate[]) => c.filter((k) => !k.secured).length / Math.max(1, c.length) > 0.3;
export const comShift = (c: Crate[]) => c.reduce((a, k) => a + k.x * k.mass, 0) / Math.max(1, c.reduce((a, k) => a + k.mass, 0));
// ---- Ship personality
export interface Quirk { id: string; text: string; rollMul: number; pitchMul: number; yawMul: number }
export const QUIRKS: Record<string, Quirk> = { hauler: { id: 'hauler', text: 'Rolls hard, wallows in pitch', rollMul: 1.4, pitchMul: 0.7, yawMul: 1 }, skiff: { id: 'skiff', text: 'Twitchy and quick', rollMul: 1.2, pitchMul: 1.3, yawMul: 1.2 }, tanker: { id: 'tanker', text: 'Slow to turn, slower to stop', rollMul: 0.5, pitchMul: 0.5, yawMul: 0.6 } };
export const quirkFor = (role: string): Quirk => QUIRKS[/haul|freight|cargo/.test(role) ? 'hauler' : /tank|refuel|heavy/.test(role) ? 'tanker' : 'skiff'];
export const lightBar = (o: { fuel: number; hull: number; threat: boolean }): 'blue' | 'amber' | 'red' => (o.threat || o.hull < 0.25 ? 'red' : o.fuel < 0.25 || o.hull < 0.6 ? 'amber' : 'blue');
export const whyFlies = (part: 'nacelle' | 'tank' | 'radiator' | 'gear') => ({ nacelle: 'Thrust line passes near the centre of mass so a burn pushes, not spins.', tank: 'Tanks sit low and central so the centre of mass barely moves as fuel burns.', radiator: 'Radiators face away from the engines and the sun so they shed heat to cold space.', gear: 'Wide legs keep the centre of mass inside the footprint on slopes.' })[part];
// ---- Newsfeed, time capsules, tourist mode
export const news = (prices: Record<string, number>, prev: Record<string, number>): string[] => Object.keys(prices).map((k) => ({ k, d: prev[k] ? (prices[k] - prev[k]) / prev[k] : 0 })).filter((x) => Math.abs(x.d) > 0.1).sort((a, b) => Math.abs(b.d) - Math.abs(a.d)).slice(0, 3).map((x) => `${x.k} ${x.d > 0 ? 'surges' : 'slumps'} ${Math.round(Math.abs(x.d) * 100)}%`);
export const CAPSULES = [{ md: '07-20', place: 'moon-tranquility', text: 'Apollo 11 landing anniversary' }, { md: '10-04', place: 'earth', text: 'Sputnik day' }, { md: '04-12', place: 'earth', text: 'Gagarin day' }];
export const capsuleOn = (month: number, day: number) => CAPSULES.filter((c) => c.md === `${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`);
export interface Tour { id: string; stops: string[]; combat: false }
export const TOURS: Tour[] = [{ id: 'earth-moon', stops: ['Earth', 'Moon', 'Tranquility'], combat: false }, { id: 'inner', stops: ['Earth', 'Venus', 'Mercury', 'Mars'], combat: false }];
export const tourNext = (t: Tour, i: number) => (i + 1 < t.stops.length ? t.stops[i + 1] : null);
// ---- Vault automation sequence (timeline only on T0)
export interface Step { id: string; at: number; dur: number; text: string }
export const LAUNCH_SEQ: Step[] = [{ id: 'hatch', at: 0, dur: 2, text: 'Hatch warning' }, { id: 'lift', at: 2, dur: 4, text: 'Elevator lift' }, { id: 'arm', at: 6, dur: 3, text: 'Robotic arm inspection' }, { id: 'fuel', at: 9, dur: 2, text: 'Fuel line retract' }, { id: 'sled', at: 11, dur: 5, text: 'Transfer sled to pad' }, { id: 'iris', at: 16, dur: 3, text: 'Roof iris opens' }, { id: 'gantry', at: 19, dur: 2, text: 'Gantry release' }];
export const reverseSeq = (s: Step[]): Step[] => { const end = Math.max(...s.map((x) => x.at + x.dur)); return s.map((x) => ({ ...x, at: end - x.at - x.dur })).sort((a, b) => a.at - b.at); };
export const seqAt = (s: Step[], t: number) => s.filter((x) => t >= x.at && t < x.at + x.dur).map((x) => x.id);
export const seqLength = (s: Step[]) => Math.max(...s.map((x) => x.at + x.dur));
export const skipSeq = (s: Step[], skip: boolean) => (skip ? [] : s);
export const residentShips = (loaded: string[], selected: string) => loaded.filter((id) => id === selected);
export const carousel = (i: number, n: number, dir: 1 | -1) => (i + dir + n) % n;
// ---- Interiors: airlocks/doors/lifts, cell-graph culling, consoles, interaction raycast
export interface Cell { id: string; links: string[] }
export const visibleCells = (cells: Cell[], from: string, depth = 2): string[] => { const seen = new Set([from]); let fr = [from]; for (let d = 0; d < depth; d++) { const nx: string[] = []; for (const id of fr) for (const l of cells.find((c) => c.id === id)?.links ?? []) if (!seen.has(l)) { seen.add(l); nx.push(l); } fr = nx; } return [...seen]; };
export type DoorState = 'closed' | 'opening' | 'open' | 'closing' | 'locked';
export const doorNext = (s: DoorState, cmd: 'use' | 'tick' | 'lock'): DoorState => (cmd === 'lock' ? 'locked' : s === 'locked' ? s : cmd === 'use' ? (s === 'closed' ? 'opening' : s === 'open' ? 'closing' : s) : s === 'opening' ? 'open' : s === 'closing' ? 'closed' : s);
export interface Airlock { inner: DoorState; outer: DoorState; kPa: number; target: 'inside' | 'outside' | null }
export function cycle(a: Airlock, to: 'inside' | 'outside'): Airlock { return a.inner === 'open' || a.outer === 'open' ? a : { ...a, target: to }; }
export function lockStep(a: Airlock, dt: number): Airlock { if (!a.target) return a; const goal = a.target === 'inside' ? 101 : 0, k = a.kPa + Math.sign(goal - a.kPa) * Math.min(Math.abs(goal - a.kPa), 30 * dt); const done = k === goal; return { ...a, kPa: k, target: done ? null : a.target, inner: done && a.target === 'inside' ? 'open' : a.inner, outer: done && a.target === 'outside' ? 'open' : a.outer }; }
export const liftTo = (cur: number, to: number, dt: number, speed = 2) => (Math.abs(to - cur) <= speed * dt ? to : cur + Math.sign(to - cur) * speed * dt);
export interface Console { id: string; kind: 'power' | 'fuel' | 'ramp' | 'lights' | 'doors'; on: boolean }
export const toggle = (c: Console[], id: string, power: boolean): Console[] => c.map((x) => (x.id === id && (power || x.kind === 'power') ? { ...x, on: !x.on } : x));
export const powerDraw = (c: Console[]) => c.filter((x) => x.on).reduce((a, x) => a + { power: 0, fuel: 2, ramp: 5, lights: 1, doors: 1 }[x.kind], 0);
export function raycastPick(origin: V, dir: V, targets: { id: string; pos: V; r: number }[], reach = 2.5): string | null { let best: string | null = null, bt = Infinity; for (const t of targets) { const w: V = [t.pos[0] - origin[0], t.pos[1] - origin[1], t.pos[2] - origin[2]], s = w[0] * dir[0] + w[1] * dir[1] + w[2] * dir[2]; if (s < 0 || s > reach) continue; const d = Math.hypot(w[0] - dir[0] * s, w[1] - dir[1] * s, w[2] - dir[2] * s); if (d < t.r && s < bt) { bt = s; best = t.id; } } return best; }
export const seatHandoff = (state: 'walking' | 'seated', enter: boolean) => (enter && state === 'walking' ? { state: 'seated' as const, camera: 'cockpit', control: 'ship' } : !enter && state === 'seated' ? { state: 'walking' as const, camera: 'first-person', control: 'walk' } : { state, camera: state === 'seated' ? 'cockpit' : 'first-person', control: state === 'seated' ? 'ship' : 'walk' });
