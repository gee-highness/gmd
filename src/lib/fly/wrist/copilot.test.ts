import { describe, expect, it } from 'vitest';
import { findDestination, offerFor, parseCommand, type CoState } from './copilot';

const base: CoState = { landed: false, agl: 5000, speed: 100, climb: 0, inOrbit: false, nose: 0, body: 'Earth', facing: null, idle: 0, fuel: 1, hull: 1, busy: false };
const offer = (p: Partial<CoState>) => offerFor({ ...base, ...p });

describe('co-pilot offers', () => {
	it('matches what the ship is doing', () => {
		expect(offer({ landed: true, agl: 0, speed: 0 })?.act).toEqual({ type: 'liftoff' });
		expect(offer({ climb: 200, nose: 0.9 })?.act).toEqual({ type: 'orbit' });
		expect(offer({ agl: 200_000, inOrbit: true, facing: 'Mars' })?.act).toEqual({ type: 'jump', dest: 'orbit:Mars' });
		expect(offer({ agl: 120, speed: 8, climb: -2 })?.act).toEqual({ type: 'land' });
		expect(offer({ agl: 200_000, inOrbit: true, idle: 30 })?.act).toEqual({ type: 'map' });
		expect(offer({})).toBeNull();
	});
	it('puts a coming crash first and takes over only when nearly too late', () => {
		expect(offer({ agl: 1500, climb: -100 })).toMatchObject({ id: 'sink', urgent: false });
		expect(offer({ agl: 500, climb: -100 })?.urgent).toBe(true);
	});
	it('stays quiet when asked: dismissed offers, warnings only, or silent', () => {
		expect(offerFor({ ...base, landed: true }, 'guide', new Set(['liftoff']))).toBeNull();
		expect(offerFor({ ...base, landed: true }, 'warn')).toBeNull();
		expect(offerFor({ ...base, fuel: 0.05 }, 'warn')?.id).toBe('fuel');
		expect(offerFor({ ...base, fuel: 0.05 }, 'silent')).toBeNull();
	});
});

describe('co-pilot commands', () => {
	it('understands plain orders', () => {
		expect(parseCommand('Take me to Mars')).toEqual({ type: 'jump', dest: findDestination('mars')!.id });
		expect(parseCommand('jump to the Moon')).toEqual({ type: 'jump', dest: findDestination('moon')!.id });
		for (const [text, type] of [['land', 'land'], ['orbit', 'orbit'], ['slow down', 'slow'], ['where am I?', 'where'], ['lift off', 'liftoff'], ['my controls', 'stop']] as const) expect(parseCommand(text)?.type, text).toBe(type);
		expect(findDestination('tycho')?.name).toContain('Tycho');
	});
	it('says nothing it does not understand', () => {
		expect(parseCommand('sing me a song')).toBeNull();
		expect(parseCommand('take me to Narnia')).toBeNull();
	});
});
