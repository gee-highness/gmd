// Lets `next build` run with no internet: stands in for Google Fonts with Windows' Segoe UI.
// Used by scripts/fly-desktop-build.ps1 through NEXT_FONT_GOOGLE_MOCKED_RESPONSES.
const fs = require('fs'), path = require('path');
const dir = path.resolve(__dirname, '..', '.next', 'cache', 'offline-fonts');
fs.mkdirSync(dir, { recursive: true });
for (const f of ['segoeui.ttf', 'segoeuib.ttf']) fs.copyFileSync(path.join(process.env.WINDIR || 'C:/Windows', 'Fonts', f), path.join(dir, f));
// Next reads a mocked font from disk only if its path starts with "/", so drop the drive letter (build from the same drive).
const src = (f) => path.join(dir, f).replace(/^[A-Za-z]:/, '').replace(/\\/g, '/');
const face = (family, weight, file) => `/* latin */\n@font-face {\n  font-family: '${family}';\n  font-style: normal;\n  font-weight: ${weight};\n  font-display: swap;\n  src: url(${src(file)}) format('truetype');\n}\n`;
module.exports = new Proxy({}, {
	get: (_, url) => {
		if (typeof url !== 'string' || !url.startsWith('http')) return undefined;
		const family = /family=([^:&]+)/.exec(url)[1].replace(/\+/g, ' ');
		return [400, 500, 700].map((w) => face(family, w, w === 700 ? 'segoeuib.ttf' : 'segoeui.ttf')).join('');
	},
});
