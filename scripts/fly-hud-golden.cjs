// HUD golden test: for every preset x viewport, load the flight scene and record each widget's on-screen box.
// node scripts/fly-hud-golden.cjs          compare with docs/fly/hud-golden.json (exit 1 on drift)
// node scripts/fly-hud-golden.cjs --update rewrite the golden file
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const GOLD = path.join(__dirname, '..', 'docs', 'fly', 'hud-golden.json'), PRESETS = ['classic', 'diegetic', 'minimal', 'tactical', 'explorer', 'hauler', 'builder', 'racer'], VPS = [[1280, 720], [1920, 1080], [844, 390]];
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), out = {};
  for (const [w, h] of VPS) for (const pr of PRESETS) {
    const p = await b.newPage({ viewport: { width: w, height: h } });
    await p.goto(`http://localhost:3217/fly?mode=space&at=Earth&alt=800&hud=1&hudpreset=${pr}`, { waitUntil: 'domcontentloaded', timeout: 180000 });
    try { await p.getByText('Skip', { exact: true }).click({ timeout: 3000 }); } catch {}
    await p.getByTestId('hud-root').waitFor({ timeout: 120000 }); await p.waitForTimeout(1500);
    out[`${pr}@${w}x${h}`] = await p.evaluate(() => [...document.querySelectorAll('[data-testid^="hud-widget-"]')].map((e) => { const r = e.getBoundingClientRect(); return [e.getAttribute('data-testid').slice(11), Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]; }).filter((w) => !['threat', 'alerts', 'target', 'comms', 'objective', 'route'].includes(w[0])).sort());  // transient widgets depend on what happens to be nearby
    await p.close();
  }
  await b.close();
  if (process.argv.includes('--update') || !fs.existsSync(GOLD)) { fs.writeFileSync(GOLD, JSON.stringify(out, null, 1)); console.log('golden written', Object.keys(out).length); return; }
  const gold = JSON.parse(fs.readFileSync(GOLD, 'utf8')); let bad = 0;
  for (const k of Object.keys(gold)) { if (JSON.stringify(gold[k]) !== JSON.stringify(out[k])) { bad++; console.log('DRIFT', k); } }
  console.log(bad ? `${bad} drifted` : 'all HUD layouts match'); process.exit(bad ? 1 : 0);
})();
