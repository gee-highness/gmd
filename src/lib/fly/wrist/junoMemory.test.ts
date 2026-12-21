import { describe, expect, it } from 'vitest';
import { crashed, docked, fromJSON, landed, newMem, toJSON, warn, type Snap } from './junoMemory';

const snap = (o: Partial<Snap> = {}): Snap => ({ t: 100, fuel: 0.8, hull: 1, agl: 1e6, down: 0, drift: 0, speed: 0, landed: false, gearDown: true, inAtmosphere: false, overheated: false, ...o });
describe('Juno memory and warnings', () => {
	it('is quiet when all is well, warns once about fuel and again after refuelling', () => {
		const m = newMem(); expect(warn(m, snap())).toBeNull(); expect(warn(m, snap({ fuel: 0.05 }))).toMatch(/Fuel/); expect(warn(m, snap({ fuel: 0.05 }))).toBeNull(); warn(m, snap({ fuel: 0.9 })); expect(warn(m, snap({ fuel: 0.05 }))).toMatch(/Fuel/);
	});
	it('warns about a fast descent, rate-limited', () => { const m = newMem(); expect(warn(m, snap({ agl: 100, down: 30 }))).toMatch(/Pull up/); expect(warn(m, snap({ t: 105, agl: 100, down: 30 }))).toBeNull(); expect(warn(m, snap({ t: 130, agl: 100, down: 30 }))).toMatch(/Pull up/); });
	it('remembers landings and comments on them', () => {
		const m = newMem(); expect(landed(m, 'Zurich', 1)).toMatch(/First touchdown/); expect(landed(m, 'Oslo', 1)).toMatch(/New place/); expect(landed(m, 'Oslo', 6)).toMatch(/hard landing/); expect(m.hardLandings).toBe(1);
		expect(crashed(m)).toMatch(/hurt/); expect(docked(m)).toMatch(/First dock/);
	});
	it('survives a round trip through storage and bad data', () => { const m = newMem(); landed(m, 'Zurich', 1); expect(fromJSON(toJSON(m)).landings.Zurich).toBe(1); expect(fromJSON('{bad').landings).toEqual({}); expect(fromJSON(null).crashes).toBe(0); });
});
