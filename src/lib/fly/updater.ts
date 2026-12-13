// Update channel (R15): the code is present but OFF by default and never runs unless the player enables it. Only compares versions; downloading is a shell concern.
export interface UpdateConfig { enabled: boolean; url: string }
export const DEFAULT_UPDATE: UpdateConfig = { enabled: false, url: '' };
export const newer = (a: string, b: string): boolean => { const p = (v: string) => v.split('.').map((n) => parseInt(n, 10) || 0); const [x, y] = [p(a), p(b)]; for (let i = 0; i < 3; i++) { if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0); } return false; };
/** Returns the newer version string, or null. Does nothing (no request) while disabled. */
export async function checkForUpdate(cfg: UpdateConfig, current: string, fetcher: typeof fetch = fetch): Promise<string | null> {
	if (!cfg.enabled || !cfg.url) return null; try { const r = await fetcher(cfg.url); const j = (await r.json()) as { version?: string }; return j.version && newer(j.version, current) ? j.version : null; } catch { return null; }
}
