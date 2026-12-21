// src/lib/fly/update.ts - "is there a newer version on GitHub?" Asks the public releases API at most once a day (about 1 KB),
// never downloads anything, and does nothing offline. Turn it off with localStorage 'fly.update.off' = '1'.
export const REPO = 'gee-highness/gmd';
export const RELEASES_API = `https://api.github.com/repos/${REPO}/releases/latest`;
export const CACHE_KEY = 'fly.update.v1', OFF_KEY = 'fly.update.off', EVERY_MS = 24 * 3600 * 1000;
export interface UpdateInfo { checkedAt: number; latest: string | null; url: string | null; newer: boolean }

/** "v1.2.3" or "1.2" to [1,2,3]; null if it does not start with numbers. */
export function parseVersion(v: string): number[] | null {
	const m = /^v?(\d+(?:\.\d+)*)/.exec(v.trim()); return m ? m[1]!.split('.').map(Number) : null;
}
/** True when `latest` is a higher version than `current`. A tag that is not a version never counts as newer. */
export function isNewer(latest: string, current: string): boolean {
	const a = parseVersion(latest), b = parseVersion(current); if (!a || !b) return false;
	for (let i = 0; i < Math.max(a.length, b.length); i++) { const x = a[i] ?? 0, y = b[i] ?? 0; if (x !== y) return x > y; }
	return false;
}
type Store = Pick<Storage, 'getItem' | 'setItem'>;
export function cached(store: Store | null): UpdateInfo | null { try { const j = JSON.parse(store?.getItem(CACHE_KEY) ?? 'null') as UpdateInfo | null; return j && typeof j.checkedAt === 'number' ? j : null; } catch { return null; } }
export const updatesOff = (store: Store | null): boolean => { try { return store?.getItem(OFF_KEY) === '1'; } catch { return false; } };

/** Check GitHub (once a day unless `force`). Resolves to the last known answer; never throws. */
export async function checkForUpdate(current: string, store: Store | null, fetcher: typeof fetch | null, now = Date.now(), force = false): Promise<UpdateInfo | null> {
	const old = cached(store);
	if (!force && updatesOff(store)) return old;
	if (!force && old && now - old.checkedAt < EVERY_MS) return { ...old, newer: !!old.latest && isNewer(old.latest, current) };
	if (!fetcher || (typeof navigator !== 'undefined' && navigator.onLine === false)) return old;
	try {
		const r = await fetcher(RELEASES_API, { headers: { Accept: 'application/vnd.github+json' } });
		let info: UpdateInfo;
		if (r.status === 404) info = { checkedAt: now, latest: null, url: null, newer: false }; // no release published yet
		else if (!r.ok) return old;
		else { const j = (await r.json()) as { tag_name?: string; html_url?: string }; const tag = typeof j.tag_name === 'string' ? j.tag_name : null; info = { checkedAt: now, latest: tag, url: typeof j.html_url === 'string' && j.html_url.startsWith(`https://github.com/${REPO}/`) ? j.html_url : `https://github.com/${REPO}/releases`, newer: !!tag && isNewer(tag, current) }; }
		try { store?.setItem(CACHE_KEY, JSON.stringify(info)); } catch { /* storage full */ }
		return info;
	} catch { return old; }
}
