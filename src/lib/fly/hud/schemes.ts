// Input schemes (keyboard+mouse, gamepad, touch), radial menu geometry and touch-target rules.
export type Scheme = 'kbm' | 'gamepad' | 'touch';
export type Action = 'pitch' | 'yaw' | 'roll' | 'throttle' | 'fire' | 'target' | 'autopilot' | 'mode' | 'warp' | 'dock' | 'map' | 'radial' | 'brake' | 'cargo' | 'camera' | 'pause';
export const ACTIONS: Action[] = ['pitch', 'yaw', 'roll', 'throttle', 'fire', 'target', 'autopilot', 'mode', 'warp', 'dock', 'map', 'radial', 'brake', 'cargo', 'camera', 'pause'];
export const DEFAULT_BINDINGS: Record<Scheme, Record<Action, string>> = {
	kbm: { pitch: 'W/S', yaw: 'A/D', roll: 'Q/E', throttle: 'Shift/Ctrl', fire: 'F', target: 'T', autopilot: 'G', mode: 'B', warp: ', .', dock: 'N', map: 'Tab', radial: 'R', brake: 'X', cargo: 'V', camera: 'C', pause: 'Esc' },
	gamepad: { pitch: 'Left stick Y', yaw: 'Left stick X', roll: 'Bumpers', throttle: 'Triggers', fire: 'X', target: 'Y', autopilot: 'A', mode: 'B', warp: 'D-pad L/R', dock: 'D-pad up', map: 'View', radial: 'Hold Y', brake: 'D-pad down', cargo: 'Right stick press', camera: 'Left stick press', pause: 'Menu' },
	touch: { pitch: 'Left pad', yaw: 'Left pad', roll: 'Two-finger twist', throttle: 'Right slider', fire: 'Fire button', target: 'Tap object', autopilot: 'Auto button', mode: 'Mode button', warp: 'Warp buttons', dock: 'Dock button', map: 'Map button', radial: 'Long press', brake: 'Brake button', cargo: 'Cargo button', camera: 'Double tap', pause: 'Menu button' },
};
export interface Bindings { scheme: Scheme; custom: Partial<Record<Action, string>>; deadzone: number; sensitivity: number; invertY: boolean; vibration: boolean }
export const newBindings = (scheme: Scheme = 'kbm'): Bindings => ({ scheme, custom: {}, deadzone: 0.12, sensitivity: 1, invertY: false, vibration: true });
export const bindingFor = (b: Bindings, a: Action) => b.custom[a] ?? DEFAULT_BINDINGS[b.scheme][a];
/** Remap an action; any other action in the same scheme with the same key is cleared so keys never clash. */
export function remap(b: Bindings, a: Action, key: string): { bindings: Bindings; displaced: Action[] } {
	const custom = { ...b.custom }, displaced: Action[] = [];
	for (const x of ACTIONS) if (x !== a && bindingFor(b, x) === key) { displaced.push(x); custom[x] = ''; }
	custom[a] = key; return { bindings: { ...b, custom }, displaced };
}
export const conflicts = (b: Bindings): Action[][] => { const m = new Map<string, Action[]>(); for (const a of ACTIONS) { const k = bindingFor(b, a); if (!k) continue; m.set(k, [...(m.get(k) ?? []), a]); } return [...m.values()].filter((v) => v.length > 1 && !(v.length === 2 && v.includes('pitch') && v.includes('yaw'))); };
/** Stick input to control value: deadzone, then smooth curve, then sensitivity. */
export const stick = (raw: number, b: Pick<Bindings, 'deadzone' | 'sensitivity'>) => { const m = Math.abs(raw); if (m <= b.deadzone) return 0; const n = (m - b.deadzone) / (1 - b.deadzone), v = Math.min(1, n * n * b.sensitivity * (3 - 2 * n) + n * (1 - n) * 0.5 * b.sensitivity); return Math.sign(raw) * Math.max(0, Math.min(1, v)); };
// ---- Radial menu
export interface RadialItem { id: string; label: string; action: Action | 'gear' | 'lights' | 'hail' | 'scan' | 'salvage' | 'scoop' | 'hud' }
export const RADIAL_DEFAULT: RadialItem[] = [{ id: 'ap', label: 'Autopilot', action: 'autopilot' }, { id: 'dock', label: 'Dock', action: 'dock' }, { id: 'cargo', label: 'Cargo', action: 'cargo' }, { id: 'scan', label: 'Scan', action: 'scan' }, { id: 'hail', label: 'Hail', action: 'hail' }, { id: 'gear', label: 'Gear', action: 'gear' }, { id: 'lights', label: 'Lights', action: 'lights' }, { id: 'map', label: 'Map', action: 'map' }];
export const radialSlot = (n: number, dx: number, dy: number, deadR: number, r: number): number => { const d = Math.hypot(dx, dy); if (d < deadR || d > r * 2.5 || n < 1) return -1; const a = (Math.atan2(dx, -dy) + 2 * Math.PI) % (2 * Math.PI); return Math.round(a / (2 * Math.PI / n)) % n; };
export const radialPos = (n: number, i: number, r: number) => { const a = i * 2 * Math.PI / n; return { x: Math.sin(a) * r, y: -Math.cos(a) * r }; };
// ---- Touch layout
export interface TouchZone { id: string; action: Action; x: number; y: number; w: number; h: number }
export const MIN_TOUCH_PX = 44;
export function touchLayout(vw: number, vh: number, left = false): TouchZone[] {
	const m = Math.max(12, Math.min(vw, vh) * 0.03), big = Math.max(MIN_TOUCH_PX, Math.min(vw, vh) * 0.16), small = Math.max(MIN_TOUCH_PX, Math.min(vw, vh) * 0.1), sx = left ? 1 : 0, mirror = (x: number, w: number) => sx ? vw - x - w : x;
	return [
		{ id: 'pad', action: 'pitch', x: mirror(m, big * 1.8), y: vh - m - big * 1.8, w: big * 1.8, h: big * 1.8 },
		{ id: 'slider', action: 'throttle', x: mirror(vw - m - small * 1.2, small * 1.2), y: vh - m - big * 2.2, w: small * 1.2, h: big * 2.2 },
		{ id: 'fire', action: 'fire', x: mirror(vw - m - small * 1.2 - m - big, big), y: vh - m - big, w: big, h: big },
		{ id: 'auto', action: 'autopilot', x: mirror(vw - m - small, small), y: m + small * 1.2, w: small, h: small },
		{ id: 'mode', action: 'mode', x: mirror(vw - m - small, small), y: m + small * 2.4, w: small, h: small },
		{ id: 'map', action: 'map', x: mirror(m, small), y: m, w: small, h: small },
		{ id: 'brake', action: 'brake', x: mirror(m + big * 2, small), y: vh - m - small, w: small, h: small },
	];
}
export const touchProblems = (zs: TouchZone[], vw: number, vh: number): string[] => { const out: string[] = []; for (const z of zs) { if (z.w < MIN_TOUCH_PX || z.h < MIN_TOUCH_PX) out.push(`${z.id} below ${MIN_TOUCH_PX}px`); if (z.x < 0 || z.y < 0 || z.x + z.w > vw || z.y + z.h > vh) out.push(`${z.id} off screen`); } for (let i = 0; i < zs.length; i++) for (let j = i + 1; j < zs.length; j++) { const a = zs[i], b = zs[j]; if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) out.push(`${a.id} overlaps ${b.id}`); } return out; };
/** Haptic pattern (ms on/off) per event, scaled by setting. */
export const HAPTICS: Record<string, number[]> = { alert: [80, 60, 80], dock: [30], crash: [400], warn: [120], lock: [20, 40, 20], burn: [15] };
export const haptic = (event: string, b: Pick<Bindings, 'vibration'>): number[] => (b.vibration ? HAPTICS[event] ?? [] : []);
