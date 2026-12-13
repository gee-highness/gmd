import { describe, expect, it } from 'vitest';
import { LAUNCH, RECALL, seqAt, totalSeconds } from './launchseq';
describe('launch sequence', () => {
	it('runs bay to pad', () => { expect(seqAt(LAUNCH, 0).id).toBe('warn'); expect(seqAt(LAUNCH, 3).id).toBe('inspect'); const e = seqAt(LAUNCH, 999); expect(e.done).toBe(true); expect(e.lift).toBe(1); expect(e.rail).toBe(1); });
	it('lift and rail are monotonic', () => { let l = 0, r = 0; for (let t = 0; t < totalSeconds(LAUNCH); t += 0.1) { const s = seqAt(LAUNCH, t); expect(s.lift).toBeGreaterThanOrEqual(l - 1e-9); expect(s.rail).toBeGreaterThanOrEqual(r - 1e-9); l = s.lift; r = s.rail; } });
	it('fuel line retracts before lift', () => { const s = seqAt(LAUNCH, 3 + 2 + 1.5 + 0.1); expect(s.id).toBe('lift'); expect(s.fuel).toBe(0); });
	it('recall reverses', () => { expect(RECALL[0].id).toBe('pad'); expect(RECALL[RECALL.length - 1].id).toBe('warn'); expect(totalSeconds(RECALL)).toBe(totalSeconds(LAUNCH)); });
});
