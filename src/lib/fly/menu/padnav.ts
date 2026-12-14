// src/lib/fly/menu/padnav.ts - gamepad/touch menu navigation: spatial focus movement over a grid of items, with deadzone and repeat. Pure.
export interface Item { id: string; x: number; y: number; w?: number; h?: number; disabled?: boolean }
export type Dir = 'up' | 'down' | 'left' | 'right';
const cx = (i: Item) => i.x + (i.w ?? 0) / 2, cy = (i: Item) => i.y + (i.h ?? 0) / 2;
/** Next focus in a direction: nearest enabled item in that half-plane, weighting off-axis distance double. */
export function move(items: Item[], from: string | null, dir: Dir): string | null {
	const live = items.filter((i) => !i.disabled); if (!live.length) return null;
	const cur = live.find((i) => i.id === from); if (!cur) return live[0].id;
	let best: string | null = null, bs = Infinity;
	for (const i of live) { if (i === cur) continue; const dx = cx(i) - cx(cur), dy = cy(i) - cy(cur);
		const along = dir === 'right' ? dx : dir === 'left' ? -dx : dir === 'down' ? dy : -dy, off = dir === 'left' || dir === 'right' ? Math.abs(dy) : Math.abs(dx);
		if (along <= 0.5) continue; const s = along + off * 2; if (s < bs) { bs = s; best = i.id; } }
	return best ?? cur.id;
}
/** Stick to direction with deadzone; null inside it. */
export function stickDir(x: number, y: number, dead = 0.5): Dir | null { if (!Number.isFinite(x) || !Number.isFinite(y) || Math.hypot(x, y) < dead) return null; return Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : y > 0 ? 'down' : 'up'; }
/** Repeat gate: fires at once, then after `first` ms, then every `rate` ms while held. */
export function repeater(first = 400, rate = 120) { let t0 = -1, last = -1; return (held: boolean, now: number): boolean => { if (!held) { t0 = -1; last = -1; return false; } if (t0 < 0) { t0 = now; last = now; return true; } if (now - t0 >= first && now - last >= rate) { last = now; return true; } return false; }; }
export const BUTTONS = { confirm: 0, back: 1, menu: 9 } as const;
