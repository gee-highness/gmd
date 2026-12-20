// Re-entry heating that actually hurts: the skin warms with the stagnation heat flux, radiates heat away, and past its limit eats the hull.
export const SKIN = { heatCapacity: 4.0e4, emissivity: 0.85, ambient: 250, limit: 1900, damagePerKPerS: 4e-5 } as const;
const SIGMA = 5.670374e-8;
export interface Skin { temp: number; hull: number }
export const newSkin = (): Skin => ({ temp: SKIN.ambient, hull: 1 });
/** Advance by `dt` seconds with incoming heat flux (W/m²). `shield` 0..1 is the fraction a heat shield rejects. */
/** Stagnation heat flux (W/m²) on the skin: Sutton–Graves. Nothing heats the skin while the quantum drive carries the ship: it is not flying through the air. */
export const skinFlux = (rho: number, speed: number, jumping: boolean): number => (rho > 1e-9 && !jumping ? 1.7415e-4 * Math.sqrt(rho / 1.5) * speed ** 3 : 0);
export function stepSkin(s: Skin, flux: number, dt: number, shield = 0): Skin {
	if (!(dt > 0)) return s;
	let { temp, hull } = s; const q = Math.max(0, Number.isFinite(flux) ? flux : 0) * (1 - Math.min(0.95, Math.max(0, shield)));
	for (let left = dt; left > 1e-9; left -= 0.1) {
		const h = Math.min(0.1, left);
		temp = Math.max(SKIN.ambient, temp + ((q - SKIN.emissivity * SIGMA * (temp ** 4 - SKIN.ambient ** 4)) / SKIN.heatCapacity) * h);
		temp = Math.min(temp, 6000);
		if (temp > SKIN.limit) hull = Math.max(0, hull - (temp - SKIN.limit) * SKIN.damagePerKPerS * h);
	}
	return { temp, hull };
}
export const skinWarning = (s: Skin): '' | 'hot' | 'burning' => (s.temp > SKIN.limit ? 'burning' : s.temp > SKIN.limit * 0.75 ? 'hot' : '');
