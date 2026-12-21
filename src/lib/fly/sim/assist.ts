// Gravity assists: a fly-by of a planet bends the ship's path and, seen from the Sun, adds or removes speed. Planar, patched-conic.
/** Turn angle (rad) of a hyperbolic fly-by with excess speed vInf (m/s) and closest approach radius rp (m) around a body with gravitational parameter mu. */
export const turnAngle = (mu: number, vInf: number, rp: number): number => 2 * Math.asin(1 / (1 + (rp * vInf * vInf) / mu));
/** The best speed change relative to the Sun (m/s) a fly-by can give: the ship's excess speed vector is rotated by the turn angle; the planet moves at vPlanet. Returns the change in speed magnitude when turning the best way. */
export function assistGain(mu: number, vInf: number, rp: number, vPlanet: number, approachAngle: number): { dv: number; turn: number } {
	const turn = turnAngle(mu, vInf, rp), vin: [number, number] = [vPlanet + vInf * Math.cos(approachAngle), vInf * Math.sin(approachAngle)];
	const rot = (a: number): number => { const x = vInf * Math.cos(approachAngle + a), y = vInf * Math.sin(approachAngle + a); return Math.hypot(vPlanet + x, y); };
	const vin0 = Math.hypot(vin[0], vin[1]);
	return { dv: Math.max(rot(turn) - vin0, rot(-turn) - vin0), turn };
}
/** Smallest safe fly-by radius: just above the atmosphere (or 5 % over the surface when there is none). */
export const minPeriapsis = (radius: number, atmosphereTop = 0): number => radius + Math.max(atmosphereTop, radius * 0.05);
