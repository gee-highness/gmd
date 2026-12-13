// Control schemes and a remappable binding table (KB/mouse, mouse-flight, gamepad, joystick/HOTAS, touch).
export type Scheme = 'keyboard' | 'mouse-flight' | 'gamepad' | 'hotas' | 'touch';
export type Action = 'pitchUp' | 'pitchDown' | 'yawL' | 'yawR' | 'rollL' | 'rollR' | 'throttleUp' | 'throttleDown' | 'fire' | 'target' | 'map' | 'dock' | 'boost';
export type Bindings = Record<Action, string[]>;
export const DEFAULTS: Record<Scheme, Bindings> = {
	keyboard: { pitchUp: ['KeyS'], pitchDown: ['KeyW'], yawL: ['KeyA'], yawR: ['KeyD'], rollL: ['KeyQ'], rollR: ['KeyE'], throttleUp: ['ShiftLeft'], throttleDown: ['ControlLeft'], fire: ['Space'], target: ['KeyT'], map: ['Tab'], dock: ['KeyG'], boost: ['KeyB'] },
	'mouse-flight': { pitchUp: ['mouse:y+'], pitchDown: ['mouse:y-'], yawL: ['mouse:x-'], yawR: ['mouse:x+'], rollL: ['KeyQ'], rollR: ['KeyE'], throttleUp: ['wheel+'], throttleDown: ['wheel-'], fire: ['mouse:0'], target: ['KeyT'], map: ['Tab'], dock: ['KeyG'], boost: ['KeyB'] },
	gamepad: { pitchUp: ['axis1+'], pitchDown: ['axis1-'], yawL: ['axis0-'], yawR: ['axis0+'], rollL: ['btn4'], rollR: ['btn5'], throttleUp: ['btn7'], throttleDown: ['btn6'], fire: ['btn0'], target: ['btn3'], map: ['btn8'], dock: ['btn2'], boost: ['btn1'] },
	hotas: { pitchUp: ['joy:y+'], pitchDown: ['joy:y-'], yawL: ['joy:rz-'], yawR: ['joy:rz+'], rollL: ['joy:x-'], rollR: ['joy:x+'], throttleUp: ['joy:slider+'], throttleDown: ['joy:slider-'], fire: ['joy:btn0'], target: ['joy:btn1'], map: ['joy:btn8'], dock: ['joy:btn2'], boost: ['joy:btn3'] },
	touch: { pitchUp: ['stick:r:y+'], pitchDown: ['stick:r:y-'], yawL: ['stick:r:x-'], yawR: ['stick:r:x+'], rollL: ['stick:l:x-'], rollR: ['stick:l:x+'], throttleUp: ['stick:l:y+'], throttleDown: ['stick:l:y-'], fire: ['tap:fire'], target: ['tap:target'], map: ['tap:map'], dock: ['tap:dock'], boost: ['tap:boost'] },
};
export const conflicts = (b: Bindings): [Action, Action, string][] => { const seen = new Map<string, Action>(), out: [Action, Action, string][] = []; for (const [a, keys] of Object.entries(b) as [Action, string[]][]) for (const k of keys) { const o = seen.get(k); if (o && o !== a) out.push([o, a, k]); else seen.set(k, a); } return out; };
/** Rebind: the key is moved off whatever used it (no silent duplicates). */
export function rebind(b: Bindings, a: Action, key: string): Bindings { const n = Object.fromEntries((Object.entries(b) as [Action, string[]][]).map(([k, v]) => [k, v.filter((x) => x !== key)])) as Bindings; n[a] = [key]; return n; }
export const actionFor = (b: Bindings, key: string): Action | null => ((Object.entries(b) as [Action, string[]][]).find(([, v]) => v.includes(key))?.[0]) ?? null;
export const everyActionBound = (b: Bindings) => (Object.keys(DEFAULTS.keyboard) as Action[]).every((a) => b[a]?.length > 0);
