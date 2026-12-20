// Runs the game simulation with no graphics: node tools/headless/run.mjs [soakHours] [ships]
import { build } from 'esbuild';
const out = await build({ entryPoints: [new URL('../../src/lib/fly/headless/scenarios.ts', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')], bundle: true, write: false, format: 'esm', platform: 'node' });
const { soak, stress } = await import(`data:text/javascript;base64,${Buffer.from(out.outputFiles[0].contents).toString('base64')}`);
const t0 = performance.now(), a = soak(Number(process.argv[2] ?? 8)), t1 = performance.now(), b = stress(Number(process.argv[3] ?? 100), 30);
console.log('soak  ', { ...a, realSeconds: +((t1 - t0) / 1000).toFixed(1) });
console.log('stress', { ...b, worstMs: +b.worstMs.toFixed(1) });
process.exit(a.bad || b.bad ? 1 : 0);
