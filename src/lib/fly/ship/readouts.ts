// src/lib/fly/ship/readouts.ts
// The screens on the dashboard: small canvases that show what the ship is really doing, seen from the seat.
import type * as T from 'three';
import { speedText } from '../hud/arc';

type Three = typeof import('three');
type V = [number, number, number];
export type Page = 'flight' | 'ship' | 'nav';
export interface Readings { speed: number; alt: number; vertical: number; throttle: number; fuel: number; heat: number; hull: number; mode: string }

/** A screen centred at `at`; `u` runs left to right for the pilot and `n` is the way the glass faces. */
export function addReadout(THREE: Three, parent: T.Object3D, page: Page, at: V, u: V, n: V, w: number, h: number): void {
	if (typeof document === 'undefined') return;
	const canvas = document.createElement('canvas'); canvas.width = 256; canvas.height = Math.round((256 * h) / w);
	const ctx = canvas.getContext('2d'); if (!ctx) return;
	const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace;
	const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, transparent: true, toneMapped: false }));
	const U = new THREE.Vector3(...u).normalize(), N = new THREE.Vector3(...n).normalize(), up = N.clone().cross(U);
	mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(U, up, N)); mesh.position.set(...at);
	mesh.name = 'readout'; mesh.userData.readout = { page, ctx, map };
	parent.add(mesh);
}

const metres = (m: number) => (Math.abs(m) >= 1e9 ? `${(m / 1.495978707e11).toFixed(3)} AU` : Math.abs(m) >= 100_000 ? `${Math.round(m / 1000).toLocaleString('en-US')} km` : `${Math.round(m).toLocaleString('en-US')} m`);
function draw(c: CanvasRenderingContext2D, page: Page, d: Readings) {
	const W = c.canvas.width, H = c.canvas.height;
	c.clearRect(0, 0, W, H); c.fillStyle = 'rgba(6,22,32,0.92)'; c.fillRect(0, 0, W, H);
	c.strokeStyle = '#2f8fb0'; c.lineWidth = 3; c.strokeRect(3, 3, W - 6, H - 6);
	const text = (s: string, x: number, y: number, px: number, col = '#bff4ff', align: CanvasTextAlign = 'left') => { c.fillStyle = col; c.font = `bold ${px}px monospace`; c.textAlign = align; c.fillText(s, x, y); };
	const bar = (label: string, v: number, y: number, goodHigh: boolean) => {
		const k = Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0)), bad = goodHigh ? k < 0.25 : k > 0.75;
		text(label, 14, y + 15, 18, '#7fbfd2'); c.fillStyle = 'rgba(120,200,230,0.18)'; c.fillRect(78, y, W - 140, 18);
		c.fillStyle = bad ? '#ff8a66' : '#5fe0ff'; c.fillRect(78, y, (W - 140) * k, 18); text(`${Math.round(k * 100)}`, W - 14, y + 15, 18, '#bff4ff', 'right');
	};
	const step = (H - 16) / 4;
	if (page === 'ship') { bar('HULL', d.hull, 12, true); bar('FUEL', d.fuel, 12 + step, true); bar('HEAT', d.heat, 12 + step * 2, false); bar('THR', d.throttle, 12 + step * 3, true); return; }
	if (page === 'flight') {
		const s = speedText(d.speed);
		text('SPEED', 14, H * 0.2, 16, '#7fbfd2'); text(`${s.v} ${s.u}`, W - 14, H * 0.42, Math.min(44, H * 0.26), '#e8fbff', 'right');
		text('HEIGHT', 14, H * 0.62, 16, '#7fbfd2'); text(metres(d.alt), W - 14, H * 0.86, Math.min(38, H * 0.22), '#e8fbff', 'right');
		return;
	}
	text('CLIMB', 14, H * 0.2, 16, '#7fbfd2'); text(`${d.vertical >= 0 ? '▲' : '▼'} ${Math.abs(d.vertical) < 1000 ? `${Math.abs(d.vertical).toFixed(1)} m/s` : `${(Math.abs(d.vertical) / 1000).toFixed(2)} km/s`}`, W - 14, H * 0.44, Math.min(36, H * 0.22), d.vertical < -15 ? '#ffb4a2' : '#e8fbff', 'right');
	text('MODE', 14, H * 0.66, 16, '#7fbfd2'); text(d.mode.toUpperCase().slice(0, 14), W - 14, H * 0.88, Math.min(30, H * 0.2), '#9be7ff', 'right');
}

/** Redraw every screen under `root`, a few times a second at most. */
export function paintReadouts(root: T.Object3D, d: Readings): void {
	const now = typeof performance !== 'undefined' ? performance.now() : 0;
	if (now - ((root.userData.paintedAt as number) ?? -1e9) < 150) return;
	root.userData.paintedAt = now;
	root.traverse((o) => { const r = o.userData.readout as { page: Page; ctx: CanvasRenderingContext2D; map: T.CanvasTexture } | undefined; if (r) { draw(r.ctx, r.page, d); r.map.needsUpdate = true; } });
}
