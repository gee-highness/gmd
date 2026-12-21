// src/lib/fly/wrist/junoVoice.ts - Wren speaks, in Emma's recorded voice (docs/fly/voices/generate_juno.py makes the clips, offline).
// A fixed line has its own clip. A changing one ("Earth, 400 m up, 120 m/s") is stitched from recorded sentences, phrases, words and
// numbers, so every reply is heard in the same voice. Nothing is fetched from outside; if the clips are missing she is simply silent.
import { loadSettings } from '../settings';

export type Index = Record<string, string>;

export const normText = (t: string): string => t.toLowerCase().replace(/’/g, "'").replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();

const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

/** A question keeps its mark: its clip is recorded whole, with a question's tune. */
const keyOf = (t: string): string => normText(t) + (/\?\s*$/.test(t) ? ' ?' : '');

/** A whole number in words, one clip a word. */
export function numberWords(n: number): string[] {
	n = Math.floor(Math.abs(n));
	if (n < 20) return [ONES[n]!];
	if (n < 100) return [TENS[Math.floor(n / 10)]!, ...(n % 10 ? [ONES[n % 10]!] : [])];
	if (n < 1000) return [ONES[Math.floor(n / 100)]!, 'hundred', ...(n % 100 ? numberWords(n % 100) : [])];
	if (n < 1_000_000) return [...numberWords(n / 1000), 'thousand', ...(n % 1000 ? numberWords(n % 1000) : [])];
	return [...numberWords(n / 1_000_000), 'million', ...(n % 1_000_000 >= 1000 ? numberWords(n % 1_000_000) : [])];
}

const UNITS: [RegExp, string][] = [
	[/(\d)\s*km\/s\b/g, '$1 kilometres per second'], [/(\d)\s*m\/s\b/g, '$1 metres per second'], [/(\d)\s*km\b/g, '$1 kilometres'],
	[/(\d)\s*m\b/g, '$1 metres'], [/(\d)\s*%/g, '$1 percent'], [/(\d)\s*°/g, '$1 degrees'], [/(\d)\s*t\b/g, '$1 tonnes'], [/(\d)\s*cr\b/g, '$1 credits'],
];
/** Units and figures written the way they are said: "1.5 km" → "one point five kilometres". */
export function spoken(text: string): string {
	let t = text.replace(/(\d),(?=\d{3}\b)/g, '$1');
	for (const [re, to] of UNITS) t = t.replace(re, to);
	return t.replace(/-(?=\d)/g, ' minus ').replace(/(\d+)\.(\d+)/g, (_, a: string, b: string) => `${numberWords(+a).join(' ')} point ${b.split('').map((d) => ONES[+d]).join(' ')}`).replace(/\d+/g, (d) => numberWords(+d).join(' '));
}

/** The clips that say `text`: the longest recorded stretches first, falling back to single words; a word with no clip is left out. */
export function clipsFor(text: string, index: Index): string[] {
	const whole = index[keyOf(text)];
	if (whole) return [whole];
	const out: string[] = [];
	for (const sentence of spoken(text).split(/(?<=[.!?:])\s+|\s+·\s+/)) {
		const asked = index[keyOf(sentence)];
		if (asked) { out.push(asked); continue; }
		const words = normText(sentence).split(' ').filter(Boolean);
		for (let i = 0; i < words.length;) {
			let j = words.length;
			while (j > i && !index[words.slice(i, j).join(' ')]) j--;
			if (j > i) { out.push(index[words.slice(i, j).join(' ')]!); i = j; } else i++;
		}
	}
	return out;
}

const BASE = '/fly/voice/juno/';
let index: Promise<Index> | null = null, turn = 0, playing: HTMLAudioElement | null = null;
const load = () => (index ??= fetch(`${BASE}index.json`).then((r) => (r.ok ? (r.json() as Promise<Index>) : {})).catch(() => ({})));

export function hush(): void { turn++; playing?.pause(); playing = null; }

/** Say it. A new line cuts off the one before. Silent when the game is muted. */
export async function junoSay(text: string): Promise<void> {
	if (typeof window === 'undefined') return;
	hush();
	const mine = turn, s = loadSettings();
	if (s.audioMuted) return;
	const clips = clipsFor(text, await load());
	for (const clip of clips) {
		if (mine !== turn) return;
		const a = new Audio(BASE + clip);
		a.volume = Math.min(1, Math.max(0, s.audioVolume ?? 0.6) * 1.4 * Math.min(1, Math.max(0, s.voiceVolume ?? 0.6)));
		playing = a;
		await new Promise<void>((done) => { a.onended = () => done(); a.onerror = () => done(); a.onpause = () => done(); a.play().catch(() => done()); }); /* the browser may refuse sound until the first key or click */
	}
}
