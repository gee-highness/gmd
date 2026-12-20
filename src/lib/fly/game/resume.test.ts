import { describe, expect, it } from 'vitest';
import { SPOT_KEY, clearSpot, loadSpot, parseSpot, requestResume, saveSpot, takeResume, type EarthSpot, type SpaceSpot } from './resume';

const mem = () => { const m = new Map<string, string>(); return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }; };
const earth: EarthSpot = { scene: 'earth', stage: 'surface', pos: [6378137, 0, 0], vel: [0, 0, 0], q: [0, 0, 0, 1], flightMode: false, gear: true, landed: true, propellant: 100, walker: { x: 3, z: -4, yaw: 1, pitch: 0 }, home: { lat: -0.02, lon: 0.64, heading: 90 }, timeOffsetMs: 0 };
const moon: SpaceSpot = { scene: 'space', stage: 'walk', ref: 'Moon', pos: [1737400, 0, 0], vel: [0, 0, 0], jd: 2461000, landed: { lat: 1, lon: 2 }, att: [0, 0, 0, 1], fuelKg: 50, walker: { x: 1, y: 0, z: 2, yaw: 0, pitch: 0, vx: 0, vy: 0, vz: 0 } };

describe('the spot you left', () => {
	it('comes back exactly, on Earth and on the Moon', () => {
		const s = mem();
		saveSpot(earth, s); expect(loadSpot(s)).toEqual(earth);
		saveSpot(moon, s); expect(loadSpot(s)).toEqual(moon);
		clearSpot(s); expect(loadSpot(s)).toBeNull();
	});
	it('refuses anything that would throw the ship into nowhere', () => {
		const s = mem();
		saveSpot({ ...earth, pos: [Number.NaN, 0, 0] }, s); expect(s.m.has(SPOT_KEY)).toBe(false);
		expect(parseSpot(JSON.stringify({ ...earth, pos: [0, 0, 0] }))).toBeNull();
		expect(parseSpot(JSON.stringify({ ...moon, att: [0, 0, 1] }))).toBeNull();
		expect(parseSpot('{oops')).toBeNull();
		expect(parseSpot(JSON.stringify({ scene: 'mars' }))).toBeNull();
	});
	it('is handed to the matching scene once', () => {
		requestResume(moon);
		expect(takeResume('earth')).toBeNull();
		expect(takeResume('space')).toEqual(moon);
		expect(takeResume('space')).toBeNull();
	});
});
