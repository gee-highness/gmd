import { describe, expect, it } from 'vitest';
import { clipsFor } from './junoVoice';

const index = { 'land here ?': 'ask.mp3', 'land here': 'said.mp3', 'fuel is low': 'fuel.mp3' };

describe("Juno's clips", () => {
	it('asks a question with the recorded question, whole', () => {
		expect(clipsFor('Land here?', index)).toEqual(['ask.mp3']);
		expect(clipsFor('Fuel is low. Land here?', index)).toEqual(['fuel.mp3', 'ask.mp3']);
	});
	it('says the same words flat when they are not a question', () => {
		expect(clipsFor('Land here.', index)).toEqual(['said.mp3']);
	});
});
