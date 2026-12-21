import { describe, expect, it } from 'vitest';
import { DESTINATIONS, approachFrame, arrival, destinationById, jumpEase, jumpPoint, jumpRefusal, startJump, stepJump } from './quantum';
import { fromEarthFixed, type SpaceShip } from './spaceflight';
import { geodeticToEcef, rad } from '../earth/geo';
import { helioPos, norm, radiusOf, sub } from '../worlds/frames';

const ship: SpaceShip = { dryKg: 80_000, fuelKg: 90_000, thrustN: 2.4e6, ispS: 4e6, cdA: 40 };
const jd = 2461389;
const onPad = () => fromEarthFixed(geodeticToEcef(rad(-1.3), rad(36.8), 3), [0, 0, 0], jd, { ...ship });

describe('quantum drive', () => {
	it('offers worlds, stations, landing sites and Earth cities', () => {
		for (const id of ['orbit:Mars', 'station:Earth', 'moon-tycho', 'hub-canaveral', 'orbit:Pluto']) expect(destinationById(id), id).not.toBeNull();
		expect(new Set(DESTINATIONS.map((d) => d.id)).size).toBe(DESTINATIONS.length);
	});
	it.each(['orbit:Moon', 'moon-tycho', 'mars-jezero', 'orbit:Pluto', 'station:Earth', 'hub-canaveral'])('takes the ship from an Earth pad to %s', (id) => {
		const s = onPad(), d = destinationById(id)!;
		expect(jumpRefusal(s, d)).toBeNull();
		const j = startJump(s, d);
		let done = false, t = 0;
		while (!done && t < 80) { done = stepJump(j, s, 1 / 20); t += 1 / 20; expect(s.pos.every(Number.isFinite)).toBe(true); }
		expect(done).toBe(true);
		expect(t).toBeLessThan(d.kind === 'surface' ? 50 : 20);
		expect(s.ref).toBe(d.body);
		expect(norm(sub(s.pos, d.kind === 'surface' ? approachFrame(d, s.jd, 1).pos : arrival(d, s.jd).pos))).toBeLessThan(1000);
	});
	it('never flies through a world', () => {
		for (const id of ['orbit:Moon', 'orbit:Mars', 'hub-canaveral', 'moon-farside']) {
			const s = onPad(), j = startJump(s, destinationById(id)!);
			j.phase = 'jump';
			for (let u = 0.02; u < 1; u += 0.02) {
				const p = jumpPoint(j, s.jd, u);
				for (const b of ['Earth', 'Moon'] as const) expect(norm(sub(p, helioPos(b, s.jd))), `${id} ${u.toFixed(2)} ${b}`).toBeGreaterThan(radiusOf(b) - 20_000);
			}
		}
	});
	it.each(['moon-tycho', 'mars-jezero', 'hub-canaveral'])('flies the approach to %s without jerks, above the ground, ending slow', (id) => {
		const d = destinationById(id)!; let last: number[] | null = null, step = Infinity;
		for (let p = 0; p <= 1.0001; p += 0.005) {
			const f = approachFrame(d, jd, p), site = approachFrame(d, jd, 1), rel = sub(f.pos, site.pos), height = rel[0] * f.up[0] + rel[1] * f.up[1] + rel[2] * f.up[2];
			expect(height).toBeGreaterThan(-200);
			if (last) { const moved = Math.hypot(f.pos[0] - last[0]!, f.pos[1] - last[1]!, f.pos[2] - last[2]!); expect(moved).toBeLessThanOrEqual(step * 1.05 + 1); step = moved; }
			last = [...f.pos];
		}
		expect(step).toBeLessThan(200);
	});
	it('eases from 0 to 1 without going back', () => {
		let last = 0;
		for (let p = 0; p <= 1.001; p += 0.01) { const v = jumpEase(p, 1e11); expect(v).toBeGreaterThanOrEqual(last); last = v; }
		expect(last).toBe(1);
	});
});

import { ALIGN_MAX_S } from './quantum';
describe('jump lead-in', () => {
	it('waits for the nose to finish turning, but not forever', () => {
		const s = { ref: 'Earth', pos: [7e6, 0, 0], vel: [0, 7500, 0], jd: 2461000, landed: null, ship: { dryKg: 1, fuelKg: 1, thrustN: 1, ispS: 1, cdA: 1 } } as unknown as Parameters<typeof stepJump>[1];
		const j = startJump(s, destinationById('orbit:Moon')!); j.aligned = false;
		for (let i = 0; i < 40; i++) stepJump(j, s, 0.1);
		expect(j.phase).toBe('align');
		for (let i = 0; i < 60; i++) stepJump(j, s, 0.1);
		expect(ALIGN_MAX_S).toBeGreaterThan(4); expect(j.phase).toBe('spool');
	});
	it('coasts on its own velocity while it lines up', () => {
		const s = { ref: 'Earth', pos: [7e6, 0, 0], vel: [0, 7500, 0], jd: 2461000, landed: null, ship: { dryKg: 1, fuelKg: 1, thrustN: 1, ispS: 1, cdA: 1 } } as unknown as Parameters<typeof stepJump>[1];
		const j = startJump(s, destinationById('orbit:Moon')!); stepJump(j, s, 1);
		expect(s.pos[1]).toBeCloseTo(7500, 0);
	});
});
