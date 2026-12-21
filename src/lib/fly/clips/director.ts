// src/lib/fly/clips/director.ts - the clip editor's controller (no React, no three.js). It records the flight, plays a clip back by handing the game a
// ship pose and a camera each frame, and renders a clip to a video one exact frame at a time: it waits until the ground and the buildings have loaded
// before it grabs each frame, so the picture is never half-loaded, and the video comes out at a steady frame rate however slow the computer is.
import { addKey, autoCamera, camAt, clipTimeAt, createRecorder, fadeAt, frameCount, frameTime, loadClips, outputSeconds, removeKey, sampleAt, saveClips, type CamKey, type Clip, type ClipSample, type DirectorStyle } from './clip';
import { WebmWriter, type WebmCodec } from './webm';

export type DirState = 'idle' | 'recording' | 'playing' | 'exporting';
export interface Drive { sample: ClipSample; cam: CamKey | null; fade: number; exporting: boolean }
export interface ExportOpts { width: number; height: number; fps: number; mbps: number; settle: number }
export interface ExportView { stage: 'starting' | 'rendering' | 'encoding' | 'done' | 'error'; frame: number; total: number; message: string; url: string | null; bytes: number; name: string }
export const EXPORT_SIZES: { label: string; w: number; h: number }[] = [{ label: '1280 x 720', w: 1280, h: 720 }, { label: '1920 x 1080', w: 1920, h: 1080 }, { label: '2560 x 1440', w: 2560, h: 1440 }];

export class ClipDirector {
	shipId = 'kestrel'; state: DirState = 'idle'; clips: Clip[] = []; selected = ''; playT = 0; paused = true; recSeconds = 0; note = '';
	/** the camera as the player has it right now (the game fills this in every frame) */ live: CamKey = { t: 0, yaw: 0.4, pitch: 0.25, dist: 1, fov: 0 };
	exp: ExportView | null = null; wantSize: { w: number; h: number } | null = null; sizeApplied = false; restoreSize = false;
	private ver = 0; private lastPing = 0; private listeners = new Set<() => void>(); private rec = createRecorder();
	private e: { opts: ExportOpts; i: number; total: number; clip: Clip; writer: WebmWriter; enc: VideoEncoder; settled: number; since: number; pending: number; scratch: HTMLCanvasElement | null } | null = null;
	subscribe = (fn: () => void): (() => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
	getVersion = (): number => this.ver;
	private ping(force = true) { const now = Date.now(); if (!force && now - this.lastPing < 160) return; this.lastPing = now; this.ver++; this.listeners.forEach((f) => f()); }
	get clip(): Clip | null { return this.clips.find((c) => c.id === this.selected) ?? null; }
	/** Seconds into the finished video that are showing. */
	get length(): number { const c = this.clip; return c ? outputSeconds(c) : 0; }

	load(store: Pick<Storage, 'getItem'> | null) { this.clips = loadClips(store); if (!this.clip && this.clips.length) this.selected = this.clips[this.clips.length - 1]!.id; this.ping(); }
	private save(store: Pick<Storage, 'getItem' | 'setItem'> | null) { const kept = saveClips(store, this.clips); if (kept < this.clips.length) { this.clips = this.clips.slice(this.clips.length - kept); this.note = kept ? 'Storage is full: older clips were removed.' : 'Could not save the clip on this device.'; } }

	// ---- recording ----
	startRecording() { if (this.state !== 'idle') return false; this.rec = createRecorder(); this.state = 'recording'; this.recSeconds = 0; this.note = 'Recording: press F10 to stop.'; this.ping(); return true; }
	/** Call every frame while recording (only samples when `build` is allowed to run). */
	record(now: number, build: () => Omit<ClipSample, 't'>): void {
		if (this.state !== 'recording') return;
		if (!this.rec.push(now, build)) { this.note = 'Recording full (4 minutes): stopped.'; this.ping(); window.setTimeout(() => this.onFull?.(), 0); return; }
		this.recSeconds = this.rec.seconds; this.ping(false);
	}
	onFull: (() => void) | null = null;
	stopRecording(store: Pick<Storage, 'getItem' | 'setItem'> | null) {
		if (this.state !== 'recording') return null;
		const n = this.clips.length + 1, c = this.rec.finish(`Clip ${n}`, this.shipId); this.state = 'idle';
		if (!c) { this.note = 'That was too short to keep.'; this.ping(); return null; }
		this.clips.push(c); this.selected = c.id; this.save(store); this.note = `Saved ${c.name}: ${outputSeconds(c).toFixed(1)} s.`; this.ping(); return c;
	}

	// ---- editing ----
	select(id: string) { if (this.state === 'idle' || this.state === 'playing') { this.selected = id; this.playT = 0; this.ping(); } }
	update(patch: Partial<Pick<Clip, 'name' | 'trim' | 'speed' | 'fadeIn' | 'fadeOut'>>, store: Pick<Storage, 'getItem' | 'setItem'> | null) { const c = this.clip; if (!c) return; Object.assign(c, patch); this.playT = Math.min(this.playT, outputSeconds(c)); this.save(store); this.ping(); }
	remove(id: string, store: Pick<Storage, 'getItem' | 'setItem'> | null) { if (this.state !== 'idle') return; this.clips = this.clips.filter((c) => c.id !== id); if (this.selected === id) this.selected = this.clips[this.clips.length - 1]?.id ?? ''; this.save(store); this.ping(); }
	private edit(fn: (c: Clip) => Clip, store: Pick<Storage, 'getItem' | 'setItem'> | null) { const i = this.clips.findIndex((c) => c.id === this.selected); if (i < 0) return; this.clips[i] = fn(this.clips[i]!); this.save(store); this.ping(); }
	/** A camera key at the playhead, taking the camera as it is now. */
	addCamKey(store: Pick<Storage, 'getItem' | 'setItem'> | null) { const c = this.clip; if (!c) return; const t = clipTimeAt(c, this.playT); this.edit((x) => addKey(x, { ...this.live, t }), store); }
	removeCamKey(t: number, store: Pick<Storage, 'getItem' | 'setItem'> | null) { this.edit((x) => removeKey(x, t), store); }
	clearCam(store: Pick<Storage, 'getItem' | 'setItem'> | null) { this.edit((x) => ({ ...x, cam: [] }), store); }
	autoCam(style: DirectorStyle, store: Pick<Storage, 'getItem' | 'setItem'> | null) { this.edit((x) => ({ ...x, cam: autoCamera(x, style) }), store); }

	// ---- playback ----
	play(fromStart = false) { if (!this.clip || (this.state !== 'idle' && this.state !== 'playing')) return false; this.state = 'playing'; if (fromStart || this.playT >= this.length - 0.01) this.playT = 0; this.paused = false; this.ping(); return true; }
	pause() { if (this.state === 'playing') { this.paused = true; this.ping(); } }
	seek(out: number) { if (this.state === 'playing' || this.state === 'idle') { this.playT = Math.max(0, Math.min(this.length, out)); if (this.state === 'idle' && this.clip) { this.state = 'playing'; this.paused = true; } this.ping(); } }
	stop() { if (this.state === 'playing') { this.state = 'idle'; this.paused = true; this.ping(); } }

	/** Once a frame. Returns what the game should show (the ship's pose, the camera) while a clip plays or exports; null otherwise. */
	frame(dt: number): Drive | null {
		const c = this.clip;
		if (this.state === 'playing' && c) {
			if (!this.paused) { this.playT += dt; if (this.playT >= this.length) { this.playT = this.length; this.paused = true; this.ping(); } else this.ping(false); }
			const t = clipTimeAt(c, this.playT), s = sampleAt(c, t); return s ? { sample: s, cam: camAt(c.cam, t), fade: 1, exporting: false } : null;
		}
		if (this.state === 'exporting' && this.e) {
			const { clip, i, opts } = this.e, t = frameTime(clip, Math.min(i, this.e.total - 1), opts.fps), s = sampleAt(clip, t); return s ? { sample: s, cam: camAt(clip.cam, t), fade: fadeAt(clip, i / opts.fps), exporting: true } : null;
		}
		return null;
	}

	// ---- export ----
	async startExport(opts: ExportOpts, canvas: HTMLCanvasElement): Promise<void> {
		const clip = this.clip; if (!clip || this.state !== 'idle' && this.state !== 'playing') return;
		const base = clip.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase() || 'clip';
		const fail = (message: string) => { this.exp = { stage: 'error', frame: 0, total: 0, message, url: null, bytes: 0, name: base }; this.state = 'idle'; this.wantSize = null; this.restoreSize = this.sizeApplied; this.ping(); };
		if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') { fail('This browser cannot encode video (it needs Chrome or Edge).'); return; }
		const w = opts.width & ~1, h = opts.height & ~1, total = frameCount(clip, opts.fps);
		this.state = 'exporting'; this.exp = { stage: 'starting', frame: 0, total, message: 'Starting the encoder', url: null, bytes: 0, name: base }; this.wantSize = { w, h }; this.sizeApplied = false; this.ping();
		let codec: WebmCodec = 'V_VP9', cs = 'vp09.00.10.08';
		const cfg = (c: string): VideoEncoderConfig => ({ codec: c, width: w, height: h, bitrate: Math.round(opts.mbps * 1e6), framerate: opts.fps });
		try { if (!(await VideoEncoder.isConfigSupported(cfg(cs))).supported) { codec = 'V_VP8'; cs = 'vp8'; if (!(await VideoEncoder.isConfigSupported(cfg(cs))).supported) throw new Error('no supported codec'); } } catch { fail('This browser has no video encoder for that size.'); return; }
		const writer = new WebmWriter(w, h, opts.fps, codec);
		const enc = new VideoEncoder({ output: (chunk) => { const d = new Uint8Array(chunk.byteLength); chunk.copyTo(d); writer.add(d, chunk.timestamp / 1000, chunk.type === 'key'); }, error: (err) => { this.fail(String(err.message || err)); } });
		enc.configure(cfg(cs));
		this.e = { opts: { ...opts, width: w, height: h }, i: 0, total, clip: { ...clip }, writer, enc, settled: 0, since: performance.now(), pending: 0, scratch: null };
		this.exp = { ...this.exp, stage: 'rendering', message: 'Rendering: waiting for the ground to load before each frame' }; this.ping();
		void canvas;
	}
	private fail(message: string) { try { this.e?.enc.close(); } catch { /* already closed */ } this.e = null; this.exp = { stage: 'error', frame: this.exp?.frame ?? 0, total: this.exp?.total ?? 0, message, url: null, bytes: 0, name: this.exp?.name ?? 'clip' }; this.state = 'idle'; this.wantSize = null; this.restoreSize = this.sizeApplied; this.ping(); }
	cancelExport() { if (this.state === 'exporting') this.fail('Export cancelled.'); }
	/** After the game has drawn the frame. `ready`: the ground and buildings have finished loading. */
	afterRender(canvas: HTMLCanvasElement, ready: boolean): void {
		const e = this.e; if (this.state !== 'exporting' || !e || !this.exp || this.exp.stage !== 'rendering' || !this.sizeApplied) return;
		if (ready) e.settled++; else e.settled = 0;
		const waited = performance.now() - e.since, give = waited > 25_000; // never wait forever on one frame (offline, or a tile that will not come)
		if (e.settled < e.opts.settle && !give) return;
		if (e.enc.encodeQueueSize > 6) return; // let the encoder catch up
		try {
			const d = this.frameFade(e.clip, e.i, e.opts.fps); let src: CanvasImageSource = canvas;
			if (d < 0.999) { const s = (e.scratch ??= document.createElement('canvas')); if (s.width !== canvas.width || s.height !== canvas.height) { s.width = canvas.width; s.height = canvas.height; } const g = s.getContext('2d')!; g.globalAlpha = 1; g.fillStyle = '#000'; g.fillRect(0, 0, s.width, s.height); g.globalAlpha = d; g.drawImage(canvas, 0, 0); src = s; }
			const vf = new VideoFrame(src, { timestamp: Math.round((e.i * 1e6) / e.opts.fps) }); e.enc.encode(vf, { keyFrame: e.i % (e.opts.fps * 2) === 0 }); vf.close();
		} catch (err) { this.fail(`Could not grab a frame: ${String((err as Error).message ?? err)}`); return; }
		e.i++; e.settled = 0; e.since = performance.now(); this.exp = { ...this.exp, frame: e.i }; this.ping(false);
		if (e.i >= e.total) { this.exp = { ...this.exp, stage: 'encoding', message: 'Finishing the file' }; this.ping(); void this.finishExport(e); }
	}
	private frameFade(c: Clip, i: number, fps: number): number { return fadeAt(c, i / fps); }
	private async finishExport(e: NonNullable<ClipDirector['e']>) {
		try { await e.enc.flush(); e.enc.close(); const bytes = e.writer.finish(); const blob = new Blob([bytes as BlobPart], { type: 'video/webm' }); const url = URL.createObjectURL(blob); this.e = null; this.exp = { stage: 'done', frame: e.total, total: e.total, message: 'Done', url, bytes: blob.size, name: this.exp?.name ?? 'clip' }; this.state = 'idle'; this.wantSize = null; this.restoreSize = this.sizeApplied; this.ping(); }
		catch (err) { this.fail(`Could not finish the file: ${String((err as Error).message ?? err)}`); }
	}
	dismissExport() { if (this.exp?.url) URL.revokeObjectURL(this.exp.url); this.exp = null; this.ping(); }
}
