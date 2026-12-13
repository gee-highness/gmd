import { describe, expect, it } from 'vitest';
import { bodyById, surfaceGravity } from '../worlds/bodies';
import { AU, SUN_MU, bodyFrame, dominantAt, helioPos, helioState, mulMTV, mulMV, norm, relState, soiRadius, sub, type V3 } from '../worlds/frames';
import { gameJd } from '../game/transfers';
import { autopilot, maxAccelOf, type Target } from './autopilot';
import { type SpaceShip, type SpaceState, fromEarthFixed, kepler, stepSpace, suggestDt, surfaceOf, surfacePoint, toEarthFixed } from './spaceflight';
import { geodeticToEcef, rad } from '../earth/geo';

const TORCH: SpaceShip = { dryKg: 80_000, fuelKg: 90_000, thrustN: 2.4e6, ispS: 4e6, cdA: 40 }; // 2185 fusion-torch freighter: 1.7 g loaded, so it can lift off any world; Isp 4 Ms
const JD0 = gameJd(0);

describe('frames', () => {
	it('puts the planets where the solar engine does, Pluto included, in 2185', () => {
		expect(norm(helioPos('Earth', JD0)) / AU).toBeGreaterThan(0.98); expect(norm(helioPos('Earth', JD0)) / AU).toBeLessThan(1.02);
		const p = norm(helioPos('Pluto', JD0)) / AU; expect(p).toBeGreaterThan(29); expect(p).toBeLessThan(50);
		const v = norm(helioState('Earth', JD0).vel); expect(v).toBeGreaterThan(29_000); expect(v).toBeLessThan(30_500);
	});
	it('keeps moons at their real distances and Charon locked to Pluto', () => {
		expect(norm(relState('Moon', 'Earth', JD0).pos) / 1e6).toBeGreaterThan(355); expect(norm(relState('Moon', 'Earth', JD0).pos) / 1e6).toBeLessThan(407);
		expect(norm(relState('Charon', 'Pluto', JD0).pos) / 1e6).toBeCloseTo(19.591, 2);
		const m = bodyFrame('Pluto', JD0 + 1.234), d = relState('Charon', 'Pluto', JD0 + 1.234).pos, local = mulMTV(m, d);
		expect(Math.atan2(local[1], local[0])).toBeCloseTo(0, 1);
	});
	it('has sensible spheres of influence and picks the dominant body', () => {
		expect(soiRadius('Moon', JD0) / 1e6).toBeGreaterThan(55); expect(soiRadius('Moon', JD0) / 1e6).toBeLessThan(70);
		expect(soiRadius('Earth', JD0) / 1e9).toBeGreaterThan(0.85); expect(soiRadius('Earth', JD0) / 1e9).toBeLessThan(1.0);
		const e = helioPos('Earth', JD0); expect(dominantAt([e[0] + 7e6, e[1], e[2]], JD0)).toBe('Earth');
		const m = helioPos('Moon', JD0); expect(dominantAt([m[0] + 1e6, m[1], m[2]], JD0)).toBe('Moon');
		expect(dominantAt([5 * AU, 0, 0], JD0)).toBe('Sun');
	});
	it('Earth frame follows sidereal time', () => {
		const a = bodyFrame('Earth', JD0), b = bodyFrame('Earth', JD0 + 0.99727), ang = Math.acos(Math.min(1, a[0] * b[0] + a[3] * b[3] + a[6] * b[6]));
		expect(ang).toBeLessThan(0.01);
	});
});

describe('two-body coasting', () => {
	it('kepler propagation conserves energy and closes an orbit', () => {
		const mu = 3.986e14, r0: V3 = [7e6, 0, 0], v0: V3 = [0, 7000, 1500]; const T = 2 * Math.PI * Math.sqrt((1 / (2 / 7e6 - (7000 ** 2 + 1500 ** 2) / mu)) ** 3 / mu);
		const k = kepler(mu, r0, v0, T), e0 = (7000 ** 2 + 1500 ** 2) / 2 - mu / 7e6, e1 = norm(k.v) ** 2 / 2 - mu / norm(k.r);
		expect(Math.abs(e1 - e0) / Math.abs(e0)).toBeLessThan(1e-9); expect(norm(sub(k.r, r0))).toBeLessThan(1); expect(norm(sub(k.v, v0))).toBeLessThan(1e-3);
	});
	it('handles hyperbolic arcs', () => { const k = kepler(SUN_MU, [AU, 0, 0], [0, 5e4, 0], 1e7); expect(norm(k.r)).toBeGreaterThan(AU); });
});

describe('Earth hand-over', () => {
	it('round-trips the detailed simulator state exactly', () => {
		const pos = geodeticToEcef(rad(20), rad(40), 130_000) as V3, vel: V3 = [-300, 7600, 120]; const s = fromEarthFixed(pos, vel, JD0 + 0.3, TORCH), b = toEarthFixed(s);
		expect(norm(sub(b.pos, pos))).toBeLessThan(1e-3); expect(norm(sub(b.vel, vel))).toBeLessThan(1e-6);
		expect(surfaceOf(s)!.alt).toBeGreaterThan(110_000); expect(surfaceOf(s)!.lat).toBeCloseTo(20, 0);
	});
});

describe('surface contact on other worlds', () => {
	it('Pluto gravity is ~0.62 m/s²', () => { const g = surfaceGravity(bodyById('Pluto')); expect(g).toBeGreaterThan(0.55); expect(g).toBeLessThan(0.7); });
	it('crashes when hitting the Moon too fast', () => {
		const fast: SpaceState = { jd: JD0, ref: 'Moon', pos: surfacePoint('Moon', JD0, 0, 0, 3000), vel: [0, 0, 0], ship: { ...TORCH }, landed: null };
		expect(stepSpace(fast, { dir: [1, 0, 0], throttle: 0 }, 400).some((e) => e.type === 'crash')).toBe(true);
	});
});

describe('the whole journey: Earth orbit to a landing on Pluto, no scene change', () => {
	it('flies from low Earth orbit to Sputnik Landing continuously', { timeout: 200000 }, () => {
		const r = 6371e3 + 400e3, vc = Math.sqrt(3.986004418e14 / r);
		const s = fromEarthFixed(geodeticToEcef(0, 0, 400_000) as V3, [0, vc - 465, 0], JD0, { ...TORCH });
		const target: Target = { kind: 'site', siteId: 'pluto-sputnik' };
		const refs: string[] = [s.ref]; let guard = 0, landed = false, crashed = false; const events: string[] = [];
		const startFuel = s.ship.fuelKg;
		while (!landed && guard++ < 600_000) {
			const a = maxAccelOf(s), cmd = a > 0 ? autopilot(s, target, a) : { dir: [1, 0, 0] as V3, throttle: 0 };
			const dt = suggestDt(s);
			for (const e of stepSpace(s, cmd, dt)) { if (e.type === 'soi') { refs.push(e.to); events.push(`${e.from}>${e.to}`); } if (e.type === 'landed') landed = true; if (e.type === 'crash') { crashed = true; landed = true; events.push('crash:' + e.cause + e.speed); } }
		}
		expect(crashed, events.join(' ') + ' ' + guard).toBe(false); expect(landed).toBe(true);
		expect(s.ref).toBe('Pluto'); expect(events.join(' ')).toContain('Earth>Sun'); expect(events.join(' ')).toContain('Sun>Pluto');
		const sf = surfaceOf(s)!; expect(Math.abs(sf.lat - 25)).toBeLessThan(1.5); expect(Math.abs(sf.lon - 175)).toBeLessThan(2);
		const days = s.jd - JD0; expect(days).toBeGreaterThan(3); expect(days).toBeLessThan(60);
		expect(s.ship.fuelKg).toBeLessThan(startFuel); expect(s.ship.fuelKg).toBeGreaterThan(0);
	});
});

describe('other destinations use the same machinery', () => {
	for (const [site, limit] of [['moon-tranquility', 2], ['mars-jezero', 400]] as const) {
		it(`lands on ${site}`, { timeout: 200000 }, () => {
			const r = 6371e3 + 400e3, vc = Math.sqrt(3.986004418e14 / r), s = fromEarthFixed(geodeticToEcef(0, 0, 400_000) as V3, [0, vc - 465, 0], JD0, { ...TORCH });
			const target: Target = { kind: 'site', siteId: site }; let landed = false, crash = '';
			for (let i = 0; i < 600_000 && !landed; i++) {
				const a = maxAccelOf(s), cmd = a > 0 ? autopilot(s, target, a) : { dir: [1, 0, 0] as V3, throttle: 0 };
				const dt = suggestDt(s);
				for (const e of stepSpace(s, cmd, dt)) { if (e.type === 'landed') landed = true; if (e.type === 'crash') { crash = e.cause + e.speed; landed = true; } }
			}
			expect(crash).toBe(''); expect(s.landed).not.toBeNull(); expect(s.ref).toBe(site.startsWith('moon') ? 'Moon' : 'Mars'); expect(s.jd - JD0).toBeLessThan(limit);
		});
	}
});

describe('prefetch planner', () => {
	it('warms the ephemeris at once and the surface detail only near arrival', async () => {
		const { prefetchPlan } = await import('./prefetch');
		const r = 6371e3 + 400e3, vc = Math.sqrt(3.986004418e14 / r), s = fromEarthFixed(geodeticToEcef(0, 0, 400_000) as V3, [0, vc - 465, 0], JD0, { ...TORCH });
		const plan = prefetchPlan(s, { kind: 'site', siteId: 'pluto-sputnik' });
		expect(plan[0].tier).toBe('ephemeris'); expect(plan.some((t) => t.tier === 'site-detail')).toBe(false);
		const near: SpaceState = { jd: JD0, ref: 'Moon', pos: surfacePoint('Moon', JD0, 0, 0, 200_000), vel: [0, -1500, 0], ship: { ...TORCH }, landed: null };
		const m = prefetchPlan(near, { kind: 'site', siteId: 'moon-tranquility' }); expect(m.some((t) => t.tier === 'terrain-lod' && t.needBySec < 600)).toBe(true); expect(m.some((t) => t.tier === 'site-detail')).toBe(true);
	});
});

describe('landing from a low orbit (the browser start)', () => {
	for (const [body, site, alt] of [['Moon', 'moon-tranquility', 60e3], ['Mars', 'mars-jezero', 150e3], ['Pluto', 'pluto-sputnik', 100e3]] as const) {
		it(`low orbit of ${body} to ${site}`, { timeout: 120000 }, () => {
			const r = (body === 'Moon' ? 1737.4e3 : body === 'Mars' ? 3389.5e3 : 1188.3e3) + alt, mu = { Moon: 4.9048695e12, Mars: 4.282837e13, Pluto: 8.696e11 }[body], vc = Math.sqrt(mu / r);
			const s: SpaceState = { jd: JD0, ref: body, pos: [r * 0.8, r * 0.6, 0], vel: [-vc * 0.6, vc * 0.8, 0], ship: { ...TORCH }, landed: null };
			let crash = '', landed = false;
			for (let i = 0; i < 200_000 && !landed; i++) { const a = maxAccelOf(s); for (const e of stepSpace(s, autopilot(s, { kind: 'site', siteId: site }, a), suggestDt(s))) { if (e.type === 'landed') landed = true; if (e.type === 'crash') { crash = e.cause + e.speed; landed = true; } } }
			expect(crash).toBe(''); expect(s.landed).not.toBeNull();
		});
	}
});

describe('every ship can go anywhere', () => {
	it('gives each fleet ship a drive that covers a Pluto trip and lifts off Earth', async () => {
		const { FLEET } = await import('../game/fleet'), { deepSpaceShip, DEEP_DV } = await import('./handoff');
		for (const f of FLEET) { const s = deepSpaceShip(f.id); const dv = s.ispS * 9.80665 * Math.log((s.dryKg + s.fuelKg) / s.dryKg); expect(dv).toBeGreaterThanOrEqual(DEEP_DV * 0.999); expect(s.thrustN / (s.dryKg + s.fuelKg)).toBeGreaterThan(10); }
	});
	it('lands each ship on Pluto from Earth orbit', { timeout: 400000 }, async () => {
		const { FLEET } = await import('../game/fleet'), { deepSpaceShip } = await import('./handoff'); const r = 6371e3 + 400e3, vc = Math.sqrt(3.986004418e14 / r);
		for (const f of FLEET) {
			const s = fromEarthFixed(geodeticToEcef(0, 0, 400_000) as V3, [0, vc - 465, 0], JD0, deepSpaceShip(f.id)); let landed = false, crash = '';
			for (let i = 0; i < 300_000 && !landed; i++) { const a = maxAccelOf(s); for (const e of stepSpace(s, a > 0 ? autopilot(s, { kind: 'site', siteId: 'pluto-sputnik' }, a) : { dir: [1, 0, 0], throttle: 0 }, suggestDt(s))) { if (e.type === 'landed') landed = true; if (e.type === 'crash') { crash = e.cause + e.speed; landed = true; } } }
			expect(crash, f.id).toBe(''); expect(s.landed, f.id).not.toBeNull(); expect(s.ref, f.id).toBe('Pluto');
		}
	});
});

describe('J2 in the integrator', () => {
	it('regresses the orbital node of a 51.6° LEO by about -5°/day', () => {
		const r = 6371e3 + 400e3, vc = Math.sqrt(3.986004418e14 / r), inc = (51.6 * Math.PI) / 180;
		const F = bodyFrame('Earth', JD0); const pos = mulMV(F, [r, 0, 0]), vel = mulMV(F, [0, vc * Math.cos(inc), vc * Math.sin(inc)]); // body-fixed pole frame → inertial
		const s: SpaceState = { jd: JD0, ref: 'Earth', pos, vel, ship: { dryKg: 1000, fuelKg: 0, thrustN: 0, ispS: 300, cdA: 0 }, landed: null } as SpaceState;
		const node = () => { const lp = mulMTV(bodyFrame('Earth', JD0), s.pos), lv = mulMTV(bodyFrame('Earth', JD0), s.vel); const h = [lp[1] * lv[2] - lp[2] * lv[1], lp[2] * lv[0] - lp[0] * lv[2]]; return Math.atan2(h[0], -h[1]); };
		const n0 = node(); for (let i = 0; i < 1440; i++) stepSpace(s, { dir: [1, 0, 0], throttle: 0 }, 60);
		let dn = ((node() - n0) * 180) / Math.PI; while (dn > 180) dn -= 360; while (dn < -180) dn += 360;
		expect(dn).toBeLessThan(-3); expect(dn).toBeGreaterThan(-7);
	});
});

describe('circularise', () => {
	it('turns an eccentric lunar orbit into a near-circular one', async () => {
		const { circularise } = await import('./autopilot'); const TORCHY = { dryKg: 80000, fuelKg: 90000, thrustN: 2.4e6, ispS: 4e6, cdA: 40 };
		const { muOf } = await import('../worlds/frames'); const r = 1737.4e3 + 100e3, vc = Math.sqrt(muOf('Moon') / r);
		const s: SpaceState = { jd: JD0, ref: 'Moon', pos: [r, 0, 0], vel: [0, vc * 1.25, 0], ship: { ...TORCHY }, landed: null } as SpaceState;
		for (let i = 0; i < 20000; i++) { const a = maxAccelOf(s), c = circularise(s, a); if (c.done) break; stepSpace(s, c.cmd, 1); }
		const rr = Math.hypot(...s.pos), vv = Math.hypot(...s.vel), vcc = Math.sqrt(muOf('Moon') / rr); expect(Math.abs(vv / vcc - 1)).toBeLessThan(0.01); expect(Math.abs((s.pos[0] * s.vel[0] + s.pos[1] * s.vel[1]) / (rr * vv))).toBeLessThan(0.05);
	});
});
