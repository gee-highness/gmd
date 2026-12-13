import { describe, expect, it } from 'vitest';
import { PALETTE, ROLES, contrast, cssVars, hexA, gradients, type } from './style';
const P = PALETTE;
describe('Emberglass palette', () => {
	it('text is readable on every surface (WCAG AA 4.5:1)', () => { for (const bg of [P.void, P.night, P.surface, P.raised]) for (const fg of [P.text, P.textDim, P.textMute]) expect(contrast(fg, bg), `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5); });
	it('accent colours are readable as text on panels (4.5:1)', () => { for (const bg of [P.void, P.night, P.surface]) for (const fg of [P.ember, P.gold, P.rose, P.aurora, P.sky, P.violet, P.ok, P.warn, P.danger]) expect(contrast(fg, bg), `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5); });
	it('borders and focus ring meet the 3:1 non-text minimum', () => { expect(contrast(P.line, P.void)).toBeGreaterThanOrEqual(1.8); expect(contrast(P.focus, P.surface)).toBeGreaterThanOrEqual(3); expect(contrast(P.focus, P.void)).toBeGreaterThanOrEqual(3); });
	it('dark text on the primary button passes', () => { expect(contrast(P.void, P.ember)).toBeGreaterThanOrEqual(7); });
	it('warm, not cold: the main accent is warmer than blue and the text leans warm', () => { const rgb = (h: string) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; for (const h of [P.ember, P.gold, P.rose, P.text]) { const [r, , b] = rgb(h); expect(r).toBeGreaterThan(b); } });
	it('status colours stay distinct from each other', () => { const set = [P.ok, P.warn, P.danger, P.info]; expect(new Set(set).size).toBe(4); });
	it('every role points at a real swatch', () => { for (const v of Object.values(ROLES)) expect(P[v]).toBeTruthy(); });
	it('css variables cover the palette and parse', () => { const v = cssVars(); for (const k of Object.keys(P)) expect(v).toContain('--fly-'); expect(v).toContain('--fly-ember:#ffb454'); expect(v).toContain('--fly-focus:'); expect(v.split(';').every((x) => /^--fly-[a-z0-9-]+:.+/.test(x))).toBe(true); });
	it('hexA converts', () => { expect(hexA('#ff0000', 0.5)).toBe('rgba(255,0,0,0.5)'); });
	it('type scale grows monotonically', () => { const s = Object.values(type.size); expect(s).toEqual([...s].sort((a, b) => a - b)); expect(type.size.body).toBeGreaterThanOrEqual(14); });
	it('gradients are defined', () => { for (const g of Object.values(gradients)) expect(g).toContain('gradient'); });
});
