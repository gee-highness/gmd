// Through the sound barrier: the vapour cone that flickers near Mach 1 in thick air, the boom as you pass it, and stall buffet.
export interface Sonic { cone: number; boom: boolean; buffet: number }
/** `rho` air density kg/m³, `alpha` angle of attack in radians. `prevMach` is last frame's value. */
export function sonic(mach: number, prevMach: number, rho: number, alpha: number, speed: number): Sonic {
	const air = Math.max(0, Math.min(1, rho / 1.0));
	const cone = Math.max(0, 1 - Math.abs(mach - 1.02) / 0.12) * air;
	const boom = air > 0.15 && prevMach < 1 !== mach < 1 && prevMach > 0;
	const over = Math.abs(alpha) - 0.3; // the wing stalls past 0.3 rad (sim/earthflight liftCoefficient)
	const buffet = over > 0 && speed > 40 ? Math.min(1, over / 0.25) * air : 0;
	return { cone, boom, buffet };
}
