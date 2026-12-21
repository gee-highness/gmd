import { describe, expect, it } from 'vitest';
import { SKILLS, ask, briefing, calc, convert, newMemory, parseClock, parseDuration, suggest, type Action, type AsstCtx } from './assistant';

const ctx = (o: Partial<AsstCtx> = {}): AsstCtx => ({ callsign: 'Gee', credits: 12_345, mode: 'base', here: 'vault-base', shipId: 'kestrel', ships: [{ shipId: 'kestrel', at: 'vault-base', status: 'parked', fuelPct: 80, hullPct: 95 }, { shipId: 'skiff', at: 'tycho-station', status: 'parked', fuelPct: 90, hullPct: 100 }, { shipId: 'wayfarer', at: 'aegis-ring', status: 'parked', fuelPct: 70, hullPct: 100 }], contacts: ['Elena', 'Kofi', 'Mei'], unread: 2, now: new Date('2185-03-04T09:30:00Z'), contractsOpen: 3, contractsActive: 0, ...o });
const types = (r: { actions: Action[] }) => r.actions.map((a) => a.type);
const run = (t: string, c = ctx(), m = newMemory()) => ask(t, c, m);

describe('Wren parsing helpers', () => {
	it('durations and clock times', () => { expect(parseDuration('set a timer for 10 minutes')).toBe(600); expect(parseDuration('1h30m')).toBe(5400); expect(parseDuration('an hour')).toBe(3600); expect(parseDuration('90 seconds')).toBe(90); expect(parseDuration('half an hour')).toBe(1800); expect(parseDuration('hello')).toBeNull(); expect(parseClock('wake me at 7:30')).toEqual([7, 30]); expect(parseClock('alarm 7pm')).toEqual([19, 0]); expect(parseClock('at 12am')).toEqual([0, 0]); expect(parseClock('alarm at 25:00')).toBeNull(); });
	it('unit conversion', () => { expect(convert(1, 'km', 'm')).toBe(1000); expect(convert(5, 'km', 'miles')).toBeCloseTo(3.107, 2); expect(convert(100, 'c', 'f')).toBe(212); expect(convert(0, 'c', 'k')).toBeCloseTo(273.15); expect(convert(1, 'kg', 'm')).toBeNull(); expect(convert(36, 'km/h', 'm/s')).toBeCloseTo(10); });
	it('calculator is safe and correct', () => { expect(calc('12 times 7')).toBe(84); expect(calc('2 + 3 * 4')).toBe(14); expect(calc('(2 + 3) * 4')).toBe(20); expect(calc('2 ^ 10')).toBe(1024); expect(calc('square root of 144')).toBe(12); expect(calc('10 / 4')).toBe(2.5); expect(calc('1 / 0')).toBeNull(); expect(calc('process.exit()')).toBeNull(); expect(calc('2 +')).toBeNull(); expect(calc('')).toBeNull(); });
});

describe('Wren skills', () => {
	it('has 40+ skills, each with an example that Wren understands', () => {
		expect(SKILLS.length).toBeGreaterThanOrEqual(40); expect(new Set(SKILLS.map((s) => s.id)).size).toBe(SKILLS.length);
		for (const s of SKILLS) { const r = run(s.example); expect(r.intent, `${s.id}: "${s.example}"`).not.toBe('unknown'); expect(r.text.length).toBeGreaterThan(2); }
	});
	it('calls a ship to a place with fee and action', () => { const r = run('Call the Wayfarer to Tycho Station'); expect(r.intent).toBe('call_ship'); expect(r.actions[0]).toEqual({ type: 'callShip', shipId: 'wayfarer', locId: 'tycho-station', urgent: false }); expect(r.text).toMatch(/cr/); });
	it('"bring my ship here" uses where you are; urgent doubles intent', () => { const r = run('bring the skiff here urgently asap', ctx({ here: 'vault-base' })); expect(r.actions[0]).toMatchObject({ type: 'callShip', shipId: 'skiff', locId: 'vault-base', urgent: true }); });
	it('explains why a call is refused (no signal, not owned, no money)', () => { expect(run('call the skiff to europa relay').text).toMatch(/coverage/); expect(run('call the Meridian to the base').text).toMatch(/don't own/); expect(run('call the skiff to the base', ctx({ credits: 3 })).text).toMatch(/cr/); });
	it('chooses a ship to launch, raises the lift, takes off', () => { expect(types(run('Launch with the Skiff'))).toEqual(['selectShip']); expect(run('raise the lift').actions[0].type).toBe('raiseLift'); expect(run('take off').actions[0].type).toBe('launch'); });
	it('autopilot: take me to the Moon sets the course and engages; plan only sets the course', () => {
		expect(run('take me to the Moon').actions).toEqual([{ type: 'setCourse', dest: 'body:Moon' }, { type: 'engage' }]); expect(run('fly me to tycho pad').actions[0]).toEqual({ type: 'setCourse', dest: 'site:moon-tycho' }); expect(types(run('plan a route to Mars'))).toEqual(['setCourse']);
		expect(run('cancel autopilot').actions[0].type).toBe('disengage'); expect(run('engage autopilot', ctx(), { ...newMemory(), lastDest: 'body:Moon' }).actions[0].type).toBe('engage'); expect(run('engage autopilot').text).toMatch(/where/i);
	});
	it('reports status, fuel, hull, credits from flight or fleet data', () => {
		const fl = { fuelPct: 42, hullPct: 88, altKm: 400, speedKms: 7.6, ref: 'Earth', auto: true, dest: 'Moon', etaMin: 130 }; expect(run('status report', ctx({ flight: fl })).text).toMatch(/Fuel 42%/); expect(run('how much fuel', ctx({ flight: fl })).text).toContain('42'); expect(run('what is our eta', ctx({ flight: fl })).text).toContain('130'); expect(run('how is the hull').text).toContain('95'); expect(run('how many credits do I have').text).toContain('12,345');
	});
	it('timers, alarms, reminders, notes, messages, calls', () => {
		expect(run('set a timer for 10 minutes').actions[0]).toEqual({ type: 'timer', secs: 600, label: 'Timer' }); expect(run('wake me at 7:30').actions[0]).toMatchObject({ type: 'alarm', hour: 7, minute: 30 }); expect(run('remind me to refuel in 2 hours').actions[0]).toMatchObject({ type: 'timer', secs: 7200 });
		expect(run('Note: buy spare coolant').actions[0]).toEqual({ type: 'note', text: 'buy spare coolant' }); expect(run('message Elena: running late').actions[0]).toEqual({ type: 'message', to: 'Elena', text: 'running late' }); expect(run('call Kofi').actions[0]).toEqual({ type: 'call', who: 'Kofi' });
		expect(run('set a timer').text).toMatch(/how long/i);
	});
	it('confirms costly actions and obeys yes/no', () => { const a = run('refuel the ship'); expect(a.actions).toEqual([]); expect(a.memory.pending?.action.type).toBe('refuel'); expect(run('yes', ctx(), a.memory).actions[0].type).toBe('refuel'); const n = run('no', ctx(), a.memory); expect(n.actions).toEqual([]); expect(n.memory.pending).toBeUndefined(); });
	it('SOS is immediate; memory remembers and forgets', () => {
		expect(run('SOS').actions[0].type).toBe('sos'); const m = run('remember that my favourite ship is the Skiff'); expect(m.memory.facts['favourite ship']).toBe('the skiff'); expect(m.memory.lastShip).toBe('skiff'); expect(run('call me Captain', ctx(), m.memory).memory.facts.callsign).toBe('Captain'); expect(run('forget everything', ctx(), m.memory).memory.facts).toEqual({});
	});
	it('answers units, maths, time, glossary, jokes, hints, briefing, settings, apps', () => {
		expect(run('convert 5 km to miles').text).toMatch(/3\.107/); expect(run('what is 12 times 7?').text).toContain('84'); expect(run('what time is it').text).toContain('09:30'); expect(run('what is delta-v?').text).toMatch(/velocity/); expect(run('tell me a joke').text.length).toBeGreaterThan(10);
		expect(run('briefing').text).toContain('12,345'); expect(run('turn the brightness up').actions[0]).toEqual({ type: 'setting', key: 'brightness', value: 1 }); expect(run('open the map').actions[0]).toEqual({ type: 'openApp', app: 'map' }); expect(run('open notes').actions[0]).toEqual({ type: 'openApp', app: 'notes' });
	});
	it('handles empty, gibberish and greeting without crashing', () => { expect(run('').intent).toBe('empty'); expect(run('asdf qwer zxcv').intent).toBe('unknown'); expect(run('hello').text).toContain('Gee'); expect(run('hello').text).toContain('2 unread'); });
	it('never evaluates code, and survives hostile input', () => { for (const t of ['calc process.exit(1)', '"; drop table', '<script>alert(1)</script>', 'a'.repeat(5000), '🚀🚀🚀', 'convert NaN km to m']) expect(() => run(t)).not.toThrow(); });
});

describe('Wren proactive tips', () => {
	it('warns about fuel, hull, unread, idle contracts, and stays quiet when all is well', () => {
		expect(suggest(ctx({ flight: { fuelPct: 5, hullPct: 100, altKm: 1, speedKms: 1, ref: 'Moon', auto: false } })).some((t) => t.id === 'fuel-crit')).toBe(true); expect(suggest(ctx({ ships: [{ shipId: 'kestrel', at: 'vault-base', status: 'parked', fuelPct: 20, hullPct: 40 }] })).map((t) => t.id)).toEqual(expect.arrayContaining(['fuel-low', 'hull']));
		expect(suggest(ctx()).map((t) => t.id)).toEqual(['unread', 'jobs']); expect(suggest(ctx({ unread: 0, contractsOpen: 0 }))).toEqual([]);
	});
	it('briefing mentions money, contracts and low fuel', () => { const b = briefing(ctx({ ships: [{ shipId: 'kestrel', at: 'vault-base', status: 'parked', fuelPct: 10, hullPct: 50 }] })); expect(b).toMatch(/credits/); expect(b).toMatch(/fuel is low/); expect(b).toMatch(/repairs/); });
});
