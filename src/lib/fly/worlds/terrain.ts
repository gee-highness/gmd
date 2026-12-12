// src/lib/fly/worlds/terrain.ts
// Procedural terrain for every solid body, deterministic, in metres above the mean radius: macro relief from the real large features (maria and
// basins on the Moon, Tharsis / Olympus Mons / Hellas / Valles Marineris on Mars from lib/astro/marsMap.ts, Maxwell Montes on Venus, Caloris on Mercury...)
// plus a crater population (power-law sizes, depth-diameter laws) so surfaces look and fly like the real thing. The Earth is not here: it uses the real DEM pipeline.
import { angularDistance } from '../../astro/marsMap';
import { hash01 } from '../earth/future/styles';
import { type BodyId, bodyById } from './bodies';

const rad = Math.PI / 180;
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Region: centre, radius km, height m at centre (negative = basin), profile 'cone' | 'bowl' | 'plateau'. */
interface Region { lat: number; lon: number; rKm: number; h: number; shape: 'cone' | 'bowl' | 'plateau' }
const REGIONS: Partial<Record<BodyId, Region[]>> = {
	Moon: [
		{ lat: 32.8, lon: -15.6, rKm: 600, h: -2600, shape: 'bowl' }, { lat: 28, lon: 17.5, rKm: 350, h: -2200, shape: 'bowl' }, { lat: 17, lon: 59, rKm: 250, h: -2400, shape: 'bowl' },
		{ lat: 8.5, lon: 31, rKm: 400, h: -2000, shape: 'bowl' }, { lat: 18, lon: -57, rKm: 1500, h: -1400, shape: 'plateau' }, { lat: -53, lon: -169, rKm: 1250, h: -6500, shape: 'bowl' },
		{ lat: -85, lon: 20, rKm: 120, h: 1800, shape: 'plateau' },
	],
	Mars: [
		{ lat: 18.65, lon: -133.8, rKm: 300, h: 21_900, shape: 'cone' }, { lat: 1, lon: -113, rKm: 300, h: 14_000, shape: 'cone' }, { lat: 11, lon: -121, rKm: 300, h: 14_000, shape: 'cone' }, { lat: -9, lon: -104, rKm: 300, h: 14_000, shape: 'cone' },
		{ lat: 5, lon: -105, rKm: 1700, h: 7000, shape: 'plateau' }, { lat: 25, lon: 147, rKm: 700, h: 5000, shape: 'plateau' }, { lat: -42, lon: 70, rKm: 1000, h: -8200, shape: 'bowl' },
		{ lat: -50, lon: -43, rKm: 400, h: -3500, shape: 'bowl' }, { lat: -13, lon: -75, rKm: 250, h: -5500, shape: 'bowl' }, { lat: -13, lon: -63, rKm: 250, h: -6500, shape: 'bowl' }, { lat: -12, lon: -52, rKm: 250, h: -5500, shape: 'bowl' },
		{ lat: 18.4, lon: 77.5, rKm: 28, h: -1500, shape: 'bowl' }, { lat: -5.4, lon: 137.8, rKm: 77, h: -3000, shape: 'bowl' },
	],
	Mercury: [{ lat: 30.5, lon: -170.2, rKm: 800, h: -3000, shape: 'bowl' }],
	Venus: [{ lat: 65.2, lon: 3.3, rKm: 400, h: 10_800, shape: 'cone' }, { lat: 70, lon: 0, rKm: 1500, h: 3000, shape: 'plateau' }, { lat: -5, lon: 100, rKm: 1500, h: 3000, shape: 'plateau' }],
	Io: [{ lat: 13, lon: -310 + 360, rKm: 100, h: -1500, shape: 'bowl' }, { lat: 20, lon: 0, rKm: 150, h: 9000, shape: 'cone' }],
	Titan: [{ lat: 68, lon: -50, rKm: 500, h: -400, shape: 'bowl' }],
	// Sputnik Planitia is a 1,000 km nitrogen-ice basin about 3 km deep; Tombaugh Regio's mountains stand ~3.5 km (New Horizons)
	Pluto: [{ lat: 25, lon: 175, rKm: 500, h: -3000, shape: 'bowl' }, { lat: -12, lon: 150, rKm: 120, h: 3500, shape: 'plateau' }, { lat: 0, lon: 135, rKm: 350, h: 1200, shape: 'plateau' }],
};
/** Crater population per body: [largest diameter km, number of size octaves, spatial density multiplier]; none for ice-smooth or resurfaced worlds. */
const CRATERS: Partial<Record<BodyId, [number, number, number]>> = {
	Moon: [180, 8, 1.0], Mercury: [160, 8, 0.9], Mars: [120, 7, 0.55], Callisto: [150, 8, 1.2], Ganymede: [120, 7, 0.6], Europa: [20, 4, 0.1], Venus: [40, 3, 0.05], Titan: [60, 4, 0.1], Triton: [30, 4, 0.1], Pluto: [40, 4, 0.12], Charon: [60, 5, 0.3], Io: [8, 2, 0.02],
};
const SEED: Record<string, number> = { Moon: 11, Mercury: 23, Mars: 37, Callisto: 41, Ganymede: 53, Europa: 61, Venus: 71, Titan: 83, Triton: 97, Pluto: 109, Charon: 113, Io: 101 };

function regionHeight(r: Region, distKm: number): number {
	const x = distKm / r.rKm; if (x >= 1.6) return 0;
	if (r.shape === 'cone') return r.h * (x < 1 ? 1 - x * x * 0.6 - (x ** 6) * 0.4 : 0) ; // steep shield with caldera-flat summit
	if (r.shape === 'bowl') return x < 1 ? r.h * (1 - x * x) : r.h < 0 ? -r.h * 0.05 * Math.exp(-(((x - 1) / 0.12) ** 2)) : 0; // basin floor plus a low rim lip
	return r.h * (1 - smooth(0.6, 1.3, x)); // plateau with soft edge
}
const unit = (lat: number, lon: number): [number, number, number] => [Math.cos(lat * rad) * Math.cos(lon * rad), Math.cos(lat * rad) * Math.sin(lon * rad), Math.sin(lat * rad)];

/** Crater contribution at a point: loops octaves of jittered 3D cells; each crater has a rim, a bowl (simple <15 km, complex deeper laws), and degraded older ones are shallower. */
function craterHeight(id: BodyId, lat: number, lon: number, radiusKm: number, minKm = 0): number {
	const spec = CRATERS[id]; if (!spec) return 0;
	const [dMax, octaves, dens] = spec, p = unit(lat, lon), seed = SEED[id] ?? 1; let h = 0;
	for (let k = 0; k < octaves; k++) {
		const D = dMax / 2 ** k; if (D < minKm) break; // level-of-detail: skip craters too small to resolve
		const cell = D * 2.6; // km: one potential crater per cell with probability ~dens, count ∝ D^-2
		const cx = p[0] * radiusKm / cell, cy = p[1] * radiusKm / cell, cz = p[2] * radiusKm / cell;
		const ix = Math.floor(cx), iy = Math.floor(cy), iz = Math.floor(cz);
		for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
			const gx = ix + dx, gy = iy + dy, gz = iz + dz, s = Math.imul(gx, 73856093) ^ Math.imul(gy, 19349663) ^ Math.imul(gz, 83492791) ^ Math.imul(k + 1, 2654435761) ^ seed;
			if (hash01(s) > Math.min(0.9, 0.18 * dens * 2 ** (k * 0.35))) continue;
			const px = (gx + hash01(s + 1)) * cell, py = (gy + hash01(s + 2)) * cell, pz = (gz + hash01(s + 3)) * cell;
			// distance on the surface from the point to the crater centre projected onto the sphere (chord ≈ arc for crater sizes ≪ radius)
			const n = Math.hypot(px, py, pz) || 1, qx = px / n * radiusKm, qy = py / n * radiusKm, qz = pz / n * radiusKm;
			const d = Math.hypot(p[0] * radiusKm - qx, p[1] * radiusKm - qy, p[2] * radiusKm - qz), x = d / (D / 2);
			if (x >= 1.5) continue;
			const depthKm = D < 15 ? 0.2 * D : 1.044 * D ** 0.301, age = 0.5 + 0.5 * hash01(s + 4); // older = shallower
			const bowl = x < 1 ? -depthKm * age * (1 - x * x) : 0, rim = 0.04 * D * age * Math.exp(-(((x - 1.05) / 0.2) ** 2)) * (x > 0.85 ? 1 : 0);
			h += (bowl + rim) * 1000;
		}
	}
	return h;
}

/** Terrain height in metres above the mean radius at (lat, lon) degrees on `id`. Earth and the giants return 0 (Earth uses the DEM; giants have no surface). */
export function heightAt(id: BodyId, latDeg: number, lonDeg: number, minCraterKm = 0): number {
	const b = bodyById(id); if (!b.landable || id === 'Earth') return 0;
	let h = 0;
	for (const r of REGIONS[id] ?? []) { const dKm = angularDistance(latDeg, lonDeg, r.lat, r.lon) * rad * b.radiusKm; if (dKm < r.rKm * 1.6) h += regionHeight(r, dKm); }
	if (id === 'Moon') { const far = angularDistance(latDeg, lonDeg, 0, 0); h += 1200 * smooth(60, 150, far) - 300; } // far-side highlands sit ~1.5 km higher
	if (id === 'Mars') h += (latDeg > 0 ? -3000 * smooth(0, 45, latDeg) : 1500 * smooth(0, -45, latDeg)); // north lowlands, south highlands
	if (id === 'Venus' || id === 'Titan' || id === 'Europa' || id === 'Triton') h += 250 * (hash01(Math.floor(latDeg * 4) * 7919 + Math.floor(lonDeg * 4)) - 0.5);
	return h + craterHeight(id, latDeg, lonDeg, b.radiusKm, minCraterKm);
}

/** Slope-lit relief shade 0…1 for map previews (sun from the north-west), using finite differences of heightAt. */
export function shade(id: BodyId, lat: number, lon: number, d = 0.4, minCraterKm = 0): number {
	const b = bodyById(id), mPerDeg = b.radiusKm * 1000 * rad;
	const dzdx = (heightAt(id, lat, lon + d, minCraterKm) - heightAt(id, lat, lon - d, minCraterKm)) / (2 * d * mPerDeg * Math.max(0.2, Math.cos(lat * rad))), dzdy = (heightAt(id, lat + d, lon, minCraterKm) - heightAt(id, lat - d, lon, minCraterKm)) / (2 * d * mPerDeg);
	return Math.min(1, Math.max(0, 0.55 + 3 * (dzdx * -0.5 + dzdy * 0.5)));
}
