// Local crash/error reporter: keeps the last 50 errors in storage, never touches the network.
import { type StorageLike } from './settings';
const KEY = 'fly.errors.v1', MAX = 50;
export interface ErrorEntry { t: number; msg: string; where: string; stack?: string }
export const readErrors = (st: StorageLike | null): ErrorEntry[] => { try { const a = JSON.parse(st?.getItem(KEY) ?? '[]'); return Array.isArray(a) ? a : []; } catch { return []; } };
export function recordError(st: StorageLike | null, e: unknown, where = 'app', now = Date.now()): void {
	if (!st) return; const err = e instanceof Error ? e : new Error(String(e)); const list = readErrors(st); const last = list[list.length - 1];
	if (last && last.msg === err.message && last.where === where && now - last.t < 1000) return; // flood guard
	list.push({ t: now, msg: err.message.slice(0, 300), where, stack: err.stack?.split('\n').slice(0, 6).join('\n') }); try { st.setItem(KEY, JSON.stringify(list.slice(-MAX))); } catch { /* storage full */ }
}
/** Hook window error events; returns the uninstall function. */
export function installErrorLog(st: StorageLike | null, w: Pick<Window, 'addEventListener' | 'removeEventListener'> = window): () => void {
	const onE = (ev: Event) => recordError(st, (ev as ErrorEvent).error ?? (ev as ErrorEvent).message, 'window'), onR = (ev: Event) => recordError(st, (ev as PromiseRejectionEvent).reason, 'promise');
	w.addEventListener('error', onE); w.addEventListener('unhandledrejection', onR); return () => { w.removeEventListener('error', onE); w.removeEventListener('unhandledrejection', onR); };
}
export const exportErrors = (st: StorageLike | null) => readErrors(st).map((e) => `${new Date(e.t).toISOString()} [${e.where}] ${e.msg}${e.stack ? '\n' + e.stack : ''}`).join('\n');
