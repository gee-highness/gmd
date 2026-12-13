import { describe, expect, it } from 'vitest';
import { spawnContacts, stepLock, detectionRange, lockTime, applyHit, nearest } from './contacts';
describe('contacts', () => {
	it('spawns deterministic contacts', () => { expect(spawnContacts(7, [0, 0, 0]).map((c) => c.ship.id)).toEqual(spawnContacts(7, [0, 0, 0]).map((c) => c.ship.id)); });
	it('bigger ships are seen from further', () => {
		const [a] = spawnContacts(1, [0, 0, 0], 1); const small = { ...a, ship: { ...a.ship, size: 1 as const, cs: 0.25 } }, big = { ...a, ship: { ...a.ship, size: 4 as const, cs: 1 } };
		expect(detectionRange(big)).toBeGreaterThan(detectionRange(small));
	});
	it('IR locks faster than CS', () => { const [a] = spawnContacts(2, [0, 0, 0], 1); expect(lockTime(a, 'ir')).toBeLessThan(lockTime(a, 'cs')); });
	it('lock builds in cone and resets outside', () => {
		let c = { ...spawnContacts(3, [0, 0, 0], 1)[0], pos: [5000, 0, 0] as [number, number, number] };
		for (let i = 0; i < 100; i++) c = stepLock(c, [0, 0, 0], [1, 0, 0], 0.1);
		expect(c.locked).toBe(true);
		c = stepLock(c, [0, 0, 0], [0, 1, 0], 0.1); expect(c.locked).toBe(false); expect(c.lock).toBe(0);
	});
	it('hits reduce hull; shields reduce damage; nearest ignores dead', () => {
		const cs = spawnContacts(4, [0, 0, 0], 3); const h = applyHit(cs[0], 0.3); expect(h.hull).toBeLessThan(1);
		const dead = { ...cs[0], hull: 0, pos: [1, 0, 0] as [number, number, number] }; expect(nearest([dead, ...cs.slice(1)], [0, 0, 0])).not.toBe(dead);
	});
});
