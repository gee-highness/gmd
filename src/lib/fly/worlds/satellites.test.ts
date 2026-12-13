import { describe, expect, it } from 'vitest';
import { SATELLITES, byKind, satsAt, totalObjects } from './satellites';
import { BODIES } from './bodies';
describe('satellite catalogue', () => {
	it('ids unique; bodies exist; both eras present', () => { expect(new Set(SATELLITES.map((s) => s.id)).size).toBe(SATELLITES.length); const ids = new Set<string>([...BODIES.map((b) => b.id), 'Sun']); for (const s of SATELLITES) expect(ids.has(s.body)).toBe(true); expect(SATELLITES.some((s) => s.era === 'real')).toBe(true); expect(SATELLITES.some((s) => s.era === 'future')).toBe(true); });
	it('queries', () => { expect(satsAt('Earth').length).toBeGreaterThan(5); expect(byKind('station').length).toBeGreaterThan(3); expect(totalObjects()).toBeGreaterThan(30000); });
});
