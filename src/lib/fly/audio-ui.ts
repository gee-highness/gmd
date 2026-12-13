// Audio graph rules (physical sound), buses and limiter, adaptive score; plus UI logic: HUD hide, menu state, accessibility, localisation, controller navigation, radial menus.
// ---- Physical sound
export const speedOfSound = (tempK: number) => 20.05 * Math.sqrt(tempK);
/** Engine loudness from real thrust and mass flow; in vacuum the engine is only heard through the hull (structure-borne). */
export function engineLevel(thrustN: number, mdot: number, ambientKPa: number, inside: boolean): { airborne: number; hull: number } { const loud = Math.min(1, Math.log10(1 + thrustN) / 6 * (0.6 + 0.4 * Math.min(1, mdot / 50))); const air = Math.min(1, ambientKPa / 20); return { airborne: inside ? 0 : loud * air, hull: loud * (inside ? 0.7 : 0.1) * (0.4 + 0.6 * (1 - air)) + (inside ? loud * 0.3 * air : 0) }; }
export const doppler = (f: number, closingMs: number, c = 343) => f * (c / (c - closingMs));
export const occlusion = (walls: number, material: 'light' | 'heavy' = 'light') => Math.pow(material === 'heavy' ? 0.2 : 0.5, walls);
export type Space = 'cockpit' | 'cabin' | 'exterior' | 'suit' | 'vacuum';
export const MIX: Record<Space, { engine: number; voice: number; ambience: number; lowpass: number }> = { cockpit: { engine: 0.5, voice: 1, ambience: 0.4, lowpass: 8000 }, cabin: { engine: 0.3, voice: 0.9, ambience: 0.6, lowpass: 5000 }, exterior: { engine: 1, voice: 0.2, ambience: 1, lowpass: 20000 }, suit: { engine: 0.05, voice: 1, ambience: 0.1, lowpass: 3500 }, vacuum: { engine: 0.05, voice: 0.8, ambience: 0, lowpass: 2500 } };
export const spaceFor = (o: { suited: boolean; pressureKPa: number; inShip: boolean }): Space => (o.suited ? (o.pressureKPa < 1 ? 'vacuum' : 'suit') : o.inShip ? 'cockpit' : 'exterior');
export const airlockPressure = (t: number, cycleS: number, from: number, to: number) => from + (to - from) * Math.min(1, Math.max(0, t / cycleS));
export const decompressionSound = (kPa: number, holeM2: number) => ({ hiss: Math.min(1, holeM2 * kPa / 50), alarm: kPa < 60 });
// ---- Radio and score
export interface Chatter { from: string; text: string; filter: 'clean' | 'radio' | 'pa'; }
export const radioFilter = (range: number, maxRange: number): { noise: number; band: [number, number] } => ({ noise: Math.min(1, range / maxRange), band: [300, 3400] });
export const paAnnounce = (station: string, msg: string): Chatter => ({ from: station, text: msg, filter: 'pa' });
export type Mood = 'calm' | 'tension' | 'combat' | 'wonder' | 'danger';
export const moodFor = (s: { enemies: number; hull: number; inOrbit: boolean; onSurface: boolean; docked: boolean }): Mood => (s.enemies > 0 ? 'combat' : s.hull < 0.3 ? 'danger' : s.inOrbit ? 'wonder' : s.docked ? 'calm' : s.onSurface ? 'calm' : 'tension');
export const LAYERS: Record<Mood, string[]> = { calm: ['pad'], tension: ['pad', 'pulse'], combat: ['pad', 'pulse', 'drums', 'brass'], wonder: ['pad', 'strings'], danger: ['pulse', 'drums'] };
/** Crossfade gains per layer toward the target mood; each step moves at most `rate`. */
export function crossfade(cur: Record<string, number>, mood: Mood, rate: number): Record<string, number> { const out: Record<string, number> = {}, all = new Set([...Object.keys(cur), ...LAYERS[mood]]); for (const l of all) { const goal = LAYERS[mood].includes(l) ? 1 : 0, c = cur[l] ?? 0; out[l] = c + Math.max(-rate, Math.min(rate, goal - c)); } return out; }
// ---- Buses and limiter
export const BUSES = ['master', 'music', 'sfx', 'voice', 'ui'] as const;
export type Bus = (typeof BUSES)[number];
export const busGain = (vol: Record<Bus, number>, bus: Bus) => (bus === 'master' ? vol.master : vol.master * vol[bus]);
/** Soft limiter: output never exceeds the ceiling (ear-safe). */
export const limit = (x: number, ceiling = 0.9) => ceiling * Math.tanh(x / ceiling);
export const subtitle = (c: Chatter, on: boolean) => (on ? `${c.from}: ${c.text}` : '');
export type Surface = 'metal' | 'rock' | 'regolith' | 'grass' | 'sand' | 'snow' | 'water' | 'glass';
export const footstep = (s: Surface, speed: number, lowG: boolean) => ({ sample: `step-${s}`, gain: Math.min(1, 0.3 + speed * 0.15) * (lowG ? 0.6 : 1), interval: Math.max(0.25, 0.7 - speed * 0.1) * (lowG ? 1.6 : 1) });
export const FOLEY = ['door', 'lift', 'ramp', 'tool', 'hatch', 'latch'] as const;
// ---- HUD hide, menu, accessibility, localisation, navigation
export interface HudState { hidden: boolean; layers: Record<string, boolean> }
export const toggleHud = (h: HudState): HudState => ({ ...h, hidden: !h.hidden });
export const visibleLayers = (h: HudState) => (h.hidden ? [] : Object.entries(h.layers).filter(([, v]) => v).map(([k]) => k));
export type Screen = 'main' | 'new' | 'load' | 'settings' | 'game' | 'credits';
export const MENU: Record<Screen, Screen[]> = { main: ['new', 'load', 'settings', 'credits'], new: ['game', 'main'], load: ['game', 'main'], settings: ['main', 'game'], game: ['settings', 'main'], credits: ['main'] };
export const goto = (from: Screen, to: Screen): Screen => (MENU[from].includes(to) ? to : from);
export interface NewGame { start: string; difficulty: number; sandbox: boolean }
export const validNewGame = (g: NewGame) => g.start.length > 0 && g.difficulty >= 0 && g.difficulty <= 1;
export type Palette = 'default' | 'protanopia' | 'deuteranopia' | 'tritanopia' | 'high-contrast';
export const PALETTES: Record<Palette, { ok: string; warn: string; bad: string; info: string }> = { default: { ok: '#3ddc84', warn: '#ffb020', bad: '#ff4d4d', info: '#4dc3ff' }, protanopia: { ok: '#2a9df4', warn: '#f2d600', bad: '#d95f02', info: '#9e9e9e' }, deuteranopia: { ok: '#3aa0e0', warn: '#f0e442', bad: '#d55e00', info: '#cccccc' }, tritanopia: { ok: '#00a6a6', warn: '#ff8c00', bad: '#ff5c93', info: '#ffffff' }, 'high-contrast': { ok: '#ffffff', warn: '#ffff00', bad: '#ff0000', info: '#00ffff' } };
const lum = (h: string) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
export const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
export interface Access { scale: number; subtitles: boolean; oneHanded: boolean; reduceMotion: boolean; palette: Palette; screenReader: boolean }
export const DEFAULT_ACCESS: Access = { scale: 1, subtitles: true, oneHanded: false, reduceMotion: false, palette: 'default', screenReader: false };
export const motionLimits = (a: Access) => (a.reduceMotion ? { shake: 0, fovKick: 0, bob: 0, blur: 0 } : { shake: 1, fovKick: 1, bob: 1, blur: 1 });
export const clampScale = (x: number) => Math.min(2, Math.max(0.75, x));
export const ariaLabel = (name: string, value: string | number, unit = '') => `${name}: ${value}${unit ? ' ' + unit : ''}`;
export type Lang = 'en' | 'ss' | 'zu';
export const STRINGS: Record<Lang, Record<string, string>> = { en: { launch: 'Launch', dock: 'Dock', fuel: 'Fuel', hull: 'Hull', credits: 'Credits', welcome: 'Welcome aboard, {name}' }, ss: {}, zu: {} };
/** Falls back to English, then the key; fills {placeholders}. Strings never live in code. */
export const t = (lang: Lang, key: string, vars: Record<string, string | number> = {}) => (STRINGS[lang][key] ?? STRINGS.en[key] ?? key).replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? `{${k}}`));
export const missingKeys = (lang: Lang) => Object.keys(STRINGS.en).filter((k) => !(k in STRINGS[lang]));
/** Controller navigation across a grid of focusable items. */
export function navigate(i: number, cols: number, n: number, dir: 'up' | 'down' | 'left' | 'right'): number { const r = Math.floor(i / cols), c = i % cols; const j = dir === 'left' ? (c > 0 ? i - 1 : i) : dir === 'right' ? (c < cols - 1 && i + 1 < n ? i + 1 : i) : dir === 'up' ? (r > 0 ? i - cols : i) : i + cols < n ? i + cols : i; return j; }
/** Radial menu: slot angles and hit test (angle in radians from up, clockwise); each slot's touch target is ≥ 48 px. */
export const radialSlots = (n: number, radius: number) => Array.from({ length: n }, (_, i) => ({ i, angle: (i / n) * 2 * Math.PI, x: Math.sin((i / n) * 2 * Math.PI) * radius, y: -Math.cos((i / n) * 2 * Math.PI) * radius }));
export const radialPick = (n: number, dx: number, dy: number, dead = 20) => (Math.hypot(dx, dy) < dead ? -1 : Math.round((((Math.atan2(dx, -dy) + 2 * Math.PI) % (2 * Math.PI)) / (2 * Math.PI)) * n) % n);
export const radialMinRadius = (n: number, target = 48) => Math.ceil(target / (2 * Math.sin(Math.PI / n)));
