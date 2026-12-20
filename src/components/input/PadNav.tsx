'use client';
// src/components/input/PadNav.tsx - the controller can drive every menu: D-pad (and the sticks on full-screen menus) move between
// buttons, ✕ presses, ○ goes back, the right stick scrolls, L1 + Options opens the Band (it keeps flying while it is open) and
// L1 + Share opens the Menu. While any menu is up the buttons it uses are hidden from the flight code, so ✕ does not also fire a gun.
import { useEffect } from 'react';
import { padHub, type PadFrame } from '@/lib/input/hub';
import { move, repeater, stickDir, type Dir, type Item } from '@/lib/fly/menu/padnav';
import * as rumble from '@/lib/fly/rumble';

const OVERLAY = '[data-padnav],[role="dialog"]';
const FOCUSABLE = 'button,a[href],input,select,textarea,[role="button"],[tabindex]:not([tabindex="-1"])';
const shown = (e: Element) => (e as HTMLElement).getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
/** The menu on top: the last visible one in the page. */
function topOverlay(): HTMLElement | null { const all = [...document.querySelectorAll<HTMLElement>(OVERLAY)].filter(shown); return all.length ? all[all.length - 1] : null; }
const setValue = (el: HTMLInputElement, v: string) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };
const key = (k: string) => window.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));

export default function PadNav() {
	useEffect(() => {
		const style = document.createElement('style');
		style.textContent = '.pad-nav-on :focus{outline:2px solid #8be9ff !important;outline-offset:2px;box-shadow:0 0 14px rgba(120,230,255,.8) !important}';
		document.head.appendChild(style);
		const rep = repeater(380, 130); let padUsed = false;
		const off = padHub.subscribeUi((f: PadFrame) => {
			const p = f.pad, l1 = p.down.l1;
			const ov = topOverlay(); padHub.setCapture(!!ov);
			if (f.anyInput && (f.pressed.length || Math.abs(p.rx) > 0.3 || Math.abs(p.ry) > 0.3)) { if (!padUsed) { padUsed = true; document.body.classList.add('pad-nav-on'); } }
			// L1 + Options = Band, L1 + Share = Menu (work in flight and in menus)
			if (l1 && f.pressed.includes('options')) { key('`'); return; }
			if (l1 && f.pressed.includes('share')) { (document.querySelector('[data-testid="menu-toggle"]') as HTMLElement | null)?.click(); return; }
			if (f.pressed.includes('ps')) { (document.querySelector('[data-testid="menu-toggle"]') as HTMLElement | null)?.click(); return; }
			if (!ov) { rep(false, 0); return; }
			const side = ov.getAttribute('data-testid') === 'wrist'; // the Band is a side panel: the sticks keep flying
			const els = [...ov.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((e) => shown(e) && !(e as HTMLButtonElement).disabled && (e as HTMLInputElement).type !== 'hidden');
			let cur = els.indexOf(document.activeElement as HTMLElement);
			if (cur < 0 && els.length && (f.pressed.length || f.anyInput)) { els[0].focus(); cur = 0; }
			const t = performance.now();
			const dir: Dir | null = (p.down.up ? 'up' : p.down.down ? 'down' : p.down.left ? 'left' : p.down.right ? 'right' : null) ?? (side ? null : stickDir(p.lx, p.ly));
			const act = document.activeElement as HTMLElement | null;
			if (rep(!!dir, t) && dir) {
				if (act instanceof HTMLInputElement && act.type === 'range' && (dir === 'left' || dir === 'right')) { const st = +(act.step || 1), n = Math.max(+act.min, Math.min(+act.max, +act.value + (dir === 'right' ? st : -st))); setValue(act, String(n)); rumble.tick(); }
				else if (act instanceof HTMLSelectElement && (dir === 'left' || dir === 'right')) { const i = Math.max(0, Math.min(act.options.length - 1, act.selectedIndex + (dir === 'right' ? 1 : -1))); if (i !== act.selectedIndex) { act.selectedIndex = i; act.dispatchEvent(new Event('change', { bubbles: true })); rumble.tick(); } }
				else {
					const items: Item[] = els.map((e, i) => { const r = e.getBoundingClientRect(); return { id: String(i), x: r.left, y: r.top, w: r.width, h: r.height }; });
					const nx = move(items, cur >= 0 ? String(cur) : null, dir);
					if (nx !== null) { const e = els[+nx]; e?.focus(); e?.scrollIntoView({ block: 'nearest' }); if (+nx !== cur) rumble.tick(); }
				}
			}
			if (f.pressed.includes('cross') && act && ov.contains(act)) { if (act instanceof HTMLSelectElement) { act.selectedIndex = (act.selectedIndex + 1) % act.options.length; act.dispatchEvent(new Event('change', { bubbles: true })); } else act.click(); rumble.tick(); }
			if (f.pressed.includes('circle') || f.pressed.includes('options')) {
				const close = ov.querySelector<HTMLElement>('[data-padclose],[aria-label="Close"],[aria-label="Home"],[data-testid$="-close"]');
				if (close && shown(close)) close.click(); else key('Escape');
			}
			if (f.pressed.includes('triangle')) { const home = ov.querySelector<HTMLElement>('[aria-label="Home"]'); if (home) home.click(); }
			// right stick scrolls the nearest scrolling area
			if (Math.abs(p.ry) > 0.25) { let n: HTMLElement | null = act && ov.contains(act) ? act : ov; while (n && n !== document.body) { if (n.scrollHeight > n.clientHeight + 4 && /(auto|scroll)/.test(getComputedStyle(n).overflowY)) { n.scrollBy(0, p.ry * 900 * f.dt); break; } n = n.parentElement; } }
		});
		return () => { off(); padHub.setCapture(false); style.remove(); };
	}, []);
	return null;
}
