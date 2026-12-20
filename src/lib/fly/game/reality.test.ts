import { describe, expect, it } from 'vitest';
import { REALITY, byGrade } from './reality';
describe('reality vs fiction', () => {
	it('grades every futurised element', () => {
		expect(byGrade('real').length).toBeGreaterThan(2); expect(byGrade('invented').map((c) => c.topic)).toContain('Torch drives');
		expect(new Set(REALITY.map((c) => c.topic)).size).toBe(REALITY.length); expect(REALITY.every((c) => c.note.length > 10)).toBe(true);
	});
});
