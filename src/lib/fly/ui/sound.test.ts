import { describe, expect, it } from 'vitest';
import { CUES, cueFor, uiVolume } from './sound';

describe('ui sound pack', () => {
	it('picks a cue from what the control says', () => {
		expect(cueFor({ label: '← Back' })).toBe('back');
		expect(cueFor({ label: 'Close' })).toBe('back');
		expect(cueFor({ label: 'Buy 5,000 cr' })).toBe('confirm');
		expect(cueFor({ label: 'Set course' })).toBe('confirm');
		expect(cueFor({ label: 'Music', pressed: 'false' })).toBe('toggle');
		expect(cueFor({ label: 'Map' })).toBe('click');
		expect(cueFor({ label: 'Buy', disabled: true })).toBeNull();
	});
	it('follows the master and interface buses', () => {
		expect(uiVolume({ master: 0.8, ui: 0.5 })).toBeCloseTo(0.4);
		expect(uiVolume({ master: 0, ui: 1 })).toBe(0);
	});
	it('keeps every cue short and quiet', () => {
		for (const tones of Object.values(CUES)) for (const t of tones) { expect(t.at + t.dur).toBeLessThan(0.25); expect(t.gain).toBeLessThanOrEqual(0.2); }
	});
});
