// src/lib/fly/game/savefile.ts
// Export/import of a save as a checksummed JSON file, with corruption detection and backup slots (docs/fly/TODO P0).
import { migrate, type Save } from './career';
const sum = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16).padStart(8, '0'); };
export const exportSave = (s: Save): string => { const body = JSON.stringify(s); return JSON.stringify({ app: 'umoya-fly', check: sum(body), body }); };
export function importSave(text: string): { save?: Save; error?: string } {
	let o: { app?: string; check?: string; body?: string }; try { o = JSON.parse(text); } catch { return { error: 'Not a save file' }; }
	if (o.app !== 'umoya-fly' || typeof o.body !== 'string' || typeof o.check !== 'string') return { error: 'Not a save file' };
	if (sum(o.body) !== o.check) return { error: 'Save file is damaged' };
	let raw: unknown; try { raw = JSON.parse(o.body); } catch { return { error: 'Save file is damaged' }; }
	const s = migrate(raw); return s ? { save: s } : { error: 'Save is from a newer version' };
}
/** Rotating backups: keep the last `n` serialised saves, newest first. */
export const pushBackup = (list: string[], s: Save, n = 3) => [exportSave(s), ...list].slice(0, n);
