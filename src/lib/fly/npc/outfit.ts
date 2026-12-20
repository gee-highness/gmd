// src/lib/fly/npc/outfit.ts
// Colours and thickness of the clothed body surface, decided per vertex from where it sits in the rest pose.
import type { Look } from './look';
import { bootRim } from './boot';
import { dressed } from './garments';

export type Limb = 'torso' | 'arm' | 'leg';
export interface Cloth { colour: string; push: number } // push = metres out along the normal

/** Every zone edge below, as rest-pose planes (x is mirrored), so the surface can be cut there. */
export const CUTS = { y: [0.11, 0.2, 0.27, 0.33, 0.36, 0.39, 0.44, 0.55, 0.56, 0.585, 0.62, 0.67, 0.985, 1.0, 1.035, 1.22, 1.36, 1.42, 1.485], x: [0.018, 0.085, 0.135, 0.24, 0.26, 0.29, 0.3, 0.33, 0.37, 0.42, 0.47, 0.52] };
/** Panel seams of the cyborg shell, as rest-pose planes (x is mirrored). A seam is a narrow strip either side of a plane. */
export const SEAM = 0.0022;
export const PANELS = {
	y: [1.485, 1.43, 1.37, 1.31, 1.25, 1.19, 1.13, 1.07, 1.02, 0.965, 0.9, 0.82, 0.74, 0.665, 0.6, 0.53, 0.46, 0.39, 0.32, 0.25, 0.18],
	x: [0.003, 0.2, 0.255, 0.305, 0.36, 0.425, 0.49, 0.1],
};
export const panelCuts = (): { y: number[]; x: number[] } => ({ y: PANELS.y.flatMap((v) => [v - SEAM, v + SEAM]), x: PANELS.x.flatMap((v) => [v - SEAM, v + SEAM]) });
const onSeam = (v: number, planes: number[]) => planes.some((p) => Math.abs(v - p) < SEAM + 1e-5);
const ELBOW = 0.33, ANKLE = 0.11, BOOT_TOP = { soft: 0.2, mag: 0.27, heavy: 0.36 } as const, BOOT_PUSH = { soft: 0.006, mag: 0.012, heavy: 0.022 } as const;

/** x, y, z are rest-pose metres (feet at 0, about 1.7 tall). */
/** Below the top of the boot everything is sunk under it, whatever is worn. */
export function clothAt(look: Look, x: number, y: number, z: number, limb: Limb, plated = false, booted = false): Cloth {
	const c = clothRaw(look, x, y, z, limb, plated, booted);
	return booted && limb === 'leg' && y < bootRim(z) + 0.004 ? { ...c, push: Math.min(c.push, -0.012) } : c;
}
function clothRaw(look: Look, x: number, y: number, z: number, limb: Limb, plated: boolean, booted: boolean): Cloth {
	const ax = Math.abs(x);
	if (look.outfit === 'cyborg') { // flesh parts show skin; machine parts the bare undersuit, with the hardware fitted over it (cyber/build.ts)
		const side = x >= 0 ? 'L' : 'R', part = limb === 'leg' || (limb !== 'arm' && y < 0.985) ? `leg${side}` : limb === 'arm' ? `arm${side}` : y > 1.485 ? 'neck' : y > 1.22 ? 'chest' : 'waist';
		if ((look.cyber.organic as string[]).includes(part)) return { colour: look.skin, push: 0.002 };
		if (plated) { const h = look.cyber.plate, k = (i: number) => Math.round(parseInt(h.slice(i, i + 2), 16) * 0.55).toString(16).padStart(2, '0'); return { colour: `#${k(1)}${k(3)}${k(5)}`, push: -0.016 }; } // a shadowed shade of the plate, so a gap reads as depth, not a hole // the plates are their own mesh (chassis.ts); this is the dark core under them
		// machine: plates of the plate colour, dark seams between them (arms run along x in the rest pose, everything else along y)
		const seam = (limb === 'arm' ? onSeam(ax, PANELS.x.slice(1, 7)) : onSeam(y, PANELS.y)) || (limb !== 'arm' && onSeam(ax, limb === 'leg' ? [0.1] : [0.003])) || (limb === 'arm' && onSeam(y, [1.33]));
		return seam ? { colour: '#0b0e12', push: 0.002 } : { colour: look.cyber.plate, push: limb === 'torso' ? 0.009 : 0.008 };
	}
	if ((look.outfit === 'casual' || look.outfit === 'suit') && dressed(look.garments)) return { colour: look.skin, push: -0.006 }; // the garments (garments.ts) are the clothes
	if (look.outfit === 'casual') {
		const c = look.casual;
		if (limb === 'leg' && y < ANKLE && !booted) return { colour: c.shoes, push: 0.012 };
		if (limb === 'arm') return c.sleeves === 'short' && ax > ELBOW ? { colour: look.skin, push: 0 } : { colour: c.top, push: 0.009 };
		if (limb === 'torso' && y > 0.985 && y < 1.035) return { colour: c.shoes, push: 0.016 }; // belt
		if (limb === 'leg' || y < 1.0) return { colour: c.bottom, push: 0.012 + (y < 0.55 ? 0.008 : 0) };
		return { colour: c.top, push: y > 1.485 ? 0.004 : 0.013 };
	}
	const s = look.suit, push = 0.007 + s.bulk * 0.018;
	if (limb === 'leg' && y < BOOT_TOP[s.boot] && !booted) return { colour: s.boots, push: push + BOOT_PUSH[s.boot] };
	if (limb === 'arm' && ax > 0.52) return { colour: s.gloved ? s.gloves : s.base, push: push + 0.003 };
	if (y > 1.485 && limb === 'torso') return { colour: s.accent, push: push + 0.004 }; // collar ring
	if (limb === 'torso' && y > 0.985 && y < 1.035) return { colour: s.accent, push: push + 0.005 }; // belt
	let colour = s.base;
	switch (s.pattern) {
		case 'panels':
			if ((limb === 'torso' && y > 1.22 && y < 1.42) || (limb === 'leg' && y > 0.44 && y < 0.56) || (limb === 'arm' && ax > 0.29 && ax < 0.37)) colour = s.panel;
			break;
		case 'stripes':
			if ((limb === 'arm' && ax > 0.24 && ax < 0.3) || (limb === 'leg' && ((y > 0.62 && y < 0.67) || (y > 0.55 && y < 0.585)))) colour = s.panel;
			break;
		case 'racer':
			if ((limb === 'torso' && ax > 0.085 && y > 1.0) || (limb === 'leg' && ax > 0.135)) colour = s.panel;
			else if (limb === 'torso' && ax < 0.018 && z > 0) colour = s.accent;
			break;
		case 'hazard':
			if ((limb === 'torso' && y > 1.36) || (limb === 'arm' && ax < 0.26)) colour = s.panel;
			else if ((limb === 'leg' && y > 0.33 && y < 0.39) || (limb === 'arm' && ax > 0.42 && ax < 0.47)) colour = s.accent;
			break;
	}
	return { colour, push };
}

/** Which limb a vertex belongs to, from the name of its strongest bone. */
export function limbOf(bone: string): Limb {
	if (/Upperarm|Forearm|Elbow|Hand|Thumb|Index|Mid|Ring|Pinky/.test(bone) && !/Toe/.test(bone)) return 'arm';
	if (/Thigh|Calf|Foot|Toe|Knee/.test(bone)) return 'leg';
	return 'torso';
}

// Hair caps and beards are cut out of the head surface; positive means inside.
const step = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
export function hairline(x: number, y: number, z: number): number {
	const ax = Math.abs(x), line = 1.605 + 0.1 * step(-0.04, 0.075, z) - 0.012 * step(0.035, 0.06, ax) * step(0, 0.05, z);
	const ear = ax > 0.058 ? Math.hypot(y - 1.638, (z + 0.006) * 1.15) - 0.038 : 1;
	return Math.min(y - line, ear);
}
export function beardArea(x: number, y: number, z: number): number {
	const ax = Math.abs(x), lips = Math.hypot(ax / 2.2, y - 1.59) - 0.0115;
	return Math.min(y - (1.548 - 0.004 * step(0.03, 0.07, ax)), 1.578 + 0.04 * step(0.035, 0.065, ax) - y, z - 0.012, lips);
}
