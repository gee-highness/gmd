import { describe, expect, it } from 'vitest';
import { REGIONS, blankOrganic, defaultCyber, machineLevel, sanitizeCyber, toggleRegion, withLevel } from './catalog';

describe('flesh and machine parts', () => {
	it('runs from all flesh to only the head organic', () => {
		const c = defaultCyber();
		expect(machineLevel(withLevel(c, 0))).toBe(0);
		expect(machineLevel(withLevel(c, REGIONS.length))).toBe(REGIONS.length);
		expect(withLevel(c, REGIONS.length).organic).toEqual([]);
	});
	it('turns legs to machine first and the neck last', () => {
		const o = withLevel(defaultCyber(), 2).organic;
		expect(o).not.toContain('legL'); expect(o).not.toContain('legR'); expect(o).toContain('neck');
	});
	it('empties hardware that sits on flesh', () => {
		const c = blankOrganic({ ...defaultCyber(), chest: 'frame', shoulders: 'ball', back: 'frame', organic: ['chest', 'armL'] });
		expect(c.chest).toBe(''); expect(c.shoulders).toBe(''); expect(c.back).toBe(''); expect(c.armL).toBe('');
	});
	it('toggles one part and survives sanitising', () => {
		const c = toggleRegion(defaultCyber(), 'armR');
		expect(sanitizeCyber(JSON.parse(JSON.stringify(c))).organic).toEqual(['armR']);
		expect(sanitizeCyber({}).organic).toEqual([]);
	});
});
