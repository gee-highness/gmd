// src/lib/fly/wrist/assistant.ts
// Juno: the Band's AI assistant and the game's autopilot voice (docs/fly/24). Offline, instant, deterministic rule-based understanding:
// 46 skills, entity extraction (ships, places, bodies, durations, clock times, contacts), memory, confirmations and proactive tips.
// `ask()` is pure: it returns a reply, actions for the game to perform, and the updated memory.
import { FLEET } from '../game/fleet';
import { LOCATIONS, findLocation, locationById, quoteCall, type Location, type ShipState } from './callship';

export type Mode = 'base' | 'yard' | 'space' | 'earth' | 'hangar' | 'foot';
export interface Flight { fuelPct: number; hullPct: number; altKm: number; speedKms: number; ref: string; dest?: string; auto: boolean; etaMin?: number }
export interface AsstCtx { callsign: string; credits: number; mode: Mode; here: string; shipId: string; ships: ShipState[]; flight?: Flight; contacts: string[]; unread: number; now: Date; contractsOpen: number; contractsActive: number }
export type Action =
	| { type: 'callShip'; shipId: string; locId: string; urgent: boolean } | { type: 'selectShip'; shipId: string } | { type: 'launch' } | { type: 'raiseLift' } | { type: 'dock' } | { type: 'undock' }
	| { type: 'setCourse'; dest: string } | { type: 'engage' } | { type: 'disengage' } | { type: 'warp'; dir: 1 | -1 } | { type: 'openApp'; app: string }
	| { type: 'timer'; secs: number; label: string } | { type: 'alarm'; hour: number; minute: number; label: string } | { type: 'note'; text: string } | { type: 'event'; title: string; when: string }
	| { type: 'message'; to: string; text: string } | { type: 'music'; query: string } | { type: 'photo' } | { type: 'setting'; key: string; value: string | number | boolean }
	| { type: 'sos' } | { type: 'remember'; key: string; value: string } | { type: 'forget' } | { type: 'refuel' } | { type: 'repair' } | { type: 'acceptContract' } | { type: 'call'; who: string };
export interface Memory { facts: Record<string, string>; lastDest?: string; lastShip?: string; pending?: { action: Action; prompt: string }; turns: number }
export const newMemory = (): Memory => ({ facts: {}, turns: 0 });
export interface Reply { intent: string; text: string; actions: Action[]; memory: Memory; /** short chips the UI can offer next */ chips: string[] }

export const SKILLS: { id: string; title: string; example: string }[] = [
	['call_ship', 'Call a ship to you', 'Call the Wayfarer to Tycho Station'], ['select_ship', 'Choose the ship to launch', 'Launch with the Skiff'], ['launch', 'Take off', 'Take off'], ['raise_lift', 'Raise the elevator', 'Raise the lift'],
	['dock', 'Request docking', 'Request docking'], ['undock', 'Undock', 'Undock'], ['autopilot_to', 'Fly me somewhere (autopilot)', 'Take me to the Moon'], ['plan_route', 'Plan a route', 'Plan a route to Mars'],
	['engage', 'Engage the autopilot', 'Engage autopilot'], ['disengage', 'Cancel the autopilot', 'Cancel autopilot'], ['warp', 'Change time warp', 'Warp faster'], ['status', 'Ship status report', 'Status report'],
	['fuel', 'Fuel level', 'How much fuel do I have?'], ['hull', 'Hull and damage', 'How is the hull?'], ['cargo', 'Cargo', 'What am I carrying?'], ['credits', 'Money', 'How many credits do I have?'],
	['refuel', 'Refuel', 'Refuel the ship'], ['repair', 'Repair', 'Repair the ship'], ['nearest', 'Nearest station', 'Nearest station'], ['eta', 'Arrival time', 'What is our ETA?'],
	['contracts', 'List contracts', 'Show contracts'], ['accept_contract', 'Accept a contract', 'Accept the best contract'], ['market', 'Market prices', 'Prices at Tycho'], ['timer', 'Timers', 'Set a timer for 10 minutes'],
	['alarm', 'Alarms', 'Wake me at 7:30'], ['reminder', 'Reminders', 'Remind me to refuel in 2 hours'], ['note_add', 'Take a note', 'Note: buy spare coolant'], ['note_read', 'Read notes', 'Read my notes'],
	['event', 'Calendar', 'Add an event: meet Elena tomorrow at 9'], ['message', 'Send a message', 'Message Elena: running late'], ['call_crew', 'Call a contact', 'Call Elena'], ['music', 'Play music', 'Play something calm'],
	['photo', 'Take a photo', 'Take a photo'], ['weather', 'Weather and space weather', 'What is the weather?'], ['convert', 'Convert units', 'Convert 5 km to miles'], ['calc', 'Calculator', 'What is 12 times 7?'],
	['time', 'Time and date', 'What time is it?'], ['explain', 'Explain a term', 'What is delta-v?'], ['hint', 'Tips', 'Give me a hint'], ['briefing', 'Daily briefing', 'Brief me'],
	['settings', 'Change settings', 'Turn the brightness up'], ['sos', 'Emergency', 'SOS'], ['open_app', 'Open an app', 'Open the map'], ['remember', 'Remember things', 'Remember that my favourite ship is the Skiff'],
	['forget', 'Forget', 'Forget everything'], ['smalltalk', 'Chat', 'Tell me a joke'], ['help', 'What can you do', 'What can you do?'],
].map(([id, title, example]) => ({ id, title, example }));

const norm = (s: string) => s.toLowerCase().replace(/[“”"]/g, '').replace(/\s+/g, ' ').trim();
const BODIES = ['Mercury', 'Venus', 'Earth', 'Moon', 'Mars', 'Ceres', 'Jupiter', 'Europa', 'Saturn', 'Titan', 'Io', 'Ganymede', 'Callisto', 'Uranus', 'Neptune', 'Pluto', 'Phobos'];
const findBody = (t: string) => BODIES.find((b) => new RegExp(`\\b(the )?${b.toLowerCase()}\\b`).test(t)) ?? null;
const shipMatch = (t: string): { id: string; name: string } | null => { let best: { id: string; name: string } | null = null, bl = 0; for (const f of FLEET) { const n = f.name.toLowerCase(); if (t.includes(n) && n.length > bl) { best = f; bl = n.length; } } return best; };
/** Parse "10 minutes", "an hour", "1h30m", "90 seconds" into seconds, or null. */
export function parseDuration(t: string): number | null {
	let s = 0, found = false; const re = /(\d+(?:\.\d+)?|an?|half an?)\s*(hours?|hrs?|h|minutes?|mins?|m|seconds?|secs?|s)(?![a-z])/g; let m: RegExpExecArray | null;
	while ((m = re.exec(t))) { const n = m[1].startsWith('half') ? 0.5 : /^an?$/.test(m[1]) ? 1 : parseFloat(m[1]), u = m[2][0]; s += u === 'h' ? n * 3600 : u === 'm' ? n * 60 : n; found = true; } return found ? Math.round(s) : null;
}
/** Parse "7:30", "7 pm", "at 19:45" into [hour, minute], or null. */
export function parseClock(t: string): [number, number] | null {
	const m = /\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/.exec(t.replace(/\bat\b/g, '')); if (!m) return null; let h = +m[1]; const mi = m[2] ? +m[2] : 0; if (m[3] === 'pm' && h < 12) h += 12; if (m[3] === 'am' && h === 12) h = 0; if (h > 23 || mi > 59) return null; if (!m[2] && !m[3] && !/wake|alarm|at \d/.test(t)) return null; return [h, mi];
}
// ---- units and arithmetic ---------------------------------------------------------------------------------------------------------------
const UNITS: Record<string, [string, number]> = { km: ['len', 1000], m: ['len', 1], mi: ['len', 1609.344], miles: ['len', 1609.344], mile: ['len', 1609.344], ft: ['len', 0.3048], feet: ['len', 0.3048], in: ['len', 0.0254], au: ['len', 1.496e11], ly: ['len', 9.4607e15], kilometres: ['len', 1000], kilometers: ['len', 1000], metres: ['len', 1], meters: ['len', 1],
	kg: ['mass', 1], lb: ['mass', 0.45359237], lbs: ['mass', 0.45359237], t: ['mass', 1000], tonnes: ['mass', 1000], 'm/s': ['spd', 1], 'km/h': ['spd', 1 / 3.6], kph: ['spd', 1 / 3.6], mph: ['spd', 0.44704], knots: ['spd', 0.514444], 'km/s': ['spd', 1000] };
export function convert(v: number, from: string, to: string): number | null {
	const f = from.toLowerCase(), t = to.toLowerCase(); const temp = (x: string) => (['c', 'celsius'].includes(x) ? 'c' : ['f', 'fahrenheit'].includes(x) ? 'f' : ['k', 'kelvin'].includes(x) ? 'k' : '');
	if (temp(f) && temp(t)) { const c = temp(f) === 'c' ? v : temp(f) === 'f' ? (v - 32) / 1.8 : v - 273.15; return temp(t) === 'c' ? c : temp(t) === 'f' ? c * 1.8 + 32 : c + 273.15; }
	const a = UNITS[f], b = UNITS[t]; if (!a || !b || a[0] !== b[0]) return null; return (v * a[1]) / b[1];
}
/** Safe arithmetic: + - * / ^ ( ) sqrt, no eval. Returns null on anything else. */
export function calc(expr: string): number | null {
	const s = expr.toLowerCase().replace(/\btimes\b|x(?=\s*\d)/g, '*').replace(/\bplus\b/g, '+').replace(/\bminus\b/g, '-').replace(/\b(divided by|over)\b/g, '/').replace(/\bto the power of\b/g, '^').replace(/\bsquare root of\s*/g, 'sqrt ').replace(/[?=]/g, '').trim();
	const tok = s.match(/\d+(?:\.\d+)?|sqrt|[()+\-*/^]/g); if (!tok || tok.join('').length < s.replace(/\s/g, '').length) return null; let i = 0;
	const prim = (): number => { const t = tok[i++]; if (t === undefined) throw 0; if (t === '(') { const v = add(); if (tok[i++] !== ')') throw 0; return v; } if (t === 'sqrt') return Math.sqrt(unary()); if (t === '-') return -prim(); if (/^\d/.test(t)) return parseFloat(t); throw 0; };
	const unary = (): number => prim(); const pow = (): number => { const b = prim(); if (tok[i] === '^') { i++; return Math.pow(b, pow()); } return b; };
	const mul = (): number => { let v = pow(); while (tok[i] === '*' || tok[i] === '/') { const o = tok[i++], r = pow(); v = o === '*' ? v * r : v / r; } return v; };
	const add = (): number => { let v = mul(); while (tok[i] === '+' || tok[i] === '-') { const o = tok[i++], r = mul(); v = o === '+' ? v + r : v - r; } return v; };
	try { const v = add(); return i === tok.length && Number.isFinite(v) ? v : null; } catch { return null; }
}
const fmt = (n: number) => (Math.abs(n) >= 1000 ? n.toLocaleString('en-US', { maximumFractionDigits: 1 }) : String(Math.round(n * 1000) / 1000));
const GLOSSARY: Record<string, string> = { 'delta-v': 'Delta-v is how much your velocity can change with the fuel you carry. Every burn spends some.', 'delta v': 'Delta-v is how much your velocity can change with the fuel you carry. Every burn spends some.', periapsis: 'Periapsis is the lowest point of your orbit, where you move fastest.', apoapsis: 'Apoapsis is the highest point of your orbit, where you move slowest.', orbit: 'An orbit is falling around a world while moving sideways fast enough to keep missing it.', 'hohmann': 'A Hohmann transfer is the cheapest two-burn way between circular orbits.', warp: 'Time warp speeds the clock up. It only works in NAV mode with the drive spooled, and never near the ground.', nav: 'NAV mode spools the drive for time warp and the autopilot. SCM is manoeuvre mode for fine control.', scm: 'SCM is manoeuvre mode: precise thrusters, no warp.', soi: 'A sphere of influence is the region where one world dominates your gravity.', 'heat': 'Engines make heat. Past 100 percent the hull takes damage, so I ease the throttle when it climbs.', rcs: 'RCS are small thrusters that turn and nudge the ship.', 'autopilot': 'I am the autopilot. Give me a destination and I plan the burns and fly them.' };
const JOKES = ['Why did the astronaut break up with the Moon? Too much space.', 'I told the engine a joke about thrust. It really pushed it.', 'Orbit is just falling with style.', 'I would tell you a joke about zero gravity, but it has no weight.', 'Fuel gauge says empty, optimism says otherwise. I trust the gauge.'];
const HINTS = ['Switch to NAV before asking for warp.', 'Ease the throttle when the heat bar passes eighty percent.', 'Call a ship ahead of time: it saves a trip back to the base.', 'Notes and reminders live on your Band, so they follow you between ships.', 'A relay beacon gives remote sites comms coverage for ship calls.'];
const pick = <T,>(a: T[], seed: number) => a[Math.abs(seed) % a.length];
const destOf = (loc: Location | null, body: string | null): string | null => (loc ? (loc.kind === 'surface' ? `site:${loc.id}` : `body:${loc.body}`) : body ? `body:${body}` : null);

export function ask(raw: string, ctx: AsstCtx, mem0: Memory = newMemory()): Reply {
	const text = norm(raw), mem: Memory = { ...mem0, facts: { ...mem0.facts }, turns: mem0.turns + 1 }; const name = mem.facts.callsign ?? ctx.callsign; const done = (intent: string, reply: string, actions: Action[] = [], chips: string[] = []): Reply => ({ intent, text: reply, actions, memory: mem, chips });
	if (mem0.pending) { if (/^(yes|yep|yeah|confirm|do it|go ahead|ok|okay|sure|affirmative)\b/.test(text)) { const p = mem0.pending; delete mem.pending; return done('confirm', 'Done.', [p.action]); } if (/^(no|nope|cancel|stop|never ?mind|negative)\b/.test(text)) { delete mem.pending; return done('cancel', 'Cancelled.'); } }
	if (!text) return done('empty', `I'm listening, ${name}.`, [], ['What can you do?', 'Status report']);
	const ship = shipMatch(text), loc = findLocation(text), body = findBody(text), dur = parseDuration(text), owned = new Set(ctx.ships.map((s) => s.shipId)), shipName = (id: string) => FLEET.find((f) => f.id === id)?.name ?? id;
	const confirm = (a: Action, prompt: string) => { mem.pending = { action: a, prompt }; return done('confirm_ask', `${prompt} Say yes to confirm.`, [], ['Yes', 'No']); };
	const fl = ctx.flight;
	if (/\b(sos|mayday|emergency|help me|i'?m dying|rescue)\b/.test(text) && !/what can/.test(text)) return done('sos', 'Emergency beacon on. I am broadcasting your position and calling the nearest rescue. Stay with me.', [{ type: 'sos' }]);
	if (/\b(forget (everything|all|me)|wipe (my )?memory|clear memory)\b/.test(text)) { mem.facts = {}; delete mem.lastDest; delete mem.lastShip; return done('forget', 'Everything I remembered about you is gone.', [{ type: 'forget' }]); }
	let m: RegExpExecArray | null;
	if ((m = /remember (?:that )?(?:my )?(.+?) (?:is|are) (.+)/.exec(text))) { mem.facts[m[1]] = m[2]; if (/favou?rite ship/.test(m[1])) { const s = shipMatch(m[2]); if (s) mem.lastShip = s.id; } return done('remember', `Noted: your ${m[1]} is ${m[2]}.`, [{ type: 'remember', key: m[1], value: m[2] }]); }
	if ((m = /call me (.+)/i.exec(raw.trim()))) { mem.facts.callsign = m[1]; return done('remember', `Of course, ${m[1]}.`, [{ type: 'remember', key: 'callsign', value: m[1] }]); }
	if (/\b(what can you do|help|capabilities|skills|what are you)\b/.test(text) && !/hint/.test(text)) return done('help', `I can ${SKILLS.slice(0, 12).map((s) => s.title.toLowerCase()).join(', ')} and ${SKILLS.length - 12} more things. Try: "${pick(SKILLS, mem.turns).example}".`, [{ type: 'openApp', app: 'juno' }], ['Call a ship', 'Take me to the Moon', 'Status report']);
	// ----- ships ------------------------------------------------------------------------------------------------------------------------------
	if (/\b(call|summon|bring|send|fetch)\b.*\b(ship|it|here|home|to)\b|\bcall (the )?[a-z]/.test(text) && (ship || /ship|it\b|here|home/.test(text)) && !/call (crew|elena|\w+)$/.test(text) || /\b(call|summon|bring|fetch) (my |the )?ship\b/.test(text)) {
		const id = ship && owned.has(ship.id) ? ship.id : ship ? '' : mem.lastShip && owned.has(mem.lastShip) ? mem.lastShip : ctx.shipId; if (!id) return done('call_ship', `You don't own the ${ship!.name} yet. Your hangar: ${[...owned].map(shipName).join(', ')}.`, [{ type: 'openApp', app: 'ships' }]);
		const dest = loc ?? (/\b(here|me|my location)\b/.test(text) ? locationById(ctx.here) ?? null : /\b(home|base)\b/.test(text) ? locationById('vault-base') : locationById(ctx.here) ?? null); if (!dest) return done('call_ship', 'Where should it go? Name a station, the base, or say "here".', [], ['To the base', 'To Tycho Station']);
		const st = ctx.ships.find((s) => s.shipId === id)!, q = quoteCall(st, dest, { credits: ctx.credits, here: ctx.here, size: FLEET.find((f) => f.id === id) ? shipSize(id) : 1, urgent: /\b(urgent|asap|fast|now|quick)\b/.test(text) }); mem.lastShip = id;
		if (!q.ok) return done('call_ship', `I can't call the ${shipName(id)}: ${q.reason}`, [], ['Open Ships', 'Refuel it']); return done('call_ship', `Calling the ${shipName(id)} to ${dest.name}. ${q.fee} cr, about ${Math.max(1, Math.round(q.etaS / 60))} min of flight, ${q.waitS} s on your Band.`, [{ type: 'callShip', shipId: id, locId: dest.id, urgent: /\b(urgent|asap|fast|now|quick)\b/.test(text) }, { type: 'openApp', app: 'ships' }]);
	}
	if (/\b(raise|lift|elevator|go up)\b/.test(text) && /\b(raise|lift|elevator|up)\b/.test(text) && !/lift.?off/.test(text)) return done('raise_lift', 'Raising the elevator. Doors opening.', [{ type: 'raiseLift' }]);
	if (/\b(take ?off|lift ?off|launch now|launch the ship|let'?s go|launch$)\b/.test(text) && !ship) return done('launch', 'Clear for take-off. Good flying.', [{ type: 'launch' }]);
	if (/\b(launch|fly|take|choose|select|use|pick|board)\b.*\b(with|in|using)\b/.test(text) || (/\b(launch|choose|select|pick|use) (the )?[a-z]/.test(text) && ship)) { if (ship) { if (!owned.has(ship.id)) return done('select_ship', `You don't own the ${ship.name}.`, [{ type: 'openApp', app: 'ships' }]); mem.lastShip = ship.id; return done('select_ship', `The ${ship.name} is on the elevator. Board it when you are ready.`, [{ type: 'selectShip', shipId: ship.id }], ['Raise the lift', 'Take off']); } }
	if (/\b(undock|depart|leave the (station|dock))\b/.test(text)) return done('undock', 'Undocking. Clamps released.', [{ type: 'undock' }]);
	if (/\b(dock|docking)\b/.test(text) && !/undock/.test(text)) return done('dock', 'Requesting docking clearance.', [{ type: 'dock' }]);
	// ----- autopilot and navigation -----------------------------------------------------------------------------------------------------------
	if (/\b(cancel|stop|disengage|abort|turn off)\b.*\b(autopilot|auto ?fly|course)\b|\bmanual (control|flight)\b/.test(text)) return done('disengage', 'Autopilot off. You have the controls.', [{ type: 'disengage' }]);
	if (/\b(engage|start|activate)\b.*\b(autopilot|auto ?fly)\b|\bautopilot on\b/.test(text)) { const d = mem.lastDest; if (!d && !fl?.dest) return done('engage', 'Tell me where to go first.', [], ['Take me to the Moon', 'Take me to Mars']); return done('engage', 'Engaging. I have the ship.', [{ type: 'engage' }]); }
	if (/\b(warp|time ?warp)\b/.test(text)) { const down = /\b(slower|less|down|decrease|lower|stop)\b/.test(text); return done('warp', down ? 'Reducing warp.' : 'Increasing warp. NAV mode must be on.', [{ type: 'warp', dir: down ? -1 : 1 }]); }
	if (/\b(take me|fly me|go to|fly to|head to|navigate to|set course|set a course|autopilot to|plan a route|plan route|route to|travel to)\b/.test(text) || ((loc || body) && /\b(to|towards?)\b/.test(text) && /\b(fly|go|take|head|navigate)\b/.test(text))) {
		const d = destOf(loc, body); if (!d) return done('autopilot_to', 'Where to? A world, a station or a landing pad.', [], ['The Moon', 'Mars', 'Aegis Ring']); mem.lastDest = d; const label = loc?.name ?? body!; const planOnly = /\b(plan|route)\b/.test(text) && !/take me|fly me/.test(text);
		if (planOnly) return done('plan_route', `Route to ${label} added. Say "engage" when you want me to fly it.`, [{ type: 'setCourse', dest: d }]); return done('autopilot_to', `Course set for ${label}. Engaging the autopilot${fl && fl.fuelPct < 15 ? ', but fuel is low' : ''}.`, [{ type: 'setCourse', dest: d }, { type: 'engage' }]);
	}
	if (/\bnearest (station|dock|port|base)\b|\bwhere can i (dock|refuel)\b/.test(text)) { const here = locationById(ctx.here); const near = LOCATIONS.filter((l) => l.kind !== 'surface' && l.id !== ctx.here).sort((a, b) => Number(b.body === here?.body) - Number(a.body === here?.body))[0]; return done('nearest', `Nearest: ${near.name} at ${near.body}.`, [{ type: 'setCourse', dest: `body:${near.body}` }], ['Take me there']); }
	if (/\b(eta|how long|arrival|when (do|will) we arrive)\b/.test(text)) return done('eta', fl?.etaMin !== undefined && fl.auto ? `About ${Math.round(fl.etaMin)} minutes to ${fl.dest ?? 'the destination'}.` : 'No active course. Give me a destination.', []);
	// ----- ship state ---------------------------------------------------------------------------------------------------------------------------
	if (/\b(status|report|how'?s the ship|systems)\b/.test(text) && !/message/.test(text)) { if (!fl) { const s = ctx.ships.find((x) => x.shipId === ctx.shipId); return done('status', `${shipName(ctx.shipId)} is ${s ? `${s.status} at ${locationById(s.at)?.name ?? s.at}, fuel ${s.fuelPct}%, hull ${s.hullPct}%` : 'ready'}. Credits ${fmt(ctx.credits)}.`, [], ['Refuel', 'Call a ship']); } return done('status', `${fl.ref}, altitude ${fmt(fl.altKm)} km, speed ${fmt(fl.speedKms)} km/s. Fuel ${Math.round(fl.fuelPct)}%, hull ${Math.round(fl.hullPct)}%. ${fl.auto ? 'Autopilot active.' : 'Manual control.'}`); }
	if (/\bfuel\b/.test(text) && !/refuel/.test(text)) { const f = fl?.fuelPct ?? ctx.ships.find((s) => s.shipId === ctx.shipId)?.fuelPct ?? 100; return done('fuel', `Fuel is at ${Math.round(f)} percent${f < 20 ? '. That is low. Consider refuelling' : ''}.`, [], f < 50 ? ['Refuel the ship'] : []); }
	if (/\b(hull|damage|damaged|integrity)\b/.test(text)) { const h = fl?.hullPct ?? ctx.ships.find((s) => s.shipId === ctx.shipId)?.hullPct ?? 100; return done('hull', `Hull integrity ${Math.round(h)} percent${h < 60 ? '. I recommend repairs' : ''}.`, [], h < 90 ? ['Repair the ship'] : []); }
	if (/\b(refuel|top up|fill (it )?up)\b/.test(text) && !/remind/.test(text)) return confirm({ type: 'refuel' }, 'Refuelling costs credits at this location.');
	if (/\brepair\b/.test(text)) return confirm({ type: 'repair' }, 'Repairs cost credits by damage.');
	if (/\b(cargo|carrying|hold)\b/.test(text)) return done('cargo', 'Opening your cargo manifest.', [{ type: 'openApp', app: 'cargo' }]);
	if (/\b(credits|money|balance|how rich|wallet|funds)\b/.test(text)) return done('credits', `You have ${fmt(ctx.credits)} credits.`, [{ type: 'openApp', app: 'wallet' }]);
	// ----- work and money -----------------------------------------------------------------------------------------------------------------------
	if (/\baccept\b.*\b(contract|job|mission)\b/.test(text)) return confirm({ type: 'acceptContract' }, ctx.contractsOpen ? `${ctx.contractsOpen} contracts are open. I will take the best match.` : 'No contracts are open right now.');
	if (/\b(contracts?|jobs?|missions?)\b/.test(text)) return done('contracts', `${ctx.contractsActive} active, ${ctx.contractsOpen} open.`, [{ type: 'openApp', app: 'jobs' }]);
	if (/\b(price|prices|market|sell|buy|trade)\b/.test(text) && !/^note\b|\bnote (down|that)/.test(text)) return done('market', `Opening the market${loc ? ` for ${loc.name}` : ''}.`, [{ type: 'openApp', app: 'market' }]);
	// ----- the Band tools -----------------------------------------------------------------------------------------------------------------------
	if (/\b(remind me|reminder)\b/.test(text)) { const t = /remind me (?:to |about )?(.+?)(?: (?:in|at) .*)?$/.exec(text)?.[1] ?? 'something'; const s = dur ?? 600; return done('reminder', `I'll remind you to ${t} in ${humanDur(s)}.`, [{ type: 'timer', secs: s, label: `Reminder: ${t}` }]); }
	if (/\b(timer|countdown|stopwatch)\b/.test(text) || (/\b(set|start)\b/.test(text) && dur && !/alarm|wake/.test(text))) { if (!dur) return done('timer', 'For how long?', [], ['5 minutes', '10 minutes', '1 hour']); return done('timer', `Timer set for ${humanDur(dur)}.`, [{ type: 'timer', secs: dur, label: 'Timer' }]); }
	if (/\b(alarm|wake me)\b/.test(text)) { const c = parseClock(text); if (!c) return done('alarm', 'What time?', [], ['6:30', '7:00', '8:00']); return done('alarm', `Alarm set for ${String(c[0]).padStart(2, '0')}:${String(c[1]).padStart(2, '0')}.`, [{ type: 'alarm', hour: c[0], minute: c[1], label: 'Alarm' }]); }
	if ((m = /^(?:take a )?note[: ]+(.+)|\bnote (?:down|that)[: ]*(.+)|\bwrite (?:down|this)[: ]*(.+)/.exec(text))) { const t = (m[1] ?? m[2] ?? m[3]).trim(); return done('note_add', `Saved: "${t}".`, [{ type: 'note', text: t }]); }
	if (/\b(read|show|open) (my )?notes\b/.test(text)) return done('note_read', 'Opening your notes.', [{ type: 'openApp', app: 'notes' }]);
	if ((m = /\b(?:add|schedule|create)\b.*\b(?:event|meeting|appointment)\b[: ]*(.+)/.exec(text))) return done('event', `Added to your calendar: ${m[1]}.`, [{ type: 'event', title: m[1], when: '' }]);
	if ((m = /\b(?:message|text|tell|send (?:a )?message to)\s+(\w+)[: ,]+(.+)/.exec(text)) && ctx.contacts.some((c) => c.toLowerCase().startsWith(m![1]))) { const who = ctx.contacts.find((c) => c.toLowerCase().startsWith(m![1]))!; return done('message', `Message sent to ${who}.`, [{ type: 'message', to: who, text: m[2] }]); }
	if ((m = /\bcall (\w+)\b/.exec(text)) && ctx.contacts.some((c) => c.toLowerCase().startsWith(m![1]))) { const who = ctx.contacts.find((c) => c.toLowerCase().startsWith(m![1]))!; return done('call_crew', `Calling ${who}.`, [{ type: 'call', who }]); }
	if (/\b(play|put on|music|song|radio)\b/.test(text)) return done('music', `Playing ${/calm|chill|relax/.test(text) ? 'something calm' : /energetic|upbeat|workout/.test(text) ? 'something upbeat' : 'your mix'}.`, [{ type: 'music', query: text.replace(/^(play|put on)\s*/, '') }]);
	if (/\b(photo|picture|screenshot|selfie|snap)\b/.test(text)) return done('photo', 'Smile. Photo taken.', [{ type: 'photo' }]);
	if (/\b(weather|space weather|solar|radiation|storm)\b/.test(text)) return done('weather', `${ctx.mode === 'earth' || ctx.here === 'vault-base' ? 'Clear skies, light wind.' : 'Quiet solar conditions. Radiation is nominal.'} I will warn you if that changes.`);
	if ((m = /convert (-?\d+(?:\.\d+)?)\s*([a-z/]+) (?:to|into|in) ([a-z/]+)/.exec(text)) || (m = /(-?\d+(?:\.\d+)?)\s*([a-z/]+) (?:to|in|into) ([a-z/]+)/.exec(text))) { const r = convert(parseFloat(m[1]), m[2], m[3]); if (r !== null) return done('convert', `${m[1]} ${m[2]} is ${fmt(r)} ${m[3]}.`); }
	if (/\b(what time|the time|what'?s the date|what day|today'?s date|date today)\b/.test(text)) return done('time', `It is ${ctx.now.toISOString().slice(11, 16)} UTC on ${ctx.now.toISOString().slice(0, 10)}.`);
	if (/\b(what is|what's|calculate|compute|how much is)\b/.test(text) || /\d\s*[-+*/^x]\s*\d|\btimes\b|\bplus\b|\bsquare root\b/.test(text)) { const expr = text.replace(/^(what is|what's|calculate|compute|how much is)\s*/, ''); const v = calc(expr); if (v !== null) return done('calc', `${expr.replace(/\?$/, '')} = ${fmt(v)}`); }
	if (/\b(explain|what is|what's|what are|define|meaning of)\b/.test(text)) { for (const k of Object.keys(GLOSSARY)) if (text.includes(k)) return done('explain', GLOSSARY[k]); }
	if (/\b(hint|tip|advice)\b/.test(text)) return done('hint', pick(HINTS, mem.turns));
	if (/\b(brief me|briefing|summary|what'?s (up|new)|catch me up|daily)\b/.test(text)) return done('briefing', briefing(ctx), [], ['Show contracts', 'Status report']);
	if ((m = /\b(brightness|volume|text size|contrast|reduced motion|do not disturb|dnd|dark mode|high contrast)\b/.exec(text))) { const up = /\b(up|higher|more|increase|louder|brighter|bigger|on)\b/.test(text), key = m[1]; return done('settings', `${key[0].toUpperCase()}${key.slice(1)} ${up ? 'increased' : /\b(off|down|lower|less|quieter|dimmer|smaller)\b/.test(text) ? 'reduced' : 'updated'}.`, [{ type: 'setting', key, value: up ? 1 : /\b(off|down|lower|less|quieter|dimmer|smaller)\b/.test(text) ? -1 : 0 }]); }
	if ((m = /\b(open|launch|show|go to|start)\s+(?:the\s+)?([a-z ]+?)(?: app)?$/.exec(text)) && appFor(m[2])) return done('open_app', `Opening ${appFor(m[2])}.`, [{ type: 'openApp', app: appFor(m[2])! }]);
	if (/\b(joke|funny|make me laugh)\b/.test(text)) return done('smalltalk', pick(JOKES, mem.turns));
	if (/^(hi|hello|hey|good (morning|evening|afternoon)|yo)\b/.test(text)) return done('smalltalk', `${greeting(ctx.now)}, ${name}. ${ctx.unread ? `You have ${ctx.unread} unread messages. ` : ''}What shall we do?`, [], ['Brief me', 'Status report']);
	if (/\b(thanks|thank you|cheers|good job|well done)\b/.test(text)) return done('smalltalk', pick(['My pleasure.', 'Any time.', 'Happy to help.'], mem.turns));
	if (/\b(who are you|your name)\b/.test(text)) return done('smalltalk', 'I am Juno, your copilot, navigator and autopilot. I live on your Band.');
	if (/\bhow are you\b/.test(text)) return done('smalltalk', 'Systems nominal and spirits high.');
	return done('unknown', `I didn't catch that, ${name}. Try: "${pick(SKILLS, mem.turns + text.length).example}".`, [], ['What can you do?']);
}
const APPS: [RegExp, string][] = [[/^(map|navigation|nav|star map)$/, 'map'], [/^(ships?|fleet|hangar)$/, 'ships'], [/^(messages?|texts?|chat)$/, 'messages'], [/^(contacts?|people)$/, 'contacts'], [/^(notes?|notepad)$/, 'notes'], [/^(calendar|agenda)$/, 'calendar'], [/^(clock|alarms?|timers?)$/, 'clock'], [/^(calculator|calc)$/, 'calculator'], [/^(wallet|bank|money)$/, 'wallet'], [/^(music|player)$/, 'music'], [/^(camera|photos?)$/, 'camera'], [/^(gallery|pictures)$/, 'gallery'], [/^(settings|options)$/, 'settings'], [/^(jobs|contracts)$/, 'jobs'], [/^(market|trade)$/, 'market'], [/^(codex|encyclop[a-z]*)$/, 'codex'], [/^(health|vitals)$/, 'health'], [/^(files|documents)$/, 'files'], [/^(news|headlines)$/, 'news'], [/^(radio)$/, 'radio'], [/^(mail|email|inbox)$/, 'mail'], [/^(juno|assistant|ai)$/, 'juno'], [/^(weather)$/, 'weather'], [/^(translator)$/, 'translator'], [/^(scanner)$/, 'scanner'], [/^(flashlight|torch)$/, 'flashlight']];
const appFor = (s: string) => APPS.find(([r]) => r.test(s.trim()))?.[1] ?? null;
export const humanDur = (s: number) => (s >= 3600 ? `${Math.round((s / 3600) * 10) / 10} hours` : s >= 60 ? `${Math.round(s / 60)} minutes` : `${s} seconds`);
const greeting = (d: Date) => { const h = d.getUTCHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; };
const shipSize = (id: string) => { const r = FLEET.find((f) => f.id === id); return r ? Math.max(0, Math.min(4, r.tier > 4 ? 4 : r.tier)) : 1; };
export function briefing(c: AsstCtx): string { const s = c.ships.find((x) => x.shipId === c.shipId); const parts = [`${greeting(c.now)}, ${c.callsign}.`, `${fmt(c.credits)} credits.`, `${c.contractsActive} active and ${c.contractsOpen} open contracts.`]; if (c.unread) parts.push(`${c.unread} unread messages.`); if (s && s.fuelPct < 30) parts.push(`${shipName2(c.shipId)} fuel is low.`); if (s && s.hullPct < 70) parts.push('The hull needs repairs.'); return parts.join(' '); }
const shipName2 = (id: string) => FLEET.find((f) => f.id === id)?.name ?? id;
export interface Tip { id: string; text: string; severity: 'info' | 'warn' | 'urgent'; chip?: string }
/** Proactive suggestions from the current situation (the Band shows at most one at a time and respects do-not-disturb). */
export function suggest(c: AsstCtx): Tip[] {
	const t: Tip[] = []; const fl = c.flight, s = c.ships.find((x) => x.shipId === c.shipId);
	if (fl && fl.fuelPct < 10) t.push({ id: 'fuel-crit', text: 'Fuel is critical. Find a station now.', severity: 'urgent', chip: 'Nearest station' }); else if ((fl?.fuelPct ?? s?.fuelPct ?? 100) < 25) t.push({ id: 'fuel-low', text: 'Fuel is getting low.', severity: 'warn', chip: 'Refuel the ship' });
	if ((fl?.hullPct ?? s?.hullPct ?? 100) < 50) t.push({ id: 'hull', text: 'Hull damage is serious. Repairs recommended.', severity: 'warn', chip: 'Repair the ship' });
	if (c.unread > 0) t.push({ id: 'unread', text: `${c.unread} unread message${c.unread > 1 ? 's' : ''}.`, severity: 'info', chip: 'Open messages' }); if (c.contractsActive === 0 && c.contractsOpen > 0) t.push({ id: 'jobs', text: 'Contracts are waiting for you.', severity: 'info', chip: 'Show contracts' });
	if (fl && !fl.auto && fl.ref === 'Interplanetary') t.push({ id: 'long', text: 'Long cruise ahead. Want me to take the controls?', severity: 'info', chip: 'Engage autopilot' }); return t;
}
