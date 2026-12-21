// src/lib/fly/clips/clip.ts - the clip editor's data and rules (no three.js, no DOM): record the ship's path while you fly,
// play it back with a camera you direct, and work out which frames an export needs. Pure functions so they can be tested.
export type V3 = [number, number, number];
export interface ClipSample {
	/** seconds from the start of the recording */ t: number; ref: string; pos: V3; vel: V3; jd: number; att: [number, number, number, number]; th: number;
	landed: { lat: number; lon: number; h?: number } | null;
	/** the quantum drive, so the replay can show the spool glow and the streaks */ jp?: { phase: 'spool' | 'jump'; t: number; d: number } | null;
}
export interface CamKey { t: number; yaw: number; pitch: number; dist: number; fov: number }
export interface Clip {
	v: 1; id: string; name: string; created: number; shipId: string; samples: ClipSample[];
	/** camera keys in clip seconds; none means the normal chase camera */ cam: CamKey[];
	/** the part of the recording to use (clip seconds), or null for all of it */ trim: [number, number] | null;
	/** 0.25 to 2: playback speed (1 is as flown) */ speed: number; fadeIn: number; fadeOut: number;
}
export const CLIP_HZ = 30, MAX_SECONDS = 240, KEY = 'fly.clips.v1', MAX_CLIPS = 8, MAX_BYTES = 3_500_000;

export const clipSeconds = (c: Clip): number => (c.samples.length ? c.samples[c.samples.length - 1]!.t : 0);
/** The part that plays (clip seconds), kept inside the recording and at least a tenth of a second long. */
export function playWindow(c: Clip): [number, number] {
	const d = clipSeconds(c), a = Math.max(0, Math.min(d, c.trim?.[0] ?? 0)), b = Math.max(a, Math.min(d, c.trim?.[1] ?? d));
	return b - a < 0.1 ? [a, Math.min(d, a + 0.1)] : [a, b];
}
/** How long the finished video runs (the trimmed part at the chosen speed). */
export const outputSeconds = (c: Clip): number => { const [a, b] = playWindow(c); return (b - a) / Math.max(0.1, c.speed); };
/** Clip time at `out` seconds into the finished video. */
export const clipTimeAt = (c: Clip, out: number): number => { const [a, b] = playWindow(c); return Math.min(b, a + Math.max(0, out) * Math.max(0.1, c.speed)); };
/** 0 to 1: how visible the picture is at `out` seconds into the video (fade from and to black). */
export function fadeAt(c: Clip, out: number): number {
	const len = outputSeconds(c), i = c.fadeIn > 0 ? Math.min(1, out / c.fadeIn) : 1, o = c.fadeOut > 0 ? Math.min(1, (len - out) / c.fadeOut) : 1;
	return Math.max(0, Math.min(1, Math.min(i, o)));
}

/** Collects samples at CLIP_HZ while recording. */
export function createRecorder(hz = CLIP_HZ, maxSeconds = MAX_SECONDS) {
	const samples: ClipSample[] = []; let t0 = -1, last = -1;
	return {
		get seconds() { return samples.length ? samples[samples.length - 1]!.t : 0; },
		get count() { return samples.length; },
		/** Offer the state at wall-clock `now` (seconds). Returns false once the recording is full. */
		push(now: number, build: () => Omit<ClipSample, 't'>): boolean {
			if (t0 < 0) t0 = now; const t = now - t0;
			if (t > maxSeconds) return false;
			if (last >= 0 && t - last < 1 / hz - 1e-6) return true;
			samples.push({ t, ...build() }); last = t; return true;
		},
		finish(name: string, shipId: string, now = Date.now()): Clip | null {
			if (samples.length < 2) return null;
			return { v: 1, id: `clip-${now.toString(36)}`, name, created: now, shipId, samples: samples.slice(), cam: [], trim: null, speed: 1, fadeIn: 0.5, fadeOut: 0.5 };
		},
	};
}

const lerp = (a: number, b: number, u: number) => a + (b - a) * u;
const v3 = (a: V3, b: V3, u: number): V3 => [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)];
function slerp(a: [number, number, number, number], b: [number, number, number, number], u: number): [number, number, number, number] {
	let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]; const s = d < 0 ? -1 : 1; d *= s;
	let ka: number, kb: number;
	if (d > 0.9995) { ka = 1 - u; kb = u * s; } else { const th = Math.acos(Math.min(1, d)), sn = Math.sin(th); ka = Math.sin((1 - u) * th) / sn; kb = (Math.sin(u * th) / sn) * s; }
	const r: [number, number, number, number] = [a[0] * ka + b[0] * kb, a[1] * ka + b[1] * kb, a[2] * ka + b[2] * kb, a[3] * ka + b[3] * kb];
	const n = Math.hypot(...r) || 1; return [r[0] / n, r[1] / n, r[2] / n, r[3] / n];
}
/** Where the ship is at clip time t: between two samples, or the earlier one when the body it flies around changes in between. */
export function sampleAt(c: Clip, t: number): ClipSample | null {
	const S = c.samples; if (!S.length) return null;
	if (t <= S[0]!.t) return S[0]!; if (t >= S[S.length - 1]!.t) return S[S.length - 1]!;
	let lo = 0, hi = S.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (S[m]!.t <= t) lo = m; else hi = m; }
	const a = S[lo]!, b = S[hi]!; if (a.ref !== b.ref) return a;
	const u = (t - a.t) / Math.max(1e-9, b.t - a.t);
	return { t, ref: a.ref, pos: v3(a.pos, b.pos, u), vel: v3(a.vel, b.vel, u), jd: lerp(a.jd, b.jd, u), att: slerp(a.att, b.att, u), th: lerp(a.th, b.th, u), landed: a.landed && b.landed ? { lat: lerp(a.landed.lat, b.landed.lat, u), lon: lerp(a.landed.lon, b.landed.lon, u), h: a.landed.h } : a.landed, jp: a.jp && b.jp ? { phase: a.jp.phase, t: lerp(a.jp.t, b.jp.t, u), d: a.jp.d } : a.jp ?? null };
}

const smooth = (u: number) => u * u * (3 - 2 * u);
const turn = (a: number, b: number, u: number) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; else if (d < -Math.PI) d += Math.PI * 2; return a + d * u; };
/** The directed camera at clip time t, or null when there are no keys (the chase camera then runs as normal). */
export function camAt(keys: CamKey[], t: number): CamKey | null {
	if (!keys.length) return null; const K = [...keys].sort((x, y) => x.t - y.t);
	if (t <= K[0]!.t) return K[0]!; if (t >= K[K.length - 1]!.t) return K[K.length - 1]!;
	let i = 0; while (i < K.length - 2 && K[i + 1]!.t <= t) i++;
	const a = K[i]!, b = K[i + 1]!, u = smooth((t - a.t) / Math.max(1e-9, b.t - a.t));
	return { t, yaw: turn(a.yaw, b.yaw, u), pitch: lerp(a.pitch, b.pitch, u), dist: lerp(a.dist, b.dist, u), fov: lerp(a.fov, b.fov, u) };
}
/** Put a camera key at time t (replacing one within a tenth of a second). */
export function addKey(c: Clip, k: CamKey): Clip { return { ...c, cam: [...c.cam.filter((x) => Math.abs(x.t - k.t) > 0.1), k].sort((x, y) => x.t - y.t) }; }
export function removeKey(c: Clip, t: number): Clip { return { ...c, cam: c.cam.filter((x) => Math.abs(x.t - t) > 0.1) }; }

export type DirectorStyle = 'orbit' | 'pushin' | 'sweep' | 'low';
/** A ready-made camera move over the trimmed part, for a quick good-looking shot. fov 0 keeps the game's own field of view. */
export function autoCamera(c: Clip, style: DirectorStyle): CamKey[] {
	const [a, b] = playWindow(c), n = Math.max(2, Math.round((b - a) / 2) + 1), out: CamKey[] = [];
	for (let i = 0; i < n; i++) {
		const u = i / (n - 1), t = a + (b - a) * u;
		if (style === 'orbit') out.push({ t, yaw: 0.4 + u * Math.PI * 1.3, pitch: 0.22, dist: 1.1, fov: 0 });
		else if (style === 'pushin') out.push({ t, yaw: 0.5, pitch: 0.18, dist: 2.2 - u * 1.4, fov: 0 });
		else if (style === 'sweep') out.push({ t, yaw: -0.9 + u * 1.8, pitch: 0.12 + 0.1 * Math.sin(u * Math.PI), dist: 1.0, fov: 0 });
		else out.push({ t, yaw: 0.9 - u * 0.5, pitch: -0.12 + u * 0.1, dist: 0.7, fov: 62 });
	}
	return out;
}

/** The frames an export renders: how many, and the clip time of frame i. */
export const frameCount = (c: Clip, fps: number): number => Math.max(1, Math.round(outputSeconds(c) * fps));
export const frameTime = (c: Clip, i: number, fps: number): number => clipTimeAt(c, i / fps);

// ---- keeping clips on this device ----
type Store = Pick<Storage, 'getItem' | 'setItem'>;
const round = (n: number, digits: number) => (Number.isFinite(n) ? Number(n.toPrecision(digits)) : 0);
export function pack(c: Clip): string {
	return JSON.stringify({ ...c, samples: c.samples.map((s) => ({ ...s, t: round(s.t, 6), pos: s.pos.map((x) => round(x, 10)), vel: s.vel.map((x) => round(x, 8)), jd: round(s.jd, 14), att: s.att.map((x) => round(x, 6)), th: round(s.th, 3) })) });
}
export function loadClips(store: Pick<Storage, 'getItem'> | null): Clip[] { try { const j = JSON.parse(store?.getItem(KEY) ?? '[]') as Clip[]; return Array.isArray(j) ? j.filter((c) => c && c.v === 1 && Array.isArray(c.samples) && c.samples.length > 1) : []; } catch { return []; } }
/** Save the newest clips that fit; returns how many were kept (older ones drop out first). */
export function saveClips(store: Store | null, clips: Clip[]): number {
	if (!store) return 0; const keep = clips.slice(-MAX_CLIPS), parts = keep.map(pack);
	while (parts.length > 1 && parts.reduce((n, p) => n + p.length, 0) > MAX_BYTES) parts.shift();
	for (;;) { try { store.setItem(KEY, `[${parts.join(',')}]`); return parts.length; } catch { if (parts.length <= 1) return 0; parts.shift(); } }
}
