// Eclipses: how much of the Sun's disc a nearby body hides, from the ship's point of view.
export type V3 = [number, number, number];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);

/** Area of overlap of two discs of angular radii a and b (radians) whose centres are `d` apart, as a fraction of the disc `b` (the Sun). */
export function discOverlap(a: number, b: number, d: number): number {
	if (d >= a + b) return 0;
	if (d <= Math.abs(a - b)) return a >= b ? 1 : (a * a) / (b * b);
	const A = a * a * Math.acos((d * d + a * a - b * b) / (2 * d * a)) + b * b * Math.acos((d * d + b * b - a * a) / (2 * d * b)) - 0.5 * Math.sqrt((-d + a + b) * (d + a - b) * (d - a + b) * (d + a + b));
	return Math.max(0, Math.min(1, A / (Math.PI * b * b)));
}

/** Fraction (0…1) of the Sun hidden by a body of `radius` centred at `bodyPos`, seen from the origin; the Sun is in unit direction `sunDir`, `sunDist` away, radius `sunRadius`. */
export function eclipseFraction(bodyPos: V3, radius: number, sunDir: V3, sunDist: number, sunRadius = 6.957e8): number {
	const r = len(bodyPos); if (r <= radius) return dot(bodyPos, sunDir) > 0 ? 1 : 0;
	const toBody: V3 = [bodyPos[0] / r, bodyPos[1] / r, bodyPos[2] / r];
	if (dot(toBody, sunDir) <= 0) return 0;
	return discOverlap(Math.asin(radius / r), Math.asin(Math.min(1, sunRadius / sunDist)), Math.acos(Math.max(-1, Math.min(1, dot(toBody, sunDir)))));
}
