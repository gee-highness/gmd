// Seeded RNG (mulberry32) and fixed-step accumulator: the determinism rules of ADR-005.
export interface Rng { next(): number; int(n: number): number; pick<T>(a: readonly T[]): T; state(): number }
export function rng(seed: number): Rng { let a = seed >>> 0; const next = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; return { next, int: (n) => Math.floor(next() * n), pick: (arr) => arr[Math.floor(next() * arr.length)], state: () => a }; }
export const STEP = 1 / 120;
/** Run `fn` in whole fixed steps; returns the leftover time to carry. Capped so a long frame cannot spiral. */
export function fixedSteps(acc: number, dt: number, fn: (h: number) => void, maxSteps = 240): number { acc += dt; let n = 0; while (acc >= STEP && n++ < maxSteps) { fn(STEP); acc -= STEP; } return n >= maxSteps ? 0 : acc; }
/** Tiny typed event bus. */
export function bus<E extends Record<string, unknown>>() { const m = new Map<keyof E, Set<(p: never) => void>>(); return { on<K extends keyof E>(k: K, f: (p: E[K]) => void) { (m.get(k) ?? m.set(k, new Set()).get(k)!).add(f as (p: never) => void); return () => m.get(k)?.delete(f as (p: never) => void); }, emit<K extends keyof E>(k: K, p: E[K]) { m.get(k)?.forEach((f) => (f as (p: E[K]) => void)(p)); } }; }
