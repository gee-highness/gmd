import { describe, expect, it } from 'vitest';
import { ambienceMix, createSoundscape } from './soundscape';

describe('soundscape', () => {
	it('moves from room tone to open air as the lift climbs', () => {
		expect(ambienceMix('vault').wind).toBe(0);
		expect(ambienceMix('lift', 0).motor).toBeGreaterThan(0);
		expect(ambienceMix('lift', 1).wind).toBeCloseTo(ambienceMix('surface').wind);
		expect(ambienceMix('lift', 1).echo).toBe(0);
		expect(Object.values(ambienceMix('seat')).every((v) => v === 0)).toBe(true);
	});
	it('is silent and safe without Web Audio', () => { const s = createSoundscape(); s.step('metal'); s.ambience('vault'); s.alarm()(); s.dispose(); });
});
