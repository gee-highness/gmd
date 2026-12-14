import { describe, expect, it } from 'vitest';
import { forScreen, nextStep, progress, search, TOPICS } from './help';
describe('help', () => {
	it('per screen and search', () => { expect(forScreen('crash').map((t) => t.id)).toContain('insurance'); expect(search('landing hard').map((t) => t.id)).toEqual(['land']); expect(search('')).toBe(TOPICS); expect(search('zzzz')).toEqual([]); });
	it('tutorial', () => { expect(nextStep([])).toBe('throttle'); expect(nextStep(['throttle', 'steer'])).toBe('map'); expect(progress(['throttle', 'map'])).toBe(40); expect(nextStep(['throttle', 'steer', 'map', 'land', 'band'])).toBeNull(); });
});
