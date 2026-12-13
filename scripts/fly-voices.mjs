// Writes the voice kit for every scripted line: docs/fly/voices/{manifest.json,manifest.csv,generate.py,SCRIPT.md}. Run: node scripts/fly-voices.mjs
import { buildSync } from 'esbuild'; import { mkdirSync, writeFileSync, readFileSync } from 'node:fs'; import { pathToFileURL } from 'node:url';
const out = 'node_modules/.cache/fly-voice.mjs';
buildSync({ entryPoints: ['src/lib/fly/npc/voice.ts'], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' });
const v = await import(pathToFileURL(process.cwd() + '/' + out).href + '?t=' + Date.now());
const rows = v.manifest(), dir = 'docs/fly/voices'; mkdirSync(dir, { recursive: true });
writeFileSync(`${dir}/manifest.json`, JSON.stringify(rows, null, 1)); writeFileSync(`${dir}/manifest.csv`, v.csv(rows)); writeFileSync(`${dir}/generate.py`, v.pythonScript());
const by = {}; for (const r of rows) (by[r.npc] ??= []).push(r);
let md = `# Voice script (${rows.length} lines)\n\nRun \`pip install edge-tts\` then \`python generate.py\` in this folder. Files land in \`voice/<npc>/<line>.mp3\`. Put the folder in \`public/fly/voice/\`.\n`;
for (const [npc, list] of Object.entries(by)) { md += `\n## ${npc} (${list[0].voice}, ${list.length} lines)\n`; for (const r of list) md += `- \`${r.id}\` [${r.topic}, ${r.mood}] ${r.text}\n`; }
writeFileSync(`${dir}/SCRIPT.md`, md); console.log(rows.length + ' lines written to ' + dir);
