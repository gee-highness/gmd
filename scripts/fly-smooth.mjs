// Smoothness budget for the running game: frame rate, worst hitch and how fast a key press shows on screen.
// Needs the game open in a Chrome started with --remote-debugging-port. Usage: node scripts/fly-smooth.mjs [port] [urlPart]
// Everything stays on this computer.
const port = process.argv[2] ?? '9334', part = process.argv[3] ?? '/fly';
export const BUDGET = { fps: 30, worstMs: 100, keyMs: 100, loadS: 20 };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const page = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((x) => x.type === 'page' && x.url.includes(part));
if (!page) { console.error('No game page found on port ' + port); process.exit(2); }
const ws = new WebSocket(page.webSocketDebuggerUrl), pending = new Map(); let id = 0;
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) { pending.get(m.id)?.(m); pending.delete(m.id); } };
const send = (method, params = {}) => new Promise((res) => { pending.set(++id, res); ws.send(JSON.stringify({ id, method, params })); });
const run = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result?.result?.value;

await send('Page.bringToFront');
await send('Page.reload');
const t0 = Date.now();
let load = null;
for (let i = 0; i < 120 && load === null; i++) { await sleep(500); if (await run(`!!document.querySelector('canvas') && !/loading/i.test(document.body.innerText)`)) load = (Date.now() - t0) / 1000; }
await sleep(4000);
const frames = await run(`new Promise((res) => { const d = []; let last = performance.now(); const t0 = last; const f = (t) => { d.push(t - last); last = t; if (t - t0 < 8000) requestAnimationFrame(f); else res(d); }; requestAnimationFrame(f); })`);
const fps = Math.round((1000 * frames.length) / frames.reduce((a, b) => a + b, 0)), worst = Math.round(Math.max(...frames.slice(1)));
// key response: from the key event to the next painted frame
await run(`window.__k = []; addEventListener('keydown', () => { const a = performance.now(); requestAnimationFrame(() => requestAnimationFrame(() => window.__k.push(performance.now() - a))); }, true)`);
for (let i = 0; i < 6; i++) { for (const type of ['rawKeyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key: 'Shift', code: 'ShiftLeft', windowsVirtualKeyCode: 16 }); await sleep(250); }
const k = await run('window.__k'), keyMs = k?.length ? Math.round(Math.max(...k)) : null;
const rows = [
	['frames per second', fps, `at least ${BUDGET.fps}`, fps >= BUDGET.fps],
	['worst hitch, ms', worst, `at most ${BUDGET.worstMs}`, worst <= BUDGET.worstMs],
	['key to screen, ms', keyMs, `at most ${BUDGET.keyMs}`, keyMs !== null && keyMs <= BUDGET.keyMs],
	['load, seconds', load, `at most ${BUDGET.loadS}`, load !== null && load <= BUDGET.loadS],
];
for (const [name, got, want, ok] of rows) console.log(`${ok ? 'ok  ' : 'OVER'} ${name}: ${got} (${want})`);
ws.close();
process.exit(rows.every((r) => r[3]) ? 0 : 1);
