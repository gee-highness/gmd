// Benchmarks or watches the installed game through the local debugging port (start it with fly-desktop.ps1 -Watch).
//   node scripts/fly-watch.mjs bench   – visits each game screen, measures frame times, saves screenshots
//   node scripts/fly-watch.mjs watch   – follows you as you play, printing a line every 10 s and ALERT lines for trouble
// Everything stays on this laptop; results are written under .fly-profile/reports.
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { execFile } from 'node:child_process';

const mode = process.argv[2] === 'bench' ? 'bench' : 'watch';
const dir = new URL('../.fly-profile/reports/', import.meta.url); mkdirSync(dir, { recursive: true });
const log = new URL(`${mode}.log`, dir); writeFileSync(log, '');
const say = (line) => { const s = `${new Date().toTimeString().slice(0, 8)} ${line}`; console.log(s); appendFileSync(log, s + '\n'); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function target() {
	for (let i = 0; i < 60; i++) {
		try { const t = (await (await fetch('http://127.0.0.1:9333/json/list')).json()).find((x) => x.type === 'page' && x.url.includes('/fly')); if (t) return t; } catch { /* not up yet */ }
		await sleep(1000);
	}
	throw new Error('The game is not running with -Watch.');
}
const gpu = () => new Promise((res) => execFile('nvidia-smi', ['--query-gpu=utilization.gpu,temperature.gpu,memory.used', '--format=csv,noheader,nounits'], (e, out) => res(e ? 'gpu n/a' : (([u, t, m]) => `gpu ${u}% ${t}°C ${m}MB`)(out.trim().split(', ')))));

// frame timer that lives in the page
const PROBE = `if (!window.__perf) { window.__perf = []; let last = performance.now(); const tick = (t) => { window.__perf.push(t - last); last = t; if (window.__perf.length > 20000) window.__perf.splice(0, 10000); requestAnimationFrame(tick); }; requestAnimationFrame(tick); }`;
const TAKE = `(() => { const f = (window.__perf || []).splice(0).filter((d) => d > 0).sort((a, b) => a - b); if (!f.length) return null; const sum = f.reduce((a, b) => a + b, 0); const slow = f.slice(Math.floor(f.length * 0.99)); return { n: f.length, fps: 1000 * f.length / sum, low: 1000 / (slow.reduce((a, b) => a + b, 0) / slow.length), worst: f[f.length - 1], heap: performance.memory ? performance.memory.usedJSHeapSize / 1048576 : 0, where: location.search || '?mode=hangar', visible: document.visibilityState }; })()`;

const t = await target(), ws = new WebSocket(t.webSocketDebuggerUrl), pending = new Map(); let id = 0, errors = [];
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
const send = (method, params = {}) => new Promise((res) => { pending.set(++id, res); ws.send(JSON.stringify({ id, method, params })); });
const run = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result?.result?.value;
ws.onmessage = (ev) => {
	const m = JSON.parse(ev.data);
	if (m.id) { pending.get(m.id)?.(m); pending.delete(m.id); return; }
	let bad = null;
	if (m.method === 'Runtime.exceptionThrown') bad = `crash in code: ${m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text}`;
	if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') bad = `error: ${m.params.args.map((a) => a.value ?? a.description ?? '').join(' ')}`;
	if (m.method === 'Inspector.targetCrashed') bad = 'the game window crashed';
	if (bad) { bad = bad.split('\n').slice(0, 3).join(' | ').slice(0, 300); if (!errors.includes(bad)) { errors.push(bad); say(`ALERT ${bad}`); } }
};
ws.onclose = () => { say('ALERT the game was closed'); process.exit(0); };
for (const m of ['Runtime.enable', 'Page.enable', 'Inspector.enable']) await send(m);
await send('Page.addScriptToEvaluateOnNewDocument', { source: PROBE });
await run(PROBE);
say(`renderer: ${await run(`(() => { const g = document.createElement('canvas').getContext('webgl2'); if (!g) return 'no WebGL2'; const x = g.getExtension('WEBGL_debug_renderer_info'); return x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER); })()`)}`);
const line = (s, extra) => `${s.where.padEnd(14)} ${s.fps.toFixed(0).padStart(3)} fps  1%-low ${s.low.toFixed(0).padStart(3)}  worst ${s.worst.toFixed(0)} ms  heap ${s.heap.toFixed(0)} MB  ${extra}`;

if (mode === 'bench') {
	const origin = new URL(t.url).origin;
	for (const screen of ['hangar', 'yard', 'base', 'arena', 'earth', 'space', 'land']) {
		const before = errors.length, started = Date.now();
		await send('Page.navigate', { url: `${origin}/fly?${screen === 'hangar' ? 'place=hangar' : `mode=${screen}&place=bench`}` });
		await sleep(12000); await run(TAKE); // load and warm up, then measure
		await sleep(15000);
		const s = await run(TAKE);
		if (s) say(line({ ...s, where: screen }, `${await gpu()}  errors ${errors.length - before}  (${((Date.now() - started) / 1000).toFixed(0)} s)`)); else say(`ALERT ${screen}: no frames drawn`);
		const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 70 });
		if (shot.result) writeFileSync(new URL(`${screen}.jpg`, dir), Buffer.from(shot.result.data, 'base64'));
	}
	say('bench done'); ws.onclose = null; ws.close(); process.exit(0);
} else {
	let slowFor = 0;
	for (;;) {
		await sleep(10000);
		const s = await run(TAKE); if (!s || s.visible !== 'visible') continue;
		say(line(s, await gpu()));
		slowFor = s.fps < 24 ? slowFor + 1 : 0;
		if (slowFor === 3) say(`ALERT slow for 30 s on ${s.where}: ${s.fps.toFixed(0)} fps`);
		if (s.worst > 1500) say(`ALERT freeze of ${(s.worst / 1000).toFixed(1)} s on ${s.where}`);
		if (s.heap > 2500) say(`ALERT memory high: ${s.heap.toFixed(0)} MB`);
	}
}
