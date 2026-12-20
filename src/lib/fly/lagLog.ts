// Records every long task and long frame with where you were, and posts them to the local server's lag.log. Browser only; costs nothing when frames are fine.
import { drainSlow } from './perf/trace';
export function startLagLog(): () => void {
	if (typeof window === 'undefined' || typeof PerformanceObserver === 'undefined') return () => {};
	const buf: string[] = [], t0 = performance.now();
	const ctx = () => `${location.search || '/'} | ${(document.querySelector('[data-testid="earth-hud"]') ? 'earth' : 'other')} | heap ${Math.round(((performance as unknown as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? 0) / 1e6)}MB`;
	const add = (kind: string, ms: number, extra = '') => { buf.push(`${new Date().toTimeString().slice(0, 8)} +${((performance.now() - t0) / 1000).toFixed(1)}s ${kind} ${Math.round(ms)}ms ${extra} | ${ctx()}${(window as unknown as { __flyInfo?: () => string }).__flyInfo?.() ?? ''}${drainSlow()}`); };
	let po: PerformanceObserver | null = null;
	try { po = new PerformanceObserver((l) => { for (const e of l.getEntries()) if (e.duration >= 80) add('LONGTASK', e.duration, e.name); }); po.observe({ entryTypes: ['longtask'] }); } catch { /* not supported */ }
	const onErr = (e: ErrorEvent) => add('ERROR', 0, `${e.message} @ ${e.filename}:${e.lineno}`), onRej = (e: PromiseRejectionEvent) => add('ERROR', 0, `unhandled: ${String((e.reason as Error)?.stack ?? e.reason).split('\n').slice(0, 4).join(' / ')}`);
	window.addEventListener('error', onErr); window.addEventListener('unhandledrejection', onRej);
	let last = performance.now(), raf = 0;
	const frame = (t: number) => { const dt = t - last; last = t; if (dt > 120 && !document.hidden) add('FRAME', dt); raf = requestAnimationFrame(frame); };
	raf = requestAnimationFrame(frame);
	const flush = () => { if (!buf.length) return; const body = buf.splice(0).join('\n'); try { navigator.sendBeacon('/api/lag', body); } catch { /* ignore */ } };
	const timer = window.setInterval(flush, 4000); window.addEventListener('pagehide', flush);
	return () => { window.removeEventListener('error', onErr); window.removeEventListener('unhandledrejection', onRej); po?.disconnect(); cancelAnimationFrame(raf); clearInterval(timer); window.removeEventListener('pagehide', flush); flush(); };
}
