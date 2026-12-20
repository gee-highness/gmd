import { describe, expect, it } from 'vitest';
import { buyModule, buyStation, freeService, has, KINDS, renameStation } from './ownstation';
describe('owning a station', () => {
	it('needs the credits, takes them, and only one station', () => {
		const s: { credits: number; station?: import('./ownstation').OwnedStation } = { credits: 100 };
		expect(buyStation(s, 'hub', 'X')).toMatch(/Needs/); expect(s.credits).toBe(100);
		s.credits = 5_000_000; expect(buyStation(s, 'ring', 'Aurora<script>')).toBeNull();
		expect(s.credits).toBe(5_000_000 - KINDS.find((k) => k.kind === 'ring')!.price); expect(s.station?.name).toBe('Aurorascript'); expect(buyStation(s, 'hub', 'Y')).toMatch(/already/);
	});
	it('fits modules once and gives free services', () => {
		const s = { credits: 5_000_000 } as { credits: number; station?: import('./ownstation').OwnedStation };
		expect(buyModule(s, 'fuel')).toMatch(/first/); buyStation(s, 'hub', ''); expect(s.station?.name).toBe('Home Station');
		expect(freeService(s, 'fuel')).toBe(false); expect(buyModule(s, 'fuel')).toBeNull(); expect(freeService(s, 'fuel')).toBe(true); expect(buyModule(s, 'fuel')).toMatch(/Already/);
		expect(has(s, 'dock')).toBe(true); renameStation(s, 'Nova'); expect(s.station?.name).toBe('Nova');
	});
});
