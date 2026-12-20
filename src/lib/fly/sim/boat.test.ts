import { afterAll, describe, expect, it } from 'vitest';
import { clearEarthMap, setEarthMap } from '../worlds/earthMap';
import { radiusOf, norm, unit } from '../worlds/frames';
import { isWater, stepSpace, surfaceOf, surfacePoint, groundVelocity, type SpaceState } from './spaceflight';
import { deepSpaceShip } from './handoff';

// an all-sea picture: every pixel a dark ocean blue
const W = 64, H = 32, px = new Uint8Array(W * H * 4);
for (let i = 0; i < W * H; i++) { px[i * 4] = 10; px[i * 4 + 1] = 40; px[i * 4 + 2] = 90; px[i * 4 + 3] = 255; }

const floating = (): SpaceState => {
	const jd = 2461394, pos = surfacePoint('Earth', jd, 0, -30, 0);
	return { jd, ref: 'Earth', pos, vel: groundVelocity('Earth', jd, pos), ship: { ...deepSpaceShip('kestrel') }, landed: { lat: 0, lon: -30 } };
};

describe('boat behaviour on the sea', () => {
	setEarthMap(px, W, H);
	afterAll(() => clearEarthMap());
	it('knows open water from the picture', () => { expect(isWater('Earth', 0, -30)).toBe(true); expect(isWater('Moon', 0, -30)).toBe(false); });
	it('bobs on the swell and stays afloat with the engine off', () => {
		const s = floating(); stepSpace(s, { dir: [0, 0, 1], throttle: 0 }, 5);
		expect(s.landed).not.toBeNull(); expect(Math.abs(surfaceOf(s)!.alt)).toBeLessThan(1);
	});
	it('sails when pushed along the water, and does not take off', () => {
		const s = floating(), up = unit(s.pos), east = unit([-up[1], up[0], 0]);
		stepSpace(s, { dir: east, throttle: 0.2 }, 20);
		expect(s.landed).not.toBeNull(); expect(surfaceOf(s)!.speed).toBeGreaterThan(3); expect(norm(s.pos)).toBeLessThan(radiusOf('Earth') + 2);
	});
	it('stays put on a calm sea with no thrust: the spin of the planet does not carry it away', () => {
		const s = floating(); stepSpace(s, { dir: [0, 0, 1], throttle: 0 }, 30);
		expect(Math.hypot(s.landed!.lat, s.landed!.lon + 30) * 111_320).toBeLessThan(20);
	});
	it('lifts off when the thrust points up hard enough', () => {
		const s = floating(), up = unit(s.pos);
		const ev = stepSpace(s, { dir: up, throttle: 1 }, 3);
		expect(ev.some((e) => e.type === 'liftoff')).toBe(true); expect(s.landed).toBeNull();
	});
});
