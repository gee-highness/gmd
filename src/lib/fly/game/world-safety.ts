// Safety physics: depressurisation timers and flung objects, spin gravity, magnetic boots, EVA jetpack propellant.
export const SUIT_AIR_S = 20 * 60;
/** Cabin leak through a hole of `holeM2`: pressure decay time constant (s) = V / (A * c), c ≈ 250 m/s choked flow near sea level. */
export const leakTau = (volM3: number, holeM2: number) => volM3 / Math.max(1e-9, holeM2 * 250);
export const pressureAfter = (p0: number, tau: number, t: number) => p0 * Math.exp(-t / tau);
/** Seconds of useful consciousness: ~15 s below 6 kPa, much longer above 20 kPa; with a suit it is the suit air. */
export const timeToUnconscious = (kPa: number, suited: boolean) => (suited ? SUIT_AIR_S : kPa > 35 ? Infinity : kPa > 20 ? 120 : kPa > 6 ? 40 : 15);
/** Outward speed (m/s) of an unsecured object near a breach, falling as pressure drops. */
export const flungSpeed = (kPa: number, massKg: number, holeM2: number) => Math.min(30, (kPa * 1000 * holeM2) / Math.max(0.1, massKg) * 0.05);
/** Spin gravity: centripetal acceleration (m/s²) at radius r with spin rate (rpm); and the rpm for a target g (comfort limit ≈ 2 rpm up to 4 rpm). */
export const spinG = (rM: number, rpm: number) => rM * ((rpm * 2 * Math.PI) / 60) ** 2;
export const rpmForG = (rM: number, g = 9.80665) => (Math.sqrt(g / rM) * 60) / (2 * Math.PI);
export const comfortable = (rM: number, g = 9.80665) => rpmForG(rM, g) <= 2;
/** Coriolis lateral acceleration of something moving at v m/s along the spin axis-perpendicular. */
export const coriolis = (rpm: number, v: number) => 2 * v * ((rpm * 2 * Math.PI) / 60);
/** Boots: down is the surface normal while attached; releasing needs a push above `pull`. */
export const bootsDown = (normal: [number, number, number], on: boolean): [number, number, number] => (on ? [-normal[0], -normal[1], -normal[2]] : [0, 0, 0]);
export const canDetach = (pushMs: number, on: boolean) => !on || pushMs > 0.8;
export interface Eva { propKg: number; ispS: number; massKg: number }
/** Jetpack burn: returns new propellant and the Δv achieved. */
export function jetpack(e: Eva, dvWanted: number): { propKg: number; dv: number } { const ve = e.ispS * 9.80665, need = e.massKg * (1 - Math.exp(-dvWanted / ve)), used = Math.min(need, e.propKg), dv = ve * Math.log(e.massKg / (e.massKg - used)); return { propKg: e.propKg - used, dv }; }
