import { describe, expect, it } from 'vitest';
import { ENTRIES, discover, entryById, knowledgeOf, newCodex, progress } from './codex';
describe('codex', () => {
	it('links resolve and every entry is reachable from a trigger', () => { for (const e of ENTRIES) { expect(e.on.length).toBeGreaterThan(0); for (const l of e.links) expect(entryById(l)).toBeTruthy(); } });
	it('start leaves a rumor; visiting reveals and spreads rumors', () => {
		const c = newCodex(); expect(knowledgeOf(c, 'sol')).toBe('rumor'); expect(knowledgeOf(c, 'mars')).toBe('unknown');
		discover(c, 'start'); expect(knowledgeOf(c, 'sol')).toBe('known'); expect(knowledgeOf(c, 'mars')).toBe('rumor');
		const ch = discover(c, 'visit:Mars'); expect(ch.map((e) => e.id)).toEqual(['mars']); expect(knowledgeOf(c, 'olympus')).toBe('rumor'); expect(knowledgeOf(c, 'jupiter')).toBe('rumor');
	});
	it('is idempotent and counts progress', () => { const c = newCodex(); discover(c, 'start'); expect(discover(c, 'start')).toEqual([]); expect(progress(c).known).toBe(1); expect(progress(c).total).toBe(ENTRIES.length); });
});
