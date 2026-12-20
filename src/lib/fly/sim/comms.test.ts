import { describe, expect, it } from 'vitest';
import { spawnContacts } from './contacts';
import { hail, ping, pingRange } from './comms';

describe('ping and comms', () => {
	const cs = spawnContacts(7, [0, 0, 0], 8);
	it('pings only what the scanner reaches, nearest first', () => {
		const got = ping(cs, 1); expect(got.every((c) => Math.hypot(...c.pos) <= pingRange(1))).toBe(true);
		expect(ping(cs, 3).length).toBeGreaterThanOrEqual(got.length);
		for (let i = 1; i < got.length; i++) expect(Math.hypot(...got[i].pos)).toBeGreaterThanOrEqual(Math.hypot(...got[i - 1].pos));
	});
	it('hails the selected ship, or nobody when the sky is empty', () => {
		const r = hail(cs, cs[2].id)!; expect(r.from).toBe(cs[2].ship.name); expect(r.text.length).toBeGreaterThan(3); expect(r.delay).toBeGreaterThan(0);
		expect(hail([], null)).toBeNull();
	});
});
