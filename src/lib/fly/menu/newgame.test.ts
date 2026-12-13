import { describe, expect, it } from 'vitest';
import { canStart, cleanCallsign, controlsDone, newDraft, summary, validate } from './newgame';
const hubs = ['mbabane', 'canaveral'];
describe('new game', () => {
	it('cleans callsigns', () => { expect(cleanCallsign('  Ace   <b>Pilot</b> ')).toBe('Ace bPilotb'); expect(cleanCallsign('x'.repeat(40)).length).toBe(16); expect(cleanCallsign('Zodwa-Ngwenya')).toBe('Zodwa-Ngwenya'); });
	it('refuses until complete', () => { const d = newDraft(); expect(validate(d, hubs).length).toBe(2); expect(canStart({ ...d, callsign: 'Zo', controlsChecked: true }, hubs)).toBe(true); });
	it('rejects unknown hub', () => { expect(canStart({ ...newDraft('nowhere'), callsign: 'Zo', controlsChecked: true }, hubs)).toBe(false); });
	it('summary and controls', () => { expect(summary({ ...newDraft(), callsign: 'Zo' })).toContain('2500 credits to start'); expect(controlsDone(['throttle', 'pitch', 'yaw', 'roll'])).toBe(false); expect(controlsDone(['throttle', 'pitch', 'yaw', 'roll', 'map'])).toBe(true); });
});
