/**
 * A camera that follows rather than being bolted on, after the way GTA V's does it: it swings in behind a moment late, keeps the
 * horizon mostly level when the ship banks, drops back and widens as you speed up, comes back behind you once you let go of the
 * mouse, and on foot lets you move within the picture before catching up.
 */
import type * as T from 'three';

const ease = (dt: number, rate: number) => 1 - Math.exp(-dt * rate);
export const HOLD_S = 2.5;

/** The player's choice: relaxed (follows, lags, drifts back) or fixed (bolted to the ship and to you). Kept on this computer. */
export const camPrefs = { fixed: (() => { try { return localStorage.getItem('fly.camera') === 'fixed'; } catch { return false; } })() };
export function setFixedCamera(fixed: boolean): void { camPrefs.fixed = fixed; try { localStorage.setItem('fly.camera', fixed ? 'fixed' : 'relaxed'); } catch { /* not kept: still set for now */ } }

export interface Chase { q: T.Quaternion; speed: number; pushed: number; idle: number; yaw: number; pitch: number; started: boolean }

export function createChase(THREE: typeof T) {
	const c: Chase = { q: new THREE.Quaternion(), speed: 0, pushed: 0, idle: HOLD_S, yaw: Number.NaN, pitch: Number.NaN, started: false };
	const f = new THREE.Vector3(), up = new THREE.Vector3(), x = new THREE.Vector3(), y = new THREE.Vector3(), m = new THREE.Matrix4(), want = new THREE.Quaternion();
	return {
		/**
		 * `att` is the ship's attitude, `worldUp` the way up (null in open space), `level` how much to hold the horizon (0..1),
		 * `look` the angles the player has the camera at. Returns the frame to hang the camera in and the angles to use.
		 */
		update(dt: number, att: T.Quaternion, worldUp: T.Vector3 | null, level: number, speed: number, look: { yaw: number; pitch: number }) {
			if (camPrefs.fixed) { c.q.copy(att); c.speed = speed; c.pushed = 0; c.started = true; c.yaw = look.yaw; c.pitch = look.pitch; return { q: c.q, yaw: look.yaw, pitch: look.pitch, dist: 1, fov: 0 }; }
			/* did the player move the camera? then leave it where they put it for a while */
			if (look.yaw !== c.yaw || look.pitch !== c.pitch) c.idle = c.started ? 0 : HOLD_S; else c.idle += dt;
			let { yaw, pitch } = look;
			if (c.idle >= HOLD_S && speed > 8) {
				const k = ease(dt, 1.6), turn = Math.atan2(Math.sin(yaw), Math.cos(yaw));
				yaw = turn - turn * k; pitch += (0.2 - pitch) * k;
			}
			c.yaw = yaw; c.pitch = pitch;
			f.set(0, 0, 1).applyQuaternion(att); up.set(0, 1, 0).applyQuaternion(att);
			if (worldUp && Math.abs(f.dot(worldUp)) < 0.9) up.lerp(worldUp, level).normalize();
			x.crossVectors(up, f).normalize(); y.crossVectors(f, x);
			want.setFromRotationMatrix(m.makeBasis(x, y, f));
			if (!c.started) { c.q.copy(want); c.speed = speed; c.started = true; }
			else c.q.slerp(want, ease(dt, 4.5));
			/* gathering speed leaves the camera behind; braking brings it up close */
			const was = c.speed; c.speed += (speed - c.speed) * ease(dt, 3);
			const surge = dt > 0 ? (c.speed - was) / dt : 0;
			c.pushed += (Math.max(-0.12, Math.min(0.22, surge / 200)) - c.pushed) * ease(dt, 2.5);
			const fast = Math.min(1, c.speed / 400);
			return { q: c.q, yaw, pitch, dist: 1 + 0.2 * fast + c.pushed, fov: 12 * fast };
		},
		reset() { c.started = false; c.idle = HOLD_S; },
	};
}

/** On foot: how far the camera is still behind you, in your floor's own x and z. Feed it where you are each frame. */
export function createLag() {
	let x = Number.NaN, z = 0, lx = 0, lz = 0;
	return (dt: number, atX: number, atZ: number): { x: number; z: number } => {
		const dx = atX - x, dz = atZ - z;
		if (Number.isNaN(x) || Math.hypot(dx, dz) > 3) { lx = 0; lz = 0; } else { lx += dx; lz += dz; }
		x = atX; z = atZ;
		if (camPrefs.fixed) { lx = 0; lz = 0; }
		const keep = Math.exp(-dt * 7); lx *= keep; lz *= keep;
		return { x: -lx, z: -lz };
	};
}
