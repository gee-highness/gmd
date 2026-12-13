// Photo mode (free camera, filters, HUD off) and replay (keyframe recorder with interpolation and an editor timeline).
export interface PhotoCam { pos: [number, number, number]; yaw: number; pitch: number; roll: number; fov: number; exposure: number; hud: boolean; filter: string; dof: number; grid: boolean }
export const FILTERS = ['none', 'cinematic', 'noir', 'warm', 'cold', 'vivid', 'faded'] as const;
export const newPhoto = (pos: [number, number, number] = [0, 0, 0]): PhotoCam => ({ pos, yaw: 0, pitch: 0, roll: 0, fov: 60, exposure: 1, hud: false, filter: 'none', dof: 0, grid: false });
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export function adjust(c: PhotoCam, p: Partial<PhotoCam>): PhotoCam { const n = { ...c, ...p }; n.fov = clamp(n.fov, 15, 120); n.pitch = clamp(n.pitch, -Math.PI / 2 + 0.01, Math.PI / 2 - 0.01); n.roll = clamp(n.roll, -Math.PI, Math.PI); n.exposure = clamp(n.exposure, 0.25, 4); n.dof = clamp(n.dof, 0, 1); n.yaw = ((n.yaw + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI; if (!(FILTERS as readonly string[]).includes(n.filter)) n.filter = 'none'; return n; }
/** CSS filter string for the chosen look, applied to the canvas on capture. */
export const cssFilter = (c: PhotoCam) => ({ none: '', cinematic: 'contrast(1.15) saturate(0.9) brightness(0.95)', noir: 'grayscale(1) contrast(1.25)', warm: 'sepia(0.3) saturate(1.2)', cold: 'hue-rotate(185deg) saturate(0.7) brightness(1.05)', vivid: 'saturate(1.6) contrast(1.1)', faded: 'saturate(0.6) contrast(0.85) brightness(1.1)' } as Record<string, string>)[c.filter] ?? '';
export const photoName = (place: string, day: number, n: number) => `2185-${place.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-d${day}-${String(n).padStart(3, '0')}.png`;
/** Rule-of-thirds guide lines as fractions. */
export const THIRDS = [1 / 3, 2 / 3];
// ---- Replay
export interface Key { t: number; pos: [number, number, number]; vel: [number, number, number]; q: [number, number, number, number]; throttle: number; event?: string }
export interface Replay { keys: Key[]; maxSeconds: number; every: number }
export const newReplay = (maxSeconds = 60, every = 0.25): Replay => ({ keys: [], maxSeconds, every });
export function record(r: Replay, k: Key): boolean { const last = r.keys[r.keys.length - 1]; if (last && k.t - last.t < r.every && !k.event) return false; r.keys.push(k); while (r.keys.length > 1 && k.t - r.keys[0].t > r.maxSeconds) r.keys.shift(); return true; }
const lerp = (a: number, b: number, f: number) => a + (b - a) * f;
function slerp(a: Key['q'], b: Key['q'], f: number): Key['q'] { let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]; const s = d < 0 ? -1 : 1; d = Math.abs(d); const th = Math.acos(Math.min(1, d)), sn = Math.sin(th); const w0 = sn < 1e-6 ? 1 - f : Math.sin((1 - f) * th) / sn, w1 = sn < 1e-6 ? f : Math.sin(f * th) / sn; const o: Key['q'] = [w0 * a[0] + s * w1 * b[0], w0 * a[1] + s * w1 * b[1], w0 * a[2] + s * w1 * b[2], w0 * a[3] + s * w1 * b[3]]; const n = Math.hypot(...o) || 1; return [o[0] / n, o[1] / n, o[2] / n, o[3] / n]; }
export function sample(r: Replay, t: number): Key | null {
	const k = r.keys; if (!k.length) return null; if (t <= k[0].t) return k[0]; if (t >= k[k.length - 1].t) return k[k.length - 1];
	let lo = 0, hi = k.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (k[m].t <= t) lo = m; else hi = m; }
	const a = k[lo], b = k[hi], f = (t - a.t) / (b.t - a.t || 1);
	return { t, pos: [lerp(a.pos[0], b.pos[0], f), lerp(a.pos[1], b.pos[1], f), lerp(a.pos[2], b.pos[2], f)], vel: [lerp(a.vel[0], b.vel[0], f), lerp(a.vel[1], b.vel[1], f), lerp(a.vel[2], b.vel[2], f)], q: slerp(a.q, b.q, f), throttle: lerp(a.throttle, b.throttle, f), event: f < 0.5 ? a.event : b.event };
}
export const duration = (r: Replay) => r.keys.length < 2 ? 0 : r.keys[r.keys.length - 1].t - r.keys[0].t;
export const events = (r: Replay) => r.keys.filter((k) => k.event).map((k) => ({ t: k.t, event: k.event! }));
// ---- Replay editor: ordered cuts with camera choice and speed
export interface Cut { from: number; to: number; cam: 'chase' | 'cockpit' | 'orbit' | 'free' | 'flyby'; speed: number }
export const newCuts = (r: Replay): Cut[] => r.keys.length < 2 ? [] : [{ from: r.keys[0].t, to: r.keys[r.keys.length - 1].t, cam: 'chase', speed: 1 }];
export function split(cuts: Cut[], t: number): Cut[] { const i = cuts.findIndex((c) => t > c.from + 0.05 && t < c.to - 0.05); if (i < 0) return cuts; const c = cuts[i]; return [...cuts.slice(0, i), { ...c, to: t }, { ...c, from: t }, ...cuts.slice(i + 1)]; }
export const setCam = (cuts: Cut[], i: number, cam: Cut['cam']) => cuts.map((c, j) => j === i ? { ...c, cam } : c);
export const setSpeed = (cuts: Cut[], i: number, speed: number) => cuts.map((c, j) => j === i ? { ...c, speed: clamp(speed, 0.1, 4) } : c);
export const remove = (cuts: Cut[], i: number) => cuts.length > 1 ? cuts.filter((_, j) => j !== i) : cuts;
/** Wall-clock length of the edited film. */
export const filmSeconds = (cuts: Cut[]) => cuts.reduce((s, c) => s + (c.to - c.from) / c.speed, 0);
/** Map film time to (cut index, replay time). */
export function atFilm(cuts: Cut[], film: number): { i: number; t: number } | null { let acc = 0; for (let i = 0; i < cuts.length; i++) { const len = (cuts[i].to - cuts[i].from) / cuts[i].speed; if (film <= acc + len) return { i, t: cuts[i].from + (film - acc) * cuts[i].speed }; acc += len; } return null; }
