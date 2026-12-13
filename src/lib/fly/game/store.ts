// src/lib/fly/game/store.ts
import { evaluate, newCareer, type Career } from './progress';
import { type StorageLike } from '../settings';
import { CITIES } from '../earth/future/cities';
import { distanceKm } from '../earth/hubs';
import { type Save, migrate, newSave, onLoad } from './career';
import { CAST } from '../npc/cast';
import { newMemory, remember } from '../npc/memory';
import { type Mission, generateJobs } from './missions';

const KEY = 'fly.save.v2';
const store = (): StorageLike | null => { try { return typeof window !== 'undefined' ? window.localStorage : null; } catch { return null; } };

export function loadGame(storage: StorageLike | null = store(), now = Date.now()): Save {
	try { const raw = storage?.getItem(KEY); if (raw) { const s = migrate(JSON.parse(raw)); if (s) return onLoad(s, now); } } catch { /* corrupt save: start fresh */ }
	return newSave(now);
}
export function saveGame(s: Save, storage: StorageLike | null = store(), now = Date.now()): void { s.savedAt = now; try { storage?.setItem(KEY, JSON.stringify(s)); } catch { /* storage full or blocked: the game still runs */ } }

/** The job board of a city dock today: destinations are the 12 nearest other city docks (+ the Moon base id for the far jobs). */
export function boardFor(cityDockId: string, day: number): Mission[] {
	const here = CITIES.find((c) => `${c.id}-dock` === cityDockId) ?? CITIES[0];
	const places = CITIES.filter((c) => c.id !== here.id).map((c) => ({ id: `${c.id}-dock`, distanceKm: distanceKm(here.lat, here.lon, c.lat, c.lon) })).sort((a, b) => a.distanceKm - b.distanceKm).slice(0, 16);
	return generateJobs(cityDockId, places, Math.floor(day), 8);
}

/** Record something the player did so every NPC remembers it (persistent memory in the save). */
export function logEvent(kind: string, detail?: string, amount?: number, witnesses?: string[]): void {
	try { const g = loadGame(), m = g.memory ?? newMemory(); g.memory = remember(m, { day: Math.floor(g.day), kind, detail, amount }, witnesses, CAST.map((n) => n.id)); saveGame(g); } catch { /* no storage */ }
}

/** Update career statistics and achievements; returns achievement ids unlocked now. */
export function careerDo(fn: (c: Career) => void): string[] {
	try { const g = loadGame(), c = g.career ?? newCareer(); fn(c); const fresh = evaluate(c, Math.floor(g.day)); g.career = c; saveGame(g); return fresh; } catch { return []; }
}
