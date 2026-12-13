import { describe, expect, it } from 'vitest';
import { LOCATIONS, advanceCall, cancelCall, distanceKm, finishCall, findLocation, locationById, quoteCall, startCall, type ShipState } from './callship';

const ship = (o: Partial<ShipState> = {}): ShipState => ({ shipId: 'kestrel', at: 'vault-base', status: 'parked', fuelPct: 100, hullPct: 100, ...o });
const ctx = (o = {}) => ({ credits: 1_000_000_000, here: 'tycho-station', size: 1, ...o });

describe('call ship', () => {
	it('locations are unique and findable by name or alias', () => {
		expect(new Set(LOCATIONS.map((l) => l.id)).size).toBe(LOCATIONS.length); expect(findLocation('call it to tycho station please')?.id).toBe('tycho-station'); expect(findLocation('bring it home')?.id).toBe('vault-base'); expect(findLocation('nowhere')).toBeNull();
	});
	it('distance is symmetric and Earth-Moon is 384,400 km', () => { expect(distanceKm('Earth', 'Moon')).toBe(384_400); expect(distanceKm('Moon', 'Earth')).toBe(384_400); expect(distanceKm('Earth', 'Mars')).toBeCloseTo(distanceKm('Mars', 'Earth'), 3); expect(distanceKm('Mars', 'Titan')).toBeGreaterThan(distanceKm('Earth', 'Mars')); });
	it('a normal call is quoted with fee, eta and fuel', () => { const q = quoteCall(ship(), locationById('tycho-station')!, ctx()); expect(q.ok).toBe(true); expect(q.fee).toBeGreaterThan(0); expect(q.etaS).toBeGreaterThan(0); expect(q.waitS).toBeGreaterThanOrEqual(8); expect(q.waitS).toBeLessThanOrEqual(120); });
	it('farther is dearer and slower; bigger ships cost more and take longer; urgent costs double but is faster', () => {
		const near = quoteCall(ship(), locationById('tycho-station')!, ctx()), far = quoteCall(ship(), locationById('ares-dock')!, ctx()); expect(far.fee).toBeGreaterThan(near.fee); expect(far.etaS).toBeGreaterThan(near.etaS);
		const big = quoteCall(ship(), locationById('aegis-ring')!, ctx({ size: 4 })), small = quoteCall(ship({ at: 'tycho-station' }), locationById('aegis-ring')!, ctx({ size: 1 })), big2 = quoteCall(ship({ at: 'tycho-station' }), locationById('aegis-ring')!, ctx({ size: 4 })); void big; expect(big2.fee).toBeGreaterThan(small.fee); expect(big2.etaS).toBeGreaterThan(small.etaS);
		const slow = quoteCall(ship(), locationById('ares-dock')!, ctx()), fast = quoteCall(ship(), locationById('ares-dock')!, ctx({ urgent: true })); expect(fast.fee).toBe(slow.fee * 2); expect(fast.etaS).toBeLessThan(slow.etaS);
	});
	it('refuses with a clear reason: no signal, too big, here already, flying, transit, destroyed, impounded, low fuel, low hull, poor', () => {
		const d = locationById('tycho-station')!; const why = (s: ShipState, dest = d, c = ctx()) => quoteCall(s, dest, c).reason ?? '';
		expect(why(ship(), locationById('europa-relay')!)).toMatch(/coverage/); expect(why(ship(), locationById('leo-sat-7')!, ctx({ size: 3 }))).toMatch(/cannot host/); expect(why(ship({ at: 'tycho-station' }))).toMatch(/already here/);
		expect(why(ship({ status: 'flying' }))).toMatch(/flying/); expect(why(ship({ status: 'transit' }))).toMatch(/on its way/); expect(why(ship({ status: 'destroyed' }))).toMatch(/destroyed/); expect(why(ship({ status: 'impounded' }))).toMatch(/impounded/);
		expect(why(ship({ fuelPct: 0.5 }))).toMatch(/fuel/); expect(why(ship({ hullPct: 10 }))).toMatch(/Hull/); expect(why(ship(), d, ctx({ credits: 5 }))).toMatch(/cr/);
	});
	it('the call goes through its phases in order, logs each, and finishes parked at the destination with fuel spent', () => {
		const s = ship(), d = locationById('tycho-station')!; const c0 = startCall(s, 'Kestrel', d, ctx()); if ('error' in c0) throw new Error(c0.error); let c = c0; const seen: string[] = [c.phase];
		for (let i = 0; i < 400 && c.phase !== 'done'; i++) { c = advanceCall(c, 0.5, 'Kestrel'); if (seen[seen.length - 1] !== c.phase) seen.push(c.phase); }
		expect(seen).toEqual(['requested', 'departing', 'transit', 'arriving', 'docking', 'done']); expect(c.log.length).toBe(6); expect(c.log[5]).toContain('ready at Tycho Station');
		const after = finishCall([s], c)[0]; expect(after.at).toBe('tycho-station'); expect(after.status).toBe('parked'); expect(after.fuelPct).toBeLessThan(100); expect(advanceCall(c, 5, 'Kestrel')).toBe(c);
	});
	it('cancel refunds half and stops the call; finish ignores unfinished calls', () => {
		const c = startCall(ship(), 'Kestrel', locationById('ares-dock')!, ctx()); if ('error' in c) throw new Error(c.error); const { call, refund } = cancelCall(advanceCall(c, 3, 'Kestrel')); expect(call.phase).toBe('cancelled'); expect(refund).toBe(Math.floor(c.quote.fee / 2)); expect(finishCall([ship()], call)[0].at).toBe('vault-base');
	});
	it('calls to the base end on the elevator', () => { const c = startCall(ship({ at: 'tycho-station' }), 'Kestrel', locationById('vault-base')!, ctx()); if ('error' in c) throw new Error(c.error); let x = c; for (let i = 0; i < 400; i++) x = advanceCall(x, 1, 'Kestrel'); expect(x.log.join(' ')).toContain('rising on the elevator'); });
});
