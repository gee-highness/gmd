// Wind pushing on a ship in the air: the extra drag from air that is itself moving (the still-air drag is already in the flight model).
/** Acceleration, m/s², east and north, on a ship of `mass` kg with drag area `cdA` m² in air of density `rho` and wind `wind` (east, north, m/s). Gusts scale it by `gust` (0…1). */
export function windAccel(rho: number, wind: [number, number], mass: number, cdA: number, gust = 0): [number, number] {
	if (rho <= 0 || mass <= 0) return [0, 0];
	const g = 1 + 0.5 * gust, w: [number, number] = [wind[0] * g, wind[1] * g], sp = Math.hypot(w[0], w[1]), k = (0.5 * rho * sp * cdA) / mass;
	return [w[0] * k, w[1] * k];
}
/** Wind gets stronger with height above the ground, up to half as much again by 1.5 km. */
export const windAtHeight = (agl: number): number => 1 + 0.5 * Math.max(0, Math.min(1, agl / 1500));
/** A smooth 0…1 gust signal. */
export const gustAt = (t: number): number => 0.5 + 0.25 * Math.sin(t * 0.7) + 0.25 * Math.sin(t * 1.9 + 2);
