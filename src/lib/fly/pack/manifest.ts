// Pack manifest: SHA-256 per file, integrity check, Full/Lite profiles with size report, and the licence log that feeds CREDITS.txt.
export interface PackFile { path: string; bytes: number; sha256: string; license: string; source: string; redistributable: boolean; lite: boolean }
export interface Manifest { version: 1; files: PackFile[] }
export const FULL_BUDGET = 1.2e9, LITE_BUDGET = 350e6;
export async function sha256(data: Uint8Array): Promise<string> { const d = await crypto.subtle.digest('SHA-256', data as BufferSource); return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join(''); }
/** Anything not redistributable never ships. */
export const shippable = (m: Manifest): PackFile[] => m.files.filter((f) => f.redistributable);
export function profile(m: Manifest, kind: 'full' | 'lite'): { files: PackFile[]; bytes: number; budget: number; ok: boolean } { const files = shippable(m).filter((f) => kind === 'full' || f.lite), bytes = files.reduce((a, f) => a + f.bytes, 0), budget = kind === 'full' ? FULL_BUDGET : LITE_BUDGET; return { files, bytes, budget, ok: bytes <= budget }; }
export function sizeReport(m: Manifest): string { const mb = (n: number) => (n / 1e6).toFixed(1) + ' MB'; return (['full', 'lite'] as const).map((k) => { const p = profile(m, k); return `${k}: ${p.files.length} files, ${mb(p.bytes)} of ${mb(p.budget)} ${p.ok ? 'OK' : 'OVER BUDGET'}`; }).join('\n') + `\nexcluded (not redistributable): ${m.files.filter((f) => !f.redistributable).map((f) => f.path).join(', ') || 'none'}`; }
/** First-launch integrity check: returns the paths that are missing or whose hash differs. */
export async function verify(m: Manifest, read: (path: string) => Promise<Uint8Array | null>): Promise<string[]> { const bad: string[] = []; for (const f of shippable(m)) { const d = await read(f.path); if (!d || d.byteLength !== f.bytes || (await sha256(d)) !== f.sha256) bad.push(f.path); } return bad; }
export const creditsText = (m: Manifest): string => shippable(m).map((f) => `${f.path}: ${f.source} (${f.license})`).sort().join('\n');
