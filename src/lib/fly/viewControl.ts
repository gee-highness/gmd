// src/lib/fly/viewControl.ts
// The player's hand on the camera, the same in every view and every scene: drag to turn it, wheel or pinch to zoom,
// double-click to put it back. Outside views orbit the ship; inside views turn your head and narrow the lens.

export class ViewControl {
	/** outside: orbit angles (radians) and distance multiple */
	yaw = 0; pitch = 0; zoom = 1;
	/** seat view: head angles and lens multiple (smaller sees further) */
	lookYaw = 0; lookPitch = 0; lens = 1;

	drag(dx: number, dy: number, inside: boolean) {
		if (inside) { this.lookYaw = clamp(this.lookYaw + dx * 0.004 * this.lens, -2.8, 2.8); this.lookPitch = clamp(this.lookPitch + dy * 0.004 * this.lens, -1.3, 1.3); }
		else { this.yaw = wrap(this.yaw - dx * 0.006); this.pitch = clamp(this.pitch + dy * 0.005, -1.35, 1.35); }
	}
	/** factor > 1 moves away / widens the view */
	scale(factor: number, inside: boolean) {
		if (inside) this.lens = clamp(this.lens * factor, 0.25, 1.3);
		else this.zoom = clamp(this.zoom * factor, 0.3, 60);
	}
	reset(inside: boolean) { if (inside) { this.lookYaw = this.lookPitch = 0; this.lens = 1; } else { this.yaw = this.pitch = 0; this.zoom = 1; } }
	/** Has the player moved the outside camera off its usual seat behind the ship? */
	get moved() { return Math.abs(this.yaw) > 0.02 || Math.abs(this.pitch) > 0.02 || this.zoom > 1.4 || this.zoom < 0.7; }
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export interface LookHandlers { drag: (dx: number, dy: number) => void; scale: (factor: number) => void; reset: () => void }

/** Mouse, pen and touch on a canvas. Returns the function that takes the listeners away again. */
export function attachLook(el: HTMLElement, on: LookHandlers): () => void {
	const pts = new Map<number, { x: number; y: number }>(); let spread = 0;
	const gap = () => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
	const down = (e: PointerEvent) => { pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pts.size === 2) spread = gap(); };
	const move = (e: PointerEvent) => {
		const p = pts.get(e.pointerId); if (!p) return;
		const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
		if (pts.size === 1) on.drag(dx, dy);
		else if (pts.size === 2) { const g = gap(); if (spread > 0 && g > 0) on.scale(spread / g); spread = g; }
	};
	const up = (e: PointerEvent) => { pts.delete(e.pointerId); };
	const wheel = (e: WheelEvent) => { e.preventDefault(); on.scale(Math.exp(clamp(e.deltaY, -240, 240) * 0.0012)); };
	el.addEventListener('pointerdown', down); window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
	el.addEventListener('wheel', wheel, { passive: false }); el.addEventListener('dblclick', on.reset);
	return () => { el.removeEventListener('pointerdown', down); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); el.removeEventListener('wheel', wheel); el.removeEventListener('dblclick', on.reset); };
}
