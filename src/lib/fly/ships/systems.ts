// Drive families, weapon families and per-ship paint as data.
export type DriveId = 'ion' | 'ntr' | 'torch' | 'antimatter' | 'sail' | 'tether' | 'lane';
export interface Drive { id: DriveId; name: string; ispS: number; thrustPerKg: number; propellant: boolean; note: string }
export const DRIVES: Drive[] = [
	{ id: 'ion', name: 'Ion', ispS: 4000, thrustPerKg: 0.002, propellant: true, note: 'Efficient, gentle: great Δv, long burns' },
	{ id: 'ntr', name: 'Nuclear thermal', ispS: 900, thrustPerKg: 0.3, propellant: true, note: 'Balanced workhorse for the inner system' },
	{ id: 'torch', name: 'Fusion torch', ispS: 1e5, thrustPerKg: 2, propellant: true, note: 'Straight-line trips measured in days' },
	{ id: 'antimatter', name: 'Antimatter', ispS: 1e6, thrustPerKg: 5, propellant: true, note: 'Rare, costly, outer-system express' },
	{ id: 'sail', name: 'Beam sail', ispS: Infinity, thrustPerKg: 0.0005, propellant: false, note: 'No fuel, needs a beam station; NPC freighters' },
	{ id: 'tether', name: 'Momentum tether', ispS: Infinity, thrustPerKg: 0, propellant: false, note: 'Swaps momentum with a station; cargo pods' },
	{ id: 'lane', name: 'Lane jump', ispS: 0, thrustPerKg: 0, propellant: false, note: 'Readiness-gated, interdictable' },
];
export const driveById = (id: DriveId) => DRIVES.find((d) => d.id === id)!;
export const deltaV = (d: Drive, wet: number, dry: number) => (d.propellant ? d.ispS * 9.80665 * Math.log(wet / dry) : 0);
export const accelOf = (d: Drive, massKg: number, dryKg: number) => d.thrustPerKg * Math.min(massKg, dryKg * 2) / massKg;
export type WeaponKind = 'ballistic' | 'energy' | 'missile' | 'turret' | 'pointdef' | 'emp' | 'flare' | 'boarding';
export interface Weapon { id: WeaponKind; name: string; dmg: number; rof: number; range: number; heat: number; ammo: number; shieldMul: number; hullMul: number }
export const WEAPONS: Weapon[] = [
	{ id: 'ballistic', name: 'Mass cannon', dmg: 40, rof: 6, range: 3000, heat: 0.01, ammo: 600, shieldMul: 0.6, hullMul: 1.2 },
	{ id: 'energy', name: 'Pulse laser', dmg: 25, rof: 8, range: 5000, heat: 0.04, ammo: Infinity, shieldMul: 1.3, hullMul: 0.7 },
	{ id: 'missile', name: 'Seeker missile', dmg: 400, rof: 0.5, range: 12000, heat: 0, ammo: 8, shieldMul: 1, hullMul: 1 },
	{ id: 'turret', name: 'Gimballed turret', dmg: 20, rof: 10, range: 3500, heat: 0.03, ammo: 1500, shieldMul: 0.9, hullMul: 1 },
	{ id: 'pointdef', name: 'Point defence', dmg: 8, rof: 30, range: 1500, heat: 0.05, ammo: Infinity, shieldMul: 0.2, hullMul: 0.2 },
	{ id: 'emp', name: 'EMP burst', dmg: 0, rof: 0.2, range: 2000, heat: 0.2, ammo: 4, shieldMul: 3, hullMul: 0 },
	{ id: 'flare', name: 'Flares', dmg: 0, rof: 1, range: 300, heat: 0, ammo: 12, shieldMul: 0, hullMul: 0 },
	{ id: 'boarding', name: 'Boarding tools', dmg: 0, rof: 0.1, range: 30, heat: 0, ammo: 3, shieldMul: 0, hullMul: 0 },
];
export const dps = (w: Weapon, shields: boolean) => w.dmg * w.rof * (shields ? w.shieldMul : w.hullMul);
/** Can a flare decoy a missile at this range? Decoy chance falls with range and rises with flares in flight. */
export const flareDecoy = (rangeM: number, flares: number) => Math.min(0.9, flares * 0.18) * Math.max(0, 1 - rangeM / 3000);
export interface Paint { primary: string; secondary: string; accent: string; decal: string }
export const DEFAULT_PAINT: Paint = { primary: '#c8ccd2', secondary: '#4a5058', accent: '#ff7a1a', decal: 'none' };
const HEX = /^#[0-9a-f]{6}$/i;
export const paintOk = (p: Paint) => HEX.test(p.primary) && HEX.test(p.secondary) && HEX.test(p.accent) && p.decal.length < 24;
export const setPaint = (all: Record<string, Paint>, shipId: string, p: Partial<Paint>): Record<string, Paint> => { const n = { ...(all[shipId] ?? DEFAULT_PAINT), ...p }; return paintOk(n) ? { ...all, [shipId]: n } : all; };
/** Law evasion: how much a repaint lowers recognition by patrols (needs all three colours changed). */
export const disguise = (a: Paint, b: Paint) => ([a.primary !== b.primary, a.secondary !== b.secondary, a.accent !== b.accent].filter(Boolean).length / 3) * 0.7;
