import { describe, expect, it } from 'vitest';
import { PADS, ZONE_M, call, hangar, newTower, watch } from './control';
import { accept, offers, progress } from './jobs';
import { BAND, newDrill, stepDrill } from './mining';
import { LOSE_M, escape, fineFor, patrolsFor, payFine } from './law';
import { ACCEL, fooledBy, launch, stepMissile, type Missile } from '../sim/missiles';

describe('traffic control', () => {
	it('clears you, at once or after a wait, then welcomes you down and opens the hangar', () => {
		for (const place of ['moon-tycho', 'mars-gale', 'aegis-ring', 'titan-kraken']) {
			let t = newTower(place, place, 1000), now = 1000;
			t = call(t, now, 1).tower;
			while (t.phase === 'queued' && now < 1100) t = watch(t, ++now, { range: 900, landed: false }).tower;
			expect(t.phase, place).toBe('cleared'); expect(t.pad).toBeGreaterThanOrEqual(1); expect(t.pad).toBeLessThanOrEqual(PADS);
			const down = watch(t, now, { range: 40, landed: true });
			expect(down.tower.phase).toBe('down'); expect(down.offence).toBeUndefined();
			t = hangar(down.tower).tower; expect(t.phase).toBe('hangared');
			expect(watch(t, now, { range: 40, landed: false }).tower.phase).toBe('idle');
		}
	});
	it('fines a landing nobody asked for, but not one far from the pads', () => {
		const t = newTower('moon-tycho', 'Tycho', 50);
		expect(watch(t, 50, { range: 100, landed: true }).offence).toBe(true);
		expect(watch(t, 50, { range: ZONE_M + 1, landed: true }).offence).toBeUndefined();
	});
});

describe('contracts', () => {
	it('offers the same work to everyone, and less of it to the wanted', () => {
		expect(offers('moon-tycho', 4, 0, 0)).toEqual(offers('moon-tycho', 4, 0, 0));
		expect(offers('moon-tycho', 4, 0, 0).map((j) => j.kind).sort()).toEqual(['bounty', 'delivery', 'delivery', 'mining', 'mining', 'salvage']);
		expect(offers('moon-tycho', 4, 0, 3).some((j) => j.kind === 'bounty' || j.kind === 'salvage')).toBe(false);
	});
	it('pays a delivery only when the crates are aboard and it lands at the right place', () => {
		const job = offers('moon-tycho', 4, 0, 0).find((j) => j.kind === 'delivery')!;
		let jobs = accept([], job).jobs;
		expect(progress(jobs, { type: 'landed', site: job.site! }).paid).toEqual([]);
		for (let i = 0; i < job.loading!; i++) jobs = progress(jobs, { type: 'load' }).jobs;
		expect(progress(jobs, { type: 'landed', site: 'nowhere' }).paid).toEqual([]);
		expect(progress(jobs, { type: 'landed', site: job.site! }).paid).toHaveLength(1);
		expect(accept(jobs, job).error).toBe('Already accepted');
	});
});

describe('mining beam', () => {
	it('breaks ore off when the heat is held in the band', () => {
		let d = newDrill(200);
		for (let i = 0; i < 1200 && d.rockKg > 0; i++) d = stepDrill(d, d.heat < (BAND.low + BAND.high) / 2 ? 1 : 0.4, 0.05).drill;
		expect(d.oreKg).toBeGreaterThan(150); expect(d.lockout).toBe(0);
	});
	it('shuts down if you just hold it flat out', () => {
		let d = newDrill(), tripped = false;
		for (let i = 0; i < 100; i++) { const r = stepDrill(d, 1, 0.05); d = r.drill; tripped ||= r.overheated; }
		expect(tripped).toBe(true); expect(d.oreKg).toBeLessThan(30);
	});
});

describe('the law', () => {
	it('takes a fine or lets the heat cool once you are out of sight', () => {
		const w = { heat: 2.4 };
		expect(patrolsFor(w)).toBe(1); expect(payFine(w, 10).error).toContain('fine');
		expect(escape(w, LOSE_M - 1, 100)).toBe(false); expect(w.heat).toBe(2.4);
		expect(escape(w, LOSE_M + 1, 90)).toBe(true); expect(w.heat).toBeCloseTo(1.4, 6);
		const r = payFine(w, 100_000); expect(r.paid).toBe(fineFor({ heat: 1.4 })); expect(w.heat).toBe(0);
	});
});

describe('missiles', () => {
	const chase = (seeker: 'ir' | 'em', fooled: boolean) => {
		let m: Missile | null = { ...launch(1, [-2000, 300, 0], [0, 0, 0], [0, 1, 0], seeker, 'me'), fooled };
		for (let i = 0; i < 400 && m; i++) { const r = stepMissile(m, [0, 0, 0], [0, 0, 0], 0.05); if (r.hit) return true; m = r.missile; }
		return false;
	};
	it('turns in and hits a still target, even one it was not pointed at', () => { expect(chase('ir', false)).toBe(true); expect(chase('em', false)).toBe(true); expect(ACCEL).toBeGreaterThan(0); });
	it('misses once it has been fooled', () => { expect(chase('ir', true)).toBe(false); });
	it('is fooled by the right decoy far more than the wrong one', () => {
		expect(fooledBy('ir', 'flare', 500, 0.5)).toBe(true); expect(fooledBy('ir', 'chaff', 500, 0.5)).toBe(false); expect(fooledBy('em', 'chaff', 500, 0.5)).toBe(true);
	});
});

describe('offers limited to a list of places (the Earth flight)', () => {
	it('only offers the kinds and places given', () => {
		const places = [{ id: 'a-dock', name: 'A Dock', body: 'Earth' }, { id: 'b-dock', name: 'B Dock', body: 'Earth' }, { id: 'c-dock', name: 'C Dock', body: 'Earth' }];
		const o = offers('a-dock', 3, 0, 0, { kinds: ['delivery'], places });
		expect(o.length).toBeGreaterThan(0);
		for (const j of o) { expect(j.kind).toBe('delivery'); expect(j.site).not.toBe('a-dock'); expect(['b-dock', 'c-dock']).toContain(j.site); }
	});
});
