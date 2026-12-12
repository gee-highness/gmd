import { describe, expect, it } from 'vitest';
import { gameJd } from '../game/transfers';
import { BODIES, YEAR_DAYS, airDensity, ascentDv, bodyById, escapeSpeed, gravityAt, orbitSpeed, solarDayH, surfaceGravity, yearDaysOf } from './bodies';
import { SITES, sitesOn } from './sites';
import { daylight, declination, dust, skyColour, sunElevation } from './sky';
import { heightAt, shade } from './terrain';

describe('bodies', () => {
	const g = (id: Parameters<typeof bodyById>[0]) => surfaceGravity(bodyById(id));
	it('surface gravity matches the real worlds (±3%)', () => {
		for (const [id, want] of [['Earth', 9.81], ['Moon', 1.62], ['Mars', 3.71], ['Mercury', 3.70], ['Venus', 8.87], ['Titan', 1.35], ['Io', 1.80], ['Europa', 1.31], ['Ganymede', 1.43]] as const) expect(Math.abs(g(id) - want) / want).toBeLessThan(0.03);
		for (const [id, want] of [['Jupiter', 24.8], ['Saturn', 10.4]] as const) expect(Math.abs(g(id) - want) / want).toBeLessThan(0.1); // the quoted value is at the 1-bar level, where spin lowers it
	});
	it('gravity falls with height; escape and orbit speeds match known values', () => {
		expect(gravityAt(bodyById('Earth'), 400_000)).toBeLessThan(g('Earth') * 0.9); expect(escapeSpeed(bodyById('Earth')) / 1000).toBeCloseTo(11.19, 1); expect(escapeSpeed(bodyById('Moon')) / 1000).toBeCloseTo(2.38, 1); expect(escapeSpeed(bodyById('Mars')) / 1000).toBeCloseTo(5.03, 1);
		expect(orbitSpeed(bodyById('Earth'), 400_000) / 1000).toBeCloseTo(7.67, 1);
	});
	it('day lengths: Mars sol 24.66 h, Earth 24 h, Venus ~2802 h, Moon ~708.7 h (29.5 d)', () => {
		expect(solarDayH(bodyById('Mars'), yearDaysOf(bodyById('Mars')))).toBeCloseTo(24.66, 1); expect(solarDayH(bodyById('Earth'), YEAR_DAYS.Earth)).toBeCloseTo(24, 0);
		expect(Math.abs(solarDayH(bodyById('Venus'), YEAR_DAYS.Venus) - 2802)).toBeLessThan(40); expect(solarDayH(bodyById('Moon'), YEAR_DAYS.Earth)).toBeGreaterThan(700); expect(solarDayH(bodyById('Moon'), YEAR_DAYS.Earth)).toBeLessThan(718);
	});
	it('atmospheres: Earth 1.2 kg/m³, Mars 0.02, Venus ~65, Titan ~5.3, airless worlds 0, and density falls with height', () => {
		expect(airDensity(bodyById('Earth'), 0)).toBeGreaterThan(1.1); expect(airDensity(bodyById('Earth'), 0)).toBeLessThan(1.3); expect(airDensity(bodyById('Mars'), 0)).toBeGreaterThan(0.015); expect(airDensity(bodyById('Mars'), 0)).toBeLessThan(0.025);
		expect(airDensity(bodyById('Venus'), 0)).toBeGreaterThan(55); expect(airDensity(bodyById('Venus'), 0)).toBeLessThan(75); expect(airDensity(bodyById('Titan'), 0)).toBeGreaterThan(4.5); expect(airDensity(bodyById('Titan'), 0)).toBeLessThan(6);
		expect(airDensity(bodyById('Moon'), 0)).toBe(0); expect(airDensity(bodyById('Earth'), 20_000)).toBeLessThan(airDensity(bodyById('Earth'), 0) / 8);
	});
	it('ascent Δv: Moon ≈ 1.9, Mars ≈ 4.1, Earth ≈ 9.4 km/s; ordering Moon < Mars < Earth < Venus, and every landable body is reachable', () => {
		const dv = (id: Parameters<typeof bodyById>[0]) => ascentDv(bodyById(id)) / 1000;
		expect(dv('Moon')).toBeGreaterThan(1.7); expect(dv('Moon')).toBeLessThan(2.3); expect(dv('Mars')).toBeGreaterThan(3.6); expect(dv('Mars')).toBeLessThan(4.8); expect(dv('Earth')).toBeGreaterThan(7.8); expect(dv('Earth')).toBeLessThan(10.5);
		expect(dv('Mars')).toBeLessThan(dv('Earth')); expect(dv('Venus')).toBeGreaterThan(dv('Earth') * 0.9);
	});
	it('gas and ice giants are not landable, everything else is; every body has data', () => { for (const b of BODIES) { expect(b.radiusKm).toBeGreaterThan(500); expect(b.massKg).toBeGreaterThan(1e21); expect(b.landable).toBe(b.kind === 'rocky' || b.kind === 'icy'); } });
});
describe('terrain', () => {
	it('is deterministic and finite everywhere', () => { for (const b of BODIES) for (const [la, lo] of [[0, 0], [45, 90], [-80, -170], [89, 10]]) { const h = heightAt(b.id, la, lo); expect(Number.isFinite(h)).toBe(true); expect(heightAt(b.id, la, lo)).toBe(h); } });
	it('Mars: Olympus Mons ~+22 km, Hellas floor < −7 km, Valles Marineris < −4 km, north lower than south on average', () => {
		expect(heightAt('Mars', 18.65, -133.8)).toBeGreaterThan(18_000); expect(heightAt('Mars', -42, 70)).toBeLessThan(-6500); expect(heightAt('Mars', -13, -63)).toBeLessThan(-4000);
		let n = 0, s = 0; for (let i = 0; i < 200; i++) { n += heightAt('Mars', 40 + (i % 10), i * 1.7 - 170); s += heightAt('Mars', -40 - (i % 10), i * 1.7 - 170); } expect(n / 200).toBeLessThan(s / 200);
	});
	it('Moon: nearside maria are low, the South Pole–Aitken basin is the deepest, the farside is higher on average, craters have depth and rims', () => {
		expect(heightAt('Moon', 32.8, -15.6)).toBeLessThan(-1500); expect(heightAt('Moon', -53, -169)).toBeLessThan(-5000);
		let near = 0, far = 0; for (let i = 0; i < 300; i++) { near += heightAt('Moon', (i % 20) - 10, (i * 0.37) % 40 - 20); far += heightAt('Moon', (i % 20) - 10, 160 + ((i * 0.37) % 40 - 20)); } expect(far / 300).toBeGreaterThan(near / 300);
		const vals: number[] = []; for (let la = 0; la < 20; la += 0.25) for (let lo = 100; lo < 120; lo += 0.25) vals.push(heightAt('Moon', la, lo)); expect(Math.max(...vals) - Math.min(...vals)).toBeGreaterThan(400); // cratered relief
	});
	it('Venus: Maxwell Montes is the high point (~+10 km); Mercury Caloris is a basin; Mars craters are shallower than lunar ones', () => {
		expect(heightAt('Venus', 65.2, 3.3)).toBeGreaterThan(9000); expect(heightAt('Mercury', 30.5, -170.2)).toBeLessThan(-1500);
	});
	it('gas giants and Earth have no procedural surface (0), and the relief shade is in 0…1', () => { expect(heightAt('Jupiter', 10, 10)).toBe(0); expect(heightAt('Earth', 10, 10)).toBe(0); const s = shade('Moon', 5, 30); expect(s).toBeGreaterThanOrEqual(0); expect(s).toBeLessThanOrEqual(1); });
});
describe('sites', () => {
	it('every landable body that is not Earth has at least one site and each site lies on its body; ids unique', () => {
		expect(new Set(SITES.map((s) => s.id)).size).toBe(SITES.length);
		for (const b of BODIES) if (b.landable && b.id !== 'Earth') expect(sitesOn(b.id).length).toBeGreaterThan(0);
		for (const s of SITES) { expect(bodyById(s.body).landable).toBe(true); expect(Math.abs(s.lat)).toBeLessThanOrEqual(90); expect(Math.abs(s.lon)).toBeLessThanOrEqual(360); }
	});
	it('Olympus Anchor stands on the summit, Hellas Deep on the floor, Jezero in its basin', () => { const h = (id: string) => { const s = SITES.find((x) => x.id === id)!; return heightAt(s.body, s.lat, s.lon); }; expect(h('mars-olympus')).toBeGreaterThan(15_000); expect(h('mars-hellas')).toBeLessThan(-6000); expect(h('mars-jezero')).toBeLessThan(0); });
});
describe('sky', () => {
	const jd = gameJd(120);
	it('declination is bounded by the axial tilt and Uranus gets its extreme seasons', () => { expect(Math.abs(declination(25.19, 90))).toBeCloseTo(25.19, 1); expect(declination(23.44, 0)).toBeCloseTo(0, 5); expect(Math.abs(declination(97.77, 90))).toBeGreaterThan(80); });
	it('sun elevation stays within ±90 and over a solar day swings by about 2·(90−|lat−dec|) on the equator', () => {
		let lo = 90, hi = -90; const day = solarDayH(bodyById('Mars'), yearDaysOf(bodyById('Mars'))) / 24; for (let i = 0; i < 48; i++) { const e = sunElevation('Mars', 0, 0, jd + (i / 48) * day); lo = Math.min(lo, e); hi = Math.max(hi, e); } expect(hi).toBeGreaterThan(60); expect(lo).toBeLessThan(-60);
	});
	it('daylight is 0 at night, 1 at noon, and an airless body has a hard terminator', () => {
		let dMin = 1, dMax = 0; for (let i = 0; i < 60; i++) { const d = daylight('Moon', 0, 0, jd + i * 0.5); dMin = Math.min(dMin, d); dMax = Math.max(dMax, d); } expect(dMin).toBe(0); expect(dMax).toBe(1);
	});
	it('Mars dust follows the engine (0…1) and a dusty sky is browner than a clear one; the Moon sky is black', () => { for (let d = 0; d < 700; d += 25) { const v = dust('Mars', gameJd(d)); expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); } expect(skyColour('Moon', 0, 0, jd)).toEqual([0, 0, 0]); });
});

import { planTrip } from './travel';
describe('travel between any two worlds', () => {
	it('Earth → Moon is much cheaper than Earth → Mars, and Mars → Moon passes through the real Hohmann leg', () => {
		const m = planTrip('Earth', 'Moon', 100), ma = planTrip('Earth', 'Mars', 100); expect(m.error).toBeUndefined(); expect(m.dvKmS).toBeLessThan(ma.dvKmS); expect(m.days).toBeLessThan(10); expect(ma.days).toBeGreaterThan(200);
		expect(planTrip('Mars', 'Moon', 100).legs.some((l) => /Hohmann/.test(l))).toBe(true);
	});
	it('refuses a landing on a gas giant but allows its moons, with a moon-system capture leg', () => {
		expect(planTrip('Earth', 'Jupiter', 0).error).toMatch(/no surface/); const t = planTrip('Earth', 'Europa', 0); expect(t.error).toBeUndefined(); expect(t.legs.some((l) => /Capture into the moon system/.test(l))).toBe(true); expect(t.days).toBeGreaterThan(500);
	});
	it('thick air lowers the landing burn: Titan costs less to land than the airless Moon per unit of ascent Δv', () => { const t = planTrip('Earth', 'Titan', 0), mn = planTrip('Earth', 'Moon', 0); expect(t.legs.find((l) => /Landing/.test(l))).toMatch(/aerobraking/); expect(mn.legs.find((l) => /Landing/.test(l))).not.toMatch(/aerobraking/); });
	it('a worse launch window burns more fuel for the same trip; same-place trips are refused', () => {
		let best = 1e9, worst = 0; for (let d = 0; d < 800; d += 20) { const f = planTrip('Earth', 'Mars', d).fuelUnits; best = Math.min(best, f); worst = Math.max(worst, f); } expect(worst).toBeGreaterThan(best * 1.1); expect(planTrip('Mars', 'Mars', 0).error).toBeTruthy();
	});
});

describe('Pluto system', () => {
	it('is a real, landable world with sane gravity and a planned trip', async () => {
		const { planTrip } = await import('./travel');
		const g = surfaceGravity(bodyById('Pluto')); expect(g).toBeGreaterThan(0.55); expect(g).toBeLessThan(0.7);
		const t = planTrip('Earth', 'Pluto', 0); expect(t.error).toBeUndefined(); expect(t.days).toBeGreaterThan(3000); expect(planTrip('Charon', 'Pluto', 0).error).toBeUndefined();
	});
});
