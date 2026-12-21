import { describe, expect, it } from 'vitest';
import { jumpEnvelope } from './quantumFx';

describe('jump screen effects', () => {
	it('flashes as the drive engages and as it drops out, then settles', () => {
		expect(jumpEnvelope('jump', 0, 8).flash).toBeGreaterThan(0.7);
		expect(jumpEnvelope('jump', 3, 8).flash).toBeLessThan(0.01);
		expect(jumpEnvelope('arrived', 0, 0).flash).toBeGreaterThan(0.6);
		expect(jumpEnvelope('arrived', 2.9, 0).flash).toBeLessThan(0.05);
		expect(jumpEnvelope('none', 1, 0)).toEqual({ flash: 0, fov: 0, shake: 0 });
	});
	it('the view stretches on engaging and snaps tighter on dropping out', () => {
		expect(jumpEnvelope('jump', 0.01, 8).fov).toBeGreaterThan(10);
		expect(jumpEnvelope('arrived', 0.01, 0).fov).toBeLessThan(-5);
	});
	it('the hull shudders more as the spool nears its end', () => {
		expect(jumpEnvelope('spool', 2.5, 0).shake).toBeGreaterThan(jumpEnvelope('spool', 0.2, 0).shake);
	});
});
