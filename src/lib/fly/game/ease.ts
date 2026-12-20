// src/lib/fly/game/ease.ts
// One switch: relaxed (no damage, no attacks, a crash takes you back ten seconds) or realistic.
const KEY = 'fly.relaxed.v1';
let cache: boolean | null = null;
export function isRelaxed(): boolean {
	if (cache === null) { try { cache = typeof window !== 'undefined' && window.localStorage.getItem(KEY) === '1'; } catch { cache = false; } }
	return cache;
}
export function setRelaxed(on: boolean): void { cache = on; try { window.localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* blocked */ } }
