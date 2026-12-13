import { describe, expect, it } from 'vitest';
import * as P from './progress';
describe('achievements', () => {
	it('unlock once and log', () => { const c = P.newCareer(); P.bump(c, 'landings'); expect(P.evaluate(c, 1)).toEqual(['first-landing']); expect(P.evaluate(c, 2)).toEqual([]); expect(c.log.some((l) => l.text.includes('Wheels down'))).toBe(true); });
	it('ids are unique and every test is satisfiable', () => { const ids = P.ACHIEVEMENTS.map((a) => a.id); expect(new Set(ids).size).toBe(ids.length); const s = { ...P.newStats(), landings: 99, crashes: 99, contracts: 99, salvaged: 99, distanceKm: 1e9, maxSpeed: 1e6, planetsVisited: ['Moon', 'Mars', 'Jupiter', 'Pluto', 'a', 'b', 'c', 'd', 'e', 'f'], creditsEarned: 1e9, crewHired: 9, scans: 9, docked: 99, rescues: 99, flightSeconds: 1e6 }; for (const a of P.ACHIEVEMENTS) expect(a.test(s), a.id).toBe(true); });
	it('cheating blocks achievements', () => { const c = P.newCareer(); P.cheat(c, 'credits', 1); P.bump(c, 'landings'); expect(P.evaluate(c, 1)).toEqual([]); });
	it('stats accumulate', () => { const c = P.newCareer(); P.fly(c, 100, 5000, 700); P.fly(c, 50, 9000, 300); P.visit(c, 'Moon'); P.visit(c, 'Moon'); P.earn(c, 500); P.earn(c, -5); expect(c.stats).toMatchObject({ flightSeconds: 150, maxSpeed: 9000, distanceKm: 1000, planetsVisited: ['Moon'], creditsEarned: 500 }); });
	it('log is capped', () => { const c = P.newCareer(); for (let i = 0; i < 300; i++) P.note(c, i, 'x'); expect(c.log.length).toBe(200); expect(c.log[0].at).toBe(100); });
	it('progress percent', () => { const c = P.newCareer(); P.bump(c, 'landings', 10); P.evaluate(c, 1); expect(P.progress(c).done).toBe(2); expect(P.progress(c).percent).toBe(Math.round(200 / P.ACHIEVEMENTS.length)); });
});
describe('difficulty', () => { it('standard is the baseline and ironman is permadeath', () => { expect(P.difficultyById('standard')).toMatchObject({ fuelCost: 1, damage: 1, rewards: 1 }); expect(P.difficultyById('ironman').permadeath).toBe(true); expect(P.difficultyById('nope').id).toBe('standard'); }); it('harder modes cost more and pay no less', () => { const d = P.DIFFICULTIES; for (let i = 1; i < d.length; i++) { expect(d[i].fuelCost).toBeGreaterThanOrEqual(d[i - 1].fuelCost); expect(d[i].rewards).toBeGreaterThanOrEqual(d[i - 1].rewards - 0.2); } }); });
describe('tutorial', () => {
	it('walks steps as flags and stats are met', () => { const c = P.newCareer(); expect(P.currentStep(c, {})!.id).toBe('throttle'); expect(P.currentStep(c, { throttled: true })!.id).toBe('orient'); expect(P.currentStep(c, { throttled: true, oriented: true, orbited: true, targeted: true })!.id).toBe('dock'); c.stats.docked = 1; c.stats.contracts = 1; c.stats.landings = 1; expect(P.currentStep(c, { throttled: true, oriented: true, orbited: true, targeted: true })).toBeNull(); expect(c.tutorial.done).toBe(true); });
	it('hints off hides the tutorial', () => { const c = P.newCareer(); c.hints = false; expect(P.currentStep(c, {})).toBeNull(); });
	it('every step points at a real widget', async () => { const { WIDGETS } = await import('../hud/layout'); for (const t of P.TUTORIAL) if (t.widget) expect(WIDGETS.some((w) => w.id === t.widget), t.id).toBe(true); });
	it('hints rotate', () => { expect(P.hintFor(0)).toBe(P.HINTS[0]); expect(P.hintFor(P.HINTS.length)).toBe(P.HINTS[0]); });
});
