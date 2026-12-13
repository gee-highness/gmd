import { describe, expect, it } from 'vitest';
import { exportSave, importSave, pushBackup } from './savefile';
import { newSave } from './career';
describe('save file', () => {
	it('round trips', () => { const s = newSave(1); s.credits = 1234; expect(importSave(exportSave(s)).save?.credits).toBe(1234); });
	it('detects tampering, junk and wrong files', () => { const t = exportSave(newSave(1)).replace('5000', '9999'); expect(importSave(t).error).toBe('Save file is damaged'); expect(importSave('{{').error).toBe('Not a save file'); expect(importSave('{"a":1}').error).toBe('Not a save file'); });
	it('keeps three backups newest first', () => { let b: string[] = []; for (let i = 0; i < 5; i++) { const s = newSave(i); s.credits = 100 + i; b = pushBackup(b, s); } expect(b.length).toBe(3); expect(importSave(b[0]).save?.credits).toBe(104); });
});
