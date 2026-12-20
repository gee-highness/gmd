import { describe, expect, it } from 'vitest';
import { chapterOf, regulars } from './dockside';
describe('dockside regulars', () => {
	it('are stable per hub and tell a longer story the more you visit', () => {
		const a = regulars('hub-mbabane', 0), b = regulars('hub-mbabane', 20);
		expect(a.map((r) => r.name)).toEqual(b.map((r) => r.name)); expect(a[0].line).not.toBe(b[0].line); expect(b.every((r) => r.chapter === 4)).toBe(true);
		expect(chapterOf(3)).toBe(1); expect(new Set(a.map((r) => r.role)).size).toBe(3);
	});
});
