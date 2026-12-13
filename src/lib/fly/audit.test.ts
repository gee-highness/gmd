// Whole-game audit: invariants that should always hold, found by asking "what could surprise a player?"
import { describe, expect, it } from 'vitest';
import { ROSTER } from './ships/roster';
import { FLEET } from './game/fleet';
import { deepSpaceShip } from './sim/handoff';
import { planRoute } from './sim/route';
import { ALL_NODES } from './npc/scripts';
import { spoken } from './npc/voice';
import { EVENT_EFFECTS } from './npc/memory';
import { PRESET_IDS, presetLayout, validate, collisions, rectOf, visibleIn, WIDGETS, type Context } from './hud/layout';
import { migrate } from './game/career';
import { newCareer, ACHIEVEMENTS } from './game/progress';
import { newProfile } from './hud/layout';

describe('audit: ships', () => {
	it('ids and names are unique', () => { for (const L of [ROSTER, FLEET]) { expect(new Set(L.map((s) => s.id)).size).toBe(L.length); expect(new Set(L.map((s) => s.name)).size).toBe(L.length); } });
	for (const f of FLEET) it(`${f.id}: deep-space ship is sane`, () => { const s = deepSpaceShip(f.id); for (const v of [s.dryKg, s.fuelKg, s.thrustN, s.ispS, s.cdA]) { expect(Number.isFinite(v)).toBe(true); expect(v).toBeGreaterThan(0); } expect(s.thrustN / (s.dryKg + s.fuelKg)).toBeGreaterThan(0.5); });
	for (const f of FLEET) it(`${f.id}: can plan Earth to Moon, Mars and Jupiter`, () => { const s = deepSpaceShip(f.id), ship = { ispS: s.ispS, dryKg: s.dryKg, fuelKg: s.fuelKg, accel: s.thrustN / (s.dryKg + s.fuelKg) }; for (const t of ['Moon', 'Mars', 'Jupiter'] as const) { const r = planRoute(['Earth', t], 2461000, ship); expect(r.feasible, `${f.id} -> ${t}: ${r.legs.map((l) => l.note).join('; ')}`).toBe(true); expect(r.totalDays).toBeGreaterThan(0); } });
});
describe('audit: scripts', () => {
	it('no raw placeholders survive speech filling', () => { for (const n of ALL_NODES) expect(spoken(n.text), n.id).not.toMatch(/[{}]/); });
	it('every event kind used in conditions or effects exists', () => { const kinds = new Set(Object.keys(EVENT_EFFECTS)); for (const n of ALL_NODES) { const src = JSON.stringify(n); for (const m of src.matchAll(/ev:([a-z_]+)/g)) expect(kinds.has(m[1]), `${n.id} uses unknown event ${m[1]}`).toBe(true); } });
	it('ids are unique and lines are not empty or absurdly long', () => { expect(new Set(ALL_NODES.map((n) => n.id)).size).toBe(ALL_NODES.length); for (const n of ALL_NODES) { expect(n.text.trim().length, n.id).toBeGreaterThan(2); expect(n.text.length, n.id).toBeLessThan(420); } });
});
describe('audit: HUD presets on small and large screens', () => {
	const ctxs: Context[] = ['flight', 'cruise', 'landing', 'docking', 'combat', 'orbit'];
	for (const [w, h] of [[844, 390], [1280, 720], [2560, 1440]]) for (const id of PRESET_IDS) it(`${id} at ${w}x${h}: valid, on screen, not stacked`, () => { const l = presetLayout(id), v = { w, h, safe: 0.02 }; expect(validate(l, v).filter((x) => !/overlap/i.test(x)), id).toEqual([]); for (const p of l.placements) { const r = rectOf(p, v, l); expect(r.w, `${id}/${p.id} wider than the screen`).toBeLessThanOrEqual(w); expect(r.h, `${id}/${p.id} taller than the screen`).toBeLessThanOrEqual(h); } for (const c of ctxs) { const bad = collisions(l, v, c).filter((x) => { const s = JSON.stringify(x); return !/crosshair|navmarker/.test(s); }); expect(bad.length, `${id}/${c} overlaps: ${JSON.stringify(bad).slice(0, 160)}`).toBe(0); } });
	it('every widget fits a phone at default size', () => { for (const wd of WIDGETS) { const r = rectOf({ uid: 'x', id: wd.id, anchor: 'tl', x: 0, y: 0, scale: 1, opacity: 1, visible: true, locked: false, variant: wd.variants[0], w: wd.w, h: wd.h } as never, { w: 844, h: 390 }); if (!['crosshair', 'navmarker', 'arcs'].includes(wd.id)) expect(r.w, wd.id).toBeLessThan(844 * 0.6); } });
	it('visible widgets exist in every context', () => { for (const id of PRESET_IDS) for (const c of ctxs) expect(visibleIn(presetLayout(id), c).length, `${id}/${c}`).toBeGreaterThan(0); });
});
describe('audit: saves', () => {
	it('career, hud and memory survive migration', () => { const raw = { version: 2, credits: 5, day: 3, hangar: { owned: ['kestrel'], selected: 'kestrel' }, career: newCareer(), hud: newProfile(), memory: { facts: {}, log: [], rel: {}, counts: {} } }; const m = migrate(JSON.parse(JSON.stringify(raw)))!; expect(m.career).toBeTruthy(); expect(m.hud).toBeTruthy(); expect(m.memory).toBeTruthy(); });
	it('garbage career or hud fields do not crash migration', () => { for (const bad of [null, 5, 'x', [], { stats: 3 }]) expect(() => migrate({ version: 2, credits: 1, day: 1, hangar: { owned: ['kestrel'], selected: 'kestrel' }, career: bad, hud: bad })).not.toThrow(); });
	it('achievement ids unique across the game', () => { expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length); });
});
import { stepCabin } from './physics/pressure';
describe('audit: cabin', () => {
	const base = { pressure: 101325, volume: 20, temperature: 293, hole: 0 };
	it('a sealed cabin holds pressure for hours, at any step size', () => { for (const dt of [0.016, 0.1, 5, 60]) { let c = base; for (let t = 0; t < 7200; t += dt) c = stepCabin(c, 0, dt); expect(c.pressure, `dt ${dt}`).toBeCloseTo(101325, -2); } });
	it('a leaking cabin never goes negative or NaN, even with huge steps', () => { for (const dt of [0.05, 1, 30, 600]) { let c = { ...base, hole: 0.01 }; for (let i = 0; i < 200; i++) { c = stepCabin(c, 0, dt); expect(Number.isFinite(c.pressure)).toBe(true); expect(c.pressure).toBeGreaterThanOrEqual(0); } } });
	it('a bigger hole empties the cabin sooner', () => { const t = (hole: number) => { let c = { ...base, hole }, s = 0; while (c.pressure > 20e3 && s < 3600) { c = stepCabin(c, 0, 0.1); s += 0.1; } return s; }; expect(t(0.02)).toBeLessThan(t(0.005)); });
});
import { hohmann, hyperbolicBurn, transfer, separation } from './sim/route';
import { payWages, hire, afterTrip, perks } from './game/crew';
import { stepSystems, newSystems } from './ship/systems';
describe('audit: odd inputs never produce NaN or Infinity', () => {
	const fin = (v: unknown) => typeof v === 'number' ? Number.isFinite(v) : Array.isArray(v) ? v.every(fin) : v && typeof v === 'object' ? Object.values(v as object).every(fin) : true;
	it('routes: same body twice, empty tanks, huge or zero masses', () => { const ship = { ispS: 300, dryKg: 1000, fuelKg: 0 }; for (const stops of [['Earth', 'Earth'], ['Earth', 'Moon', 'Earth'], ['Moon', 'Moon']] as const) for (const sh of [ship, { ...ship, fuelKg: 1e9 }, { ispS: 1, dryKg: 1, fuelKg: 1 }, { ispS: 1e6, dryKg: 1e6, fuelKg: 1e6, accel: 5 }]) { const r = planRoute([...stops], 2461000, sh); expect(fin({ ...r, legs: r.legs.map((l) => ({ ...l, note: 0 })) }), JSON.stringify(stops)).toBe(true); } });
	it('orbit maths with equal radii and tiny periapsis', () => { expect(fin(hohmann(3.986e14, 7e6, 7e6))).toBe(true); expect(fin(hyperbolicBurn(3.986e14, 6.4e6, 0))).toBe(true); expect(fin(transfer('Earth', 'Earth', 2461000))).toBe(true); expect(fin(separation('Earth', 'Earth', 2461000))).toBe(true); });
	it('systems: zero or absurd throttle and step sizes stay finite', () => { const r = ROSTER[0]; for (const [thr, dt] of [[0, 0], [1, 0.0001], [5, 100], [-1, 1], [Number.NaN, 1]] as const) { const s = stepSystems(newSystems(r), r, [2, 2, 2], thr as number, dt); expect(fin({ ...s }), `thr ${thr} dt ${dt}`).toBe(true); expect(s.heat).toBeGreaterThanOrEqual(0); expect(s.hull).toBeLessThanOrEqual(1); } });
	it('crew: no crew, no money, firing everyone', () => { expect(fin(payWages([], 0, 1))).toBe(true); expect(fin(afterTrip([]))).toBe(true); expect(fin(perks([]))).toBe(true); expect(hire([], 0, 'hannah', 'kestrel').error).toBeTruthy(); });
});
