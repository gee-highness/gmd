// The mining beam: hold the rock's heat inside the band and it breaks off ore; push too hard and the beam shuts down to cool.
export interface Drill { heat: number; lockout: number; rockKg: number; oreKg: number }
export const BAND = { low: 0.55, high: 0.8 };
export const ORE_KG_PER_S = 9;

export const newDrill = (rockKg = 400): Drill => ({ heat: 0, lockout: 0, rockKg, oreKg: 0 });

export function stepDrill(d: Drill, power: number, dt: number): { drill: Drill; gained: number; overheated: boolean } {
	const lockout = Math.max(0, d.lockout - dt), p = lockout > 0 || d.rockKg <= 0 ? 0 : Math.max(0, Math.min(1, power));
	const heat = Math.max(0, d.heat + (p * 0.75 - 0.32) * dt);
	if (heat >= 1) return { drill: { ...d, heat: 0.99, lockout: 4 }, gained: 0, overheated: true };
	const gained = p > 0 && heat >= BAND.low && heat <= BAND.high ? Math.min(d.rockKg, ORE_KG_PER_S * dt) : 0;
	return { drill: { heat, lockout, rockKg: d.rockKg - gained, oreKg: d.oreKg + gained }, gained, overheated: false };
}
