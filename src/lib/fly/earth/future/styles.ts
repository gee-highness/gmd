// src/lib/fly/earth/future/styles.ts
// 2185 city styles. A building is "an OSM footprint + a reusable template": the footprint and height come from the real map, the look comes
// from one of these corporate/civic styles (fictional brands, original colours). Styles cluster by district so neighbourhoods feel planned,
// with ~25 % outliers so nothing looks stamped. Pure data and deterministic picking: unit-tested, no three.js.

export type RoofKit = 'flat' | 'tiered' | 'spire' | 'pad' | 'garden' | 'crown';

export interface CityStyle {
	id: string;
	/** In-world name of the builder/brand (fictional). */
	brand: string;
	/** Base wall colour, sRGB 0..1. */
	wall: [number, number, number];
	/** Neon/trim colour, sRGB 0..1. */
	accent: [number, number, number];
	roof: RoofKit;
	/** 0 = mostly solid wall, 1 = nearly all glass. */
	glass: number;
	/** Relative frequency in a district that has no other preference. */
	weight: number;
	/** Which kinds of building it prefers (OSM group), or empty for any. */
	prefers: ('residential' | 'commercial' | 'industrial' | 'civic')[];
	/** Taller than this (m) before the style will use its roof kit's big pieces. */
	minTall: number;
}

export const STYLES: CityStyle[] = [
	{ id: 'helix', brand: 'Helix Biotech', wall: [0.9, 0.93, 0.9], accent: [0.2, 1, 0.55], roof: 'garden', glass: 0.55, weight: 3, prefers: ['commercial', 'civic'], minTall: 25 },
	{ id: 'aegis', brand: 'Aegis Defence', wall: [0.2, 0.22, 0.25], accent: [1, 0.2, 0.2], roof: 'crown', glass: 0.25, weight: 1.5, prefers: ['commercial', 'industrial'], minTall: 30 },
	{ id: 'freight', brand: 'Orbital Freight Guild', wall: [0.85, 0.5, 0.2], accent: [1, 0.7, 0.1], roof: 'pad', glass: 0.2, weight: 2.5, prefers: ['industrial', 'commercial'], minTall: 12 },
	{ id: 'combine', brand: 'Lunar Combine', wall: [0.62, 0.6, 0.57], accent: [1, 0.8, 0.35], roof: 'tiered', glass: 0.35, weight: 2, prefers: ['commercial', 'industrial'], minTall: 30 },
	{ id: 'helios', brand: 'Helios Collective', wall: [0.95, 0.8, 0.45], accent: [1, 0.95, 0.6], roof: 'crown', glass: 0.7, weight: 2, prefers: ['commercial'], minTall: 40 },
	{ id: 'nova', brand: 'Nova Media', wall: [0.12, 0.1, 0.18], accent: [1, 0.15, 0.8], roof: 'spire', glass: 0.8, weight: 3, prefers: ['commercial'], minTall: 30 },
	{ id: 'authority', brand: 'Terran Authority', wall: [0.93, 0.94, 0.96], accent: [0.3, 0.6, 1], roof: 'tiered', glass: 0.4, weight: 2, prefers: ['civic'], minTall: 20 },
	{ id: 'koyo', brand: 'Koyo Arcology', wall: [0.15, 0.45, 0.5], accent: [0.1, 1, 0.95], roof: 'spire', glass: 0.65, weight: 2.5, prefers: ['commercial', 'residential'], minTall: 35 },
	{ id: 'vanta', brand: 'Vanta Living', wall: [0.88, 0.76, 0.62], accent: [0.6, 1, 0.5], roof: 'garden', glass: 0.4, weight: 5, prefers: ['residential'], minTall: 10 },
	{ id: 'sable', brand: 'Sable Logistics', wall: [0.28, 0.3, 0.3], accent: [0.2, 0.8, 1], roof: 'pad', glass: 0.15, weight: 2, prefers: ['industrial'], minTall: 10 },
	{ id: 'meridian', brand: 'Meridian Care', wall: [0.96, 0.96, 0.98], accent: [0.1, 0.85, 0.75], roof: 'pad', glass: 0.5, weight: 1.2, prefers: ['civic'], minTall: 15 },
	{ id: 'ember', brand: 'Ember Works', wall: [0.35, 0.2, 0.18], accent: [1, 0.45, 0.1], roof: 'flat', glass: 0.3, weight: 2, prefers: ['industrial', 'residential'], minTall: 12 },
];

export type KindGroup = 'residential' | 'commercial' | 'industrial' | 'civic';
const GROUPS: Record<string, KindGroup> = {
	house: 'residential', detached: 'residential', terrace: 'residential', semidetached_house: 'residential', apartments: 'residential', residential: 'residential', dormitory: 'residential',
	office: 'commercial', commercial: 'commercial', retail: 'commercial', hotel: 'commercial', industrial: 'industrial', warehouse: 'industrial', garage: 'industrial', garages: 'industrial',
	church: 'civic', cathedral: 'civic', school: 'civic', university: 'civic', hospital: 'civic', civic: 'civic', public: 'civic', train_station: 'civic', stadium: 'civic',
};
export const kindGroup = (kind: string): KindGroup => GROUPS[kind] ?? 'commercial';

/** Fast deterministic hash → [0, 1). */
export const hash01 = (n: number): number => { let h = Math.imul((n | 0) ^ 0x9e3779b9, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; return (h >>> 0) / 4294967296; };

/** District = a ~330 m square of the world; every building in it leans toward the same "district style". */
export const DISTRICT_DEG = 0.003;
export const districtOf = (latDeg: number, lonDeg: number) => Math.imul(Math.floor(latDeg / DISTRICT_DEG), 73856093) ^ Math.imul(Math.floor(lonDeg / DISTRICT_DEG), 19349663);

function weightedPick(r: number, list: CityStyle[], boost: (s: CityStyle) => number): CityStyle {
	let total = 0;
	for (const s of list) total += s.weight * boost(s);
	let t = r * total;
	for (const s of list) { t -= s.weight * boost(s); if (t <= 0) return s; }
	return list[list.length - 1];
}

/**
 * The style of one building. ~75 % follow the district's style when it suits the building's kind, the rest are picked on their own so a
 * block still has variety. Deterministic in (id, kind, position): the same place always looks the same.
 */
export function pickStyle(id: number, kind: string, latDeg: number, lonDeg: number): CityStyle {
	const group = kindGroup(kind);
	const reg = REGION_STYLES[regionOf(latDeg, lonDeg)];
	const base = (s: CityStyle) => (s.prefers.length === 0 || s.prefers.includes(group) ? 1 : 0.08);
	const fits = (s: CityStyle) => base(s) * (reg.includes(s.id) ? 4 : 1);
	const district = weightedPick(hash01(districtOf(latDeg, lonDeg)), STYLES, fits);
	if (base(district) === 1 && hash01(id * 31 + 7) < 0.75) return district;
	return weightedPick(hash01(id * 17 + 3), STYLES, fits);
}

/** Per-building wall colour: the style's colour with a small deterministic brightness and warmth change. */
export function wallColour(style: CityStyle, id: number): [number, number, number] {
	const k = 0.9 + 0.2 * hash01(id * 13 + 1), w = (hash01(id * 5 + 9) - 0.5) * 0.06;
	return [clamp(style.wall[0] * k + w), clamp(style.wall[1] * k), clamp(style.wall[2] * k - w)];
}
const clamp = (x: number) => Math.min(1, Math.max(0, x));

/** Rough world regions (by position, no table lookups) so cities carry a regional character: each region favours a few of the brand styles. */
export type Region = 'east-asia' | 'south-asia' | 'gulf' | 'europe' | 'north-america' | 'latin-america' | 'africa' | 'oceania' | 'other';
export function regionOf(lat: number, lon: number): Region {
	if (lat < -10 && lon > 110) return 'oceania';
	if (lat > 12 && lat < 36 && lon > 34 && lon < 60) return 'gulf';
	if (lon > 95 && lat > 0) return 'east-asia';
	if (lon > 60 && lon <= 95 && lat > 5) return 'south-asia';
	if (lat > 35 && lon > -12 && lon < 60) return 'europe';
	if (lon < -30 && lat > 15) return 'north-america';
	if (lon < -30) return 'latin-america';
	if (lat < 35 && lon > -20 && lon < 52) return 'africa';
	return 'other';
}
export const REGION_STYLES: Record<Region, string[]> = {
	'east-asia': ['koyo', 'nova', 'helios'], 'south-asia': ['ember', 'helix', 'combine'], gulf: ['helios', 'combine', 'sable'], europe: ['meridian', 'authority', 'vanta'],
	'north-america': ['aegis', 'freight', 'helix'], 'latin-america': ['nova', 'vanta', 'freight'], africa: ['ember', 'freight', 'helix'], oceania: ['vanta', 'helix', 'meridian'], other: [],
};
