// src/lib/fly/menu/screens.ts - screen state machine with a back stack and one URL per screen.
export type ScreenId = 'boot' | 'home' | 'new' | 'load' | 'settings' | 'hub' | 'map' | 'pause' | 'arrival' | 'crash' | 'help' | 'career' | 'about' | 'flight';
export const URLS: Record<ScreenId, string> = { boot: '/fly', home: '/fly?screen=home', new: '/fly?screen=new', load: '/fly?screen=load', settings: '/fly?screen=settings', hub: '/fly?screen=hub', map: '/fly?screen=map', pause: '/fly?screen=pause', arrival: '/fly?screen=arrival', crash: '/fly?screen=crash', help: '/fly?screen=help', career: '/fly?screen=career', about: '/fly?screen=about', flight: '/fly?mode=space' };
/** Which screens may follow which. Anything else is refused (so a bad URL cannot teleport you into the middle of a flow). */
export const EDGES: Record<ScreenId, ScreenId[]> = { boot: ['home'], home: ['new', 'load', 'settings', 'career', 'about', 'hub', 'flight', 'help'], new: ['home', 'hub'], load: ['home', 'hub', 'flight'], settings: ['home', 'hub', 'pause'], hub: ['home', 'map', 'settings', 'career', 'help', 'flight', 'load'], map: ['hub', 'flight', 'pause'], pause: ['flight', 'settings', 'map', 'help', 'home', 'load'], arrival: ['hub', 'flight'], crash: ['hub', 'load'], help: ['home', 'hub', 'pause', 'flight'], career: ['home', 'hub'], about: ['home'], flight: ['pause', 'arrival', 'crash'] };
export interface Nav { stack: ScreenId[] }
export const start = (s: ScreenId = 'boot'): Nav => ({ stack: [s] });
export const current = (n: Nav): ScreenId => n.stack[n.stack.length - 1];
export const canGo = (n: Nav, to: ScreenId) => EDGES[current(n)].includes(to);
/** Go forward. Going to a screen already in the stack pops back to it (no loops, no unbounded growth). */
export function go(n: Nav, to: ScreenId): Nav { if (current(n) === to) return n; if (!canGo(n, to)) return n; const i = n.stack.lastIndexOf(to); return { stack: i >= 0 ? n.stack.slice(0, i + 1) : [...n.stack, to].slice(-12) }; }
export const back = (n: Nav): Nav => (n.stack.length > 1 ? { stack: n.stack.slice(0, -1) } : n);
export const canBack = (n: Nav) => n.stack.length > 1;
/** Replace the whole stack (e.g. after finishing a flow): flight and arrival never keep a stale back path. */
export const reset = (to: ScreenId): Nav => ({ stack: [to] });
export function fromUrl(search: string): ScreenId { const p = new URLSearchParams(search); const s = p.get('screen') as ScreenId | null; if (s && s in URLS) return s; return p.get('mode') === 'space' ? 'flight' : 'boot'; }
/** Escape: in flight opens pause, in pause resumes, elsewhere goes back. */
export function escape(n: Nav): Nav { const c = current(n); if (c === 'flight') return go(n, 'pause'); if (c === 'pause') return go(n, 'flight'); return back(n); }
