import { describe, expect, it } from 'vitest';
import { HAS_READOUT, readout, type Tele } from './telemetry';
import { WIDGETS } from './layout';
const T: Tele = { ref: 'Earth', alt: 800e3, speed: 7600, vspeed: 0, fuel: 0.5, dv: 3000, throttle: 0.25, gforce: 1, warp: 1, hull: 1, shield: 1, heat: 0.2, overheated: false, power: [2, 2, 2], cabinKpa: 101, cargoSecured: true, cargoLoose: 0, date: '2185-01-01 00:00', mode: 'SCM', spool: 0, contacts: [] };
describe('hud telemetry', () => {
	it('every readout id is a real widget', () => { for (const id of HAS_READOUT) expect(WIDGETS.some((w) => w.id === id)).toBe(true); });
	it('every readout id returns something for a rich state', () => {
		const rich = { ...T, threat: { name: 'Sat', tca: 30, miss: 100 }, target: { name: 'Aegis', dist: 6000 }, objective: 'Deliver', route: ['Earth', 'Moon'], subtitle: 'Tower: cleared', alerts: ['X'], credits: 1200, contacts: [{ name: 'Hush', dist: 4000, hostile: false, hull: 1, sel: true }] };
		for (const id of HAS_READOUT) expect(readout(id, rich), id).not.toBeNull();
	});
	it('formats speed and height', () => { expect(readout('speed', T)!.value).toBe('7600.0 m/s'); expect(readout('altitude', T)!.value).toBe('800.0 km'); });
	it('tones escalate with danger', () => { expect(readout('hull', { ...T, hull: 0.2 })!.tone).toBe('crit'); expect(readout('hull', { ...T, hull: 0.4 })!.tone).toBe('warn'); expect(readout('fuel', { ...T, fuel: 0.05 })!.tone).toBe('crit'); expect(readout('heat', { ...T, heat: 1.1, overheated: true })!.tone).toBe('crit'); });
	it('quiet widgets return null', () => { expect(readout('threat', T)).toBeNull(); expect(readout('alerts', T)).toBeNull(); expect(readout('target', T)).toBeNull(); });
	it('alerts collect hull, heat, fuel', () => { const a = readout('alerts', { ...T, hull: 0.1, lowFuel: true, overheated: true })!; expect([a.value, ...(a.rows ?? [])].sort()).toEqual(['HULL CRITICAL', 'LOW FUEL', 'OVERHEATING']); });
	it('unknown ids are null', () => { expect(readout('nope', T)).toBeNull(); });
});
