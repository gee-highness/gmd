// src/lib/fly/game/launchseq.ts
// The Vault automation sequence: from the bay to the pad, then the reverse for recall. Pure timeline so it costs nothing on low tiers (docs/fly/TODO P9).
export interface Step { id: string; label: string; seconds: number; /** elevator height 0..1 */ lift: number; /** inspection arm 0..1 */ arm: number; /** fuel line connected 0..1 */ fuel: number; /** hatch/roof iris 0..1 */ iris: number; /** ship position on rail 0..1 (bay → pad) */ rail: number }
export const LAUNCH: Step[] = [
	{ id: 'warn', label: 'Hatch warning: stand clear', seconds: 2, lift: 0, arm: 0, fuel: 1, iris: 0, rail: 0 },
	{ id: 'inspect', label: 'Robotic arm inspection', seconds: 3, lift: 0, arm: 1, fuel: 1, iris: 0, rail: 0 },
	{ id: 'retract', label: 'Fuel line retract', seconds: 1.5, lift: 0, arm: 0, fuel: 0, iris: 0, rail: 0 },
	{ id: 'hatch', label: 'Hatch opening: stand clear', seconds: 2.5, lift: 0, arm: 0, fuel: 0, iris: 1, rail: 0 },
	{ id: 'lift', label: 'Elevator rising', seconds: 5, lift: 1, arm: 0, fuel: 0, iris: 1, rail: 0 },
	{ id: 'settle', label: 'Locked flush with the deck', seconds: 1, lift: 1, arm: 0, fuel: 0, iris: 1, rail: 0 },
	{ id: 'sled', label: 'Rolling out to the pad', seconds: 3, lift: 1, arm: 0, fuel: 0, iris: 1, rail: 1 },
	{ id: 'pad', label: 'On the pad: clear to launch', seconds: 1.5, lift: 1, arm: 0, fuel: 0, iris: 1, rail: 1 },
];
export const RECALL: Step[] = [...LAUNCH].reverse().map((s) => ({ ...s, label: s.label.replace('Hatch warning: stand clear', 'Bay sealed').replace('On the pad: clear to launch', 'Pad capture') }));
export const totalSeconds = (seq: Step[]) => seq.reduce((a, s) => a + s.seconds, 0);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => t * t * (3 - 2 * t);
/** State at time t seconds: interpolates between the previous step's end values and this step's. */
export function seqAt(seq: Step[], t: number): Step & { index: number; done: boolean; progress: number } {
	let acc = 0, prev = seq[0];
	for (let i = 0; i < seq.length; i++) {
		const st = seq[i]; if (t < acc + st.seconds) { const u = ease((t - acc) / st.seconds); const m = (k: 'lift' | 'arm' | 'fuel' | 'iris' | 'rail') => lerp(i === 0 ? st[k] : prev[k], st[k], u);
			return { ...st, lift: m('lift'), arm: m('arm'), fuel: m('fuel'), iris: m('iris'), rail: m('rail'), index: i, done: false, progress: t / totalSeconds(seq) }; }
		acc += st.seconds; prev = st;
	}
	return { ...seq[seq.length - 1], index: seq.length - 1, done: true, progress: 1 };
}
