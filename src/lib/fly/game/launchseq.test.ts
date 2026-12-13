import { describe, expect, it } from 'vitest';
import { LAUNCH, RECALL, seqAt, totalSeconds } from './launchseq';
describe('launch sequence', () => {
	it('runs bay to pad', () => { expect(seqAt(LAUNCH, 0).id).toBe('warn'); expect(seqAt(LAUNCH, 3).id).toBe('inspect'); const e = seqAt(LAUNCH, 999); expect(e.done).toBe(true); expect(e.lift).toBe(1); expect(e.rail).toBe(1); });
	it('lift and rail are monotonic', () => { let l = 0, r = 0; for (let t = 0; t < totalSeconds(LAUNCH); t += 0.1) { const s = seqAt(LAUNCH, t); expect(s.lift).toBeGreaterThanOrEqual(l - 1e-9); expect(s.rail).toBeGreaterThanOrEqual(r - 1e-9); l = s.lift; r = s.rail; } });
	it('fuel line retracts before lift', () => { const s = seqAt(LAUNCH, 3 + 2 + 1.5 + 0.1); expect(s.id).toBe('hatch'); expect(s.fuel).toBe(0); });
	it('the hatch is fully open before the platform moves, and the platform settles flush before rolling out', () => { let t = 0; for (const st of LAUNCH) { if (st.id === 'lift') break; t += st.seconds; } const atLiftStart = seqAt(LAUNCH, t + 0.001); expect(atLiftStart.iris).toBeCloseTo(1, 1); expect(atLiftStart.lift).toBeLessThan(0.01); const settle = LAUNCH.findIndex((x) => x.id === 'settle'), sled = LAUNCH.findIndex((x) => x.id === 'sled'); expect(settle).toBeLessThan(sled); expect(LAUNCH[settle].lift).toBe(1); expect(LAUNCH[settle].rail).toBe(0); });
	it('recall reverses', () => { expect(RECALL[0].id).toBe('pad'); expect(RECALL[RECALL.length - 1].id).toBe('warn'); expect(totalSeconds(RECALL)).toBe(totalSeconds(LAUNCH)); });
});
