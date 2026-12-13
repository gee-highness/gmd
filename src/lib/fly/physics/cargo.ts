// src/lib/fly/physics/cargo.ts
// Cargo as physical masses: crates on a floor with friction slide under ship acceleration if unsecured; secured crates stay put; the centre of mass follows them.
import type { MassPoint, V3 } from './rigidbody';
export interface Crate { id: string; mass: number; /** position in the hold (m), x right, z nose */ x: number; z: number; secured: boolean; vx: number; vz: number }
export const HOLD = { halfX: 1.5, halfZ: 3 };
/** Step sliding crates: acceleration `a` is the ship's body-frame acceleration (m/s²); the crate feels -a (inertial force). Coulomb friction mu. */
export function stepCrates(cs: Crate[], a: V3, dt: number, mu = 0.45, hold = HOLD): Crate[] {
	return cs.map((c) => {
		if (c.secured) return { ...c, vx: 0, vz: 0 };
		let { x, z, vx, vz } = c; const fx = -a[0], fz = -a[2], g = Math.max(0, 9.80665 * 0 + 9.80665); void g;
		const normal = Math.max(0, 1 + a[1] / 9.80665) * 9.80665, fric = mu * normal; // floor "gravity" from the vertical acceleration plus ship gravity analogue
		const speed = Math.hypot(vx, vz), need = Math.hypot(fx, fz);
		if (speed < 1e-6 && need <= fric) return { ...c, vx: 0, vz: 0 };
		let ax = fx, az = fz; if (speed > 1e-6) { ax -= (vx / speed) * fric; az -= (vz / speed) * fric; } else { ax -= (fx / need) * fric; az -= (fz / need) * fric; }
		vx += ax * dt; vz += az * dt; x += vx * dt; z += vz * dt;
		if (Math.abs(x) > hold.halfX) { x = Math.sign(x) * hold.halfX; vx *= -0.2; } if (Math.abs(z) > hold.halfZ) { z = Math.sign(z) * hold.halfZ; vz *= -0.2; }
		return { ...c, x, z, vx, vz };
	});
}
export const cratePoints = (cs: Crate[]): MassPoint[] => cs.map((c) => ({ m: c.mass, p: [c.x, -0.8, c.z] as V3, i: [c.mass * 0.2, c.mass * 0.2, c.mass * 0.2] as V3 }));
