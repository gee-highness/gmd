import { describe, expect, it } from 'vitest';
import { newSave } from './career';
import { FLEET } from './fleet';
import { unlockFleet } from './unlock';

describe('the whole fleet', () => {
	it('is owned and fuelled, once', () => {
		const s = newSave(0);
		expect(unlockFleet(s)).toBe(true);
		for (const f of FLEET) { expect(s.hangar.owned).toContain(f.id); expect(s.hangar.fuel[f.id]).toBeGreaterThan(0); }
		expect(s.hangar.owned.length).toBe(FLEET.length);
		expect(unlockFleet(s)).toBe(false);
	});
});
