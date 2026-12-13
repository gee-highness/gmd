// "Emberglass": the visual identity of 2185. Warm lamplight amber and rose on deep twilight indigo, with aurora teal for wonder
// and crisp thin-line technology. Tokens are data so the CSS, the HUD themes and the tests all read the same numbers.
export const PALETTE = {
	// space and surfaces (deep twilight, never pure black: it feels like a warm room at night)
	void: '#0b0818', night: '#120e26', surface: '#1b1536', raised: '#251d45', line: '#4a3a78',
	// text (warm white, never cold grey)
	text: '#fff3e0', textDim: '#d9c9b4', textMute: '#a898a0',
	// light and colour
	ember: '#ffb454', gold: '#ffd98a', rose: '#ff7a90', aurora: '#5ee6c8', sky: '#8fb8ff', violet: '#b49aff',
	// status
	ok: '#8fe388', warn: '#ffcf5a', danger: '#ff6b6b', info: '#8fb8ff',
	focus: '#ffe9b0',
} as const;
export type Swatch = keyof typeof PALETTE;
/** Roles: what each colour is for, so screens never invent their own. */
export const ROLES = {
	background: 'void', panel: 'night', card: 'surface', hover: 'raised', border: 'line',
	textPrimary: 'text', textSecondary: 'textDim', textMuted: 'textMute',
	primary: 'ember', primaryHot: 'gold', secondary: 'rose', wonder: 'aurora', link: 'sky', special: 'violet',
	success: 'ok', warning: 'warn', error: 'danger', focusRing: 'focus',
} as const satisfies Record<string, Swatch>;
export const gradients = {
	sky: `linear-gradient(180deg, ${PALETTE.void} 0%, #1a1038 55%, #3a1f4a 100%)`,
	dusk: `linear-gradient(180deg, #1a1038 0%, #4a2550 55%, #8a3d4f 85%, #d9744f 100%)`,
	glass: `linear-gradient(180deg, rgba(255,214,150,.10), rgba(27,21,54,.72))`,
	button: `linear-gradient(180deg, #ffc46e, #f09a3a)`,
	aurora: `linear-gradient(90deg, ${PALETTE.aurora}, ${PALETTE.sky}, ${PALETTE.violet})`,
} as const;
export const type = {
	display: "'Sora', 'Inter', system-ui, sans-serif", body: "'Inter', system-ui, sans-serif", mono: "'JetBrains Mono', ui-monospace, 'SFMono-Regular', monospace",
	// size scale in px at 1280 wide; multiply by the player's text scale
	size: { caption: 12, small: 13, body: 15, lead: 18, h3: 22, h2: 28, h1: 40, display: 64 },
	weight: { regular: 400, medium: 500, semibold: 600, bold: 700 }, tracking: { tight: '-0.01em', normal: '0', caps: '0.08em' },
} as const;
export const space = { 1: 4, 2: 8, 3: 12, 4: 16, 5: 24, 6: 32, 7: 48, 8: 64 } as const;
export const radius = { sm: 6, md: 10, lg: 16, pill: 999 } as const;
export const motion = { fast: 120, base: 220, slow: 420, ease: 'cubic-bezier(.2,.8,.2,1)', breathe: 6000 } as const;
export const glow = (c: string, a = 0.35, r = 18) => `0 0 ${r}px ${hexA(c, a)}`;
export const elevation = { 1: `0 2px 10px rgba(6,3,16,.45)`, 2: `0 8px 28px rgba(6,3,16,.55), ${glow(PALETTE.ember, 0.12, 24)}`, 3: `0 18px 50px rgba(6,3,16,.65), ${glow(PALETTE.ember, 0.2, 36)}` } as const;
export function hexA(hex: string, a: number) { const n = parseInt(hex.slice(1), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; }
// ---- Contrast (WCAG 2.x)
const lin = (c: number) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
export const luminance = (hex: string) => { const n = parseInt(hex.slice(1), 16); return 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255); };
export const contrast = (a: string, b: string) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
/** CSS custom properties for the whole palette and scale, injected once at the app root. */
export function cssVars(): string {
	const out: string[] = [];
	for (const [k, v] of Object.entries(PALETTE)) out.push(`--fly-${k.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase())}:${v}`);
	for (const [k, v] of Object.entries(gradients)) out.push(`--fly-grad-${k}:${v}`);
	for (const [k, v] of Object.entries(radius)) out.push(`--fly-r-${k}:${v}px`);
	out.push(`--fly-ease:${motion.ease}`, `--fly-fast:${motion.fast}ms`, `--fly-base:${motion.base}ms`, `--fly-slow:${motion.slow}ms`, `--fly-font:${type.body}`, `--fly-display:${type.display}`, `--fly-mono:${type.mono}`);
	return out.join(';');
}
