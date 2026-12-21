// Prepares a throwaway copy of the source for the Android app: only the game page, built as a static site (no server).
// Run in CI before `next build`; it deletes everything the game does not need, so never run it in your working folder.
import { rmSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
const app = 'src/app';
for (const e of readdirSync(app)) {
	if (['fly', 'layout.tsx', 'globals.css', 'providers.tsx', 'page.tsx', 'not-found.tsx', 'theme'].includes(e)) continue;
	rmSync(join(app, e), { recursive: true, force: true });
}
writeFileSync(join(app, 'page.tsx'), `import { redirect } from 'next/navigation';\nexport default function Page() { redirect('/fly'); }\n`);
mkdirSync('scripts/release', { recursive: true });
writeFileSync('next.config.ts', `module.exports = { output: 'export', trailingSlash: true, images: { unoptimized: true }, reactStrictMode: true, env: { NEXT_PUBLIC_FLY_VERSION: require('./package.json').version } };\n`);
for (const f of readdirSync('public')) if (f.endsWith('.pdf')) rmSync(join('public', f));
