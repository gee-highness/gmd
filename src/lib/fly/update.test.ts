import { describe, expect, it, vi } from 'vitest';
import { cached, checkForUpdate, isNewer, parseVersion, CACHE_KEY, OFF_KEY } from './update';
const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }; };
const resp = (status: number, body: unknown) => ({ status, ok: status >= 200 && status < 300, json: async () => body }) as unknown as Response;
describe('update check', () => {
	it('reads versions and compares them', () => {
		expect(parseVersion('v1.2.3')).toEqual([1, 2, 3]); expect(parseVersion('nightly')).toBeNull();
		expect(isNewer('v0.2.0', '0.1.0')).toBe(true); expect(isNewer('v0.1.0', '0.1.0')).toBe(false); expect(isNewer('0.1', '0.1.1')).toBe(false); expect(isNewer('v1.0', '0.9.9')).toBe(true); expect(isNewer('nightly', '0.1.0')).toBe(false);
	});
	it('reports a newer release and remembers it for a day', async () => {
		const s = mem(), f = vi.fn(async () => resp(200, { tag_name: 'v0.2.0', html_url: 'https://github.com/gee-highness/gmd/releases/tag/v0.2.0' }));
		const a = await checkForUpdate('0.1.0', s, f as unknown as typeof fetch, 1000); expect(a?.newer).toBe(true); expect(a?.latest).toBe('v0.2.0'); expect(f).toHaveBeenCalledTimes(1);
		const b = await checkForUpdate('0.1.0', s, f as unknown as typeof fetch, 1000 + 3600_000); expect(b?.newer).toBe(true); expect(f).toHaveBeenCalledTimes(1);
		await checkForUpdate('0.1.0', s, f as unknown as typeof fetch, 1000 + 25 * 3600_000); expect(f).toHaveBeenCalledTimes(2);
	});
	it('is quiet when there is no release, a bad answer, no network, or it is turned off', async () => {
		expect((await checkForUpdate('0.1.0', mem(), (async () => resp(404, {})) as unknown as typeof fetch))?.newer).toBe(false);
		expect(await checkForUpdate('0.1.0', mem(), (async () => resp(500, {})) as unknown as typeof fetch)).toBeNull();
		expect(await checkForUpdate('0.1.0', mem(), (async () => { throw new Error('offline'); }) as unknown as typeof fetch)).toBeNull();
		const off = mem(); off.setItem(OFF_KEY, '1'); const f = vi.fn(); expect(await checkForUpdate('0.1.0', off, f as unknown as typeof fetch)).toBeNull(); expect(f).not.toHaveBeenCalled();
		const bad = mem(); bad.setItem(CACHE_KEY, 'not json'); expect(cached(bad)).toBeNull();
	});
	it('only links to the game repository', async () => {
		const r = await checkForUpdate('0.1.0', mem(), (async () => resp(200, { tag_name: 'v9', html_url: 'https://evil.example/x' })) as unknown as typeof fetch);
		expect(r?.url).toBe('https://github.com/gee-highness/gmd/releases');
	});
});
