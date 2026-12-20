// src/lib/fly/npc/look.ts
// What a person looks like: body build, face, hair, casual clothes and space suit. One record for the player and every NPC.
import { defaultCyber, rollCyber, sanitizeCyber, type Cyber } from './cyber/catalog';
import { defaultGarments, TOPS, OUTERS, BOTTOMS, FABRICS, type Garments } from './garments';
import { isApproved } from './cyber/approval';
export type Build = 'female' | 'male';
export const SHAPES = [
	['shoulders', 'Shoulder width', 'Body'], ['chest', 'Chest', 'Body'], ['waist', 'Waist', 'Body'], ['belly', 'Belly', 'Body'], ['hips', 'Hip width', 'Body'],
	['glutes', 'Seat', 'Body'], ['thighs', 'Thighs', 'Body'], ['calves', 'Calves', 'Body'], ['arms', 'Arms', 'Body'], ['neck', 'Neck', 'Body'],
	['head', 'Head size', 'Face'], ['jaw', 'Jaw width', 'Face'], ['chin', 'Chin', 'Face'], ['noseSize', 'Nose size', 'Nose'], ['noseWidth', 'Nose width', 'Nose'],
	['lips', 'Lips', 'Mouth'], ['cheeks', 'Cheekbones', 'Face'],
	// ported from Anatomy Studio's morph list (its nipple and areola sliders are left out on purpose)
	['bust_size', 'Bust size', 'Chest'], ['bust_width', 'Bust width', 'Chest'], ['bust_height2', 'Bust height', 'Chest'], ['bust_depth', 'Bust projection', 'Chest'],
	['bust_lift', 'Bust position up/down', 'Chest'], ['bust_spread', 'Bust spacing', 'Chest'], ['bust_fwd', 'Bust forward/back', 'Chest'], ['bust_sag', 'Lower pole lift', 'Chest'],
	['bust_upper', 'Upper fullness', 'Chest'], ['bust_lower', 'Lower fullness', 'Chest'], ['bustL', 'Left side size', 'Chest'], ['bustR', 'Right side size', 'Chest'],
	['pecs', 'Pecs', 'Chest'], ['ribs', 'Ribcage', 'Body'], ['glute_lift', 'Seat lift', 'Body'],
	['face_width', 'Face width', 'Face'], ['face_full', 'Face fullness', 'Face'], ['cheek_full', 'Cheek fullness', 'Face'], ['forehead', 'Forehead', 'Face'], ['lower_face', 'Lower face width', 'Face'],
	['brow_ridge', 'Brow ridge', 'Eyes'], ['eye_size', 'Eye opening', 'Eyes'], ['eye_tilt', 'Eye corner lift', 'Eyes'], ['eye_depth', 'Eye depth', 'Eyes'], ['eye_gap', 'Eye spacing', 'Eyes'], ['lid_fold', 'Upper lid', 'Eyes'],
	['nose_tip', 'Nose tip', 'Nose'], ['nose_alar', 'Nostril width', 'Nose'], ['nose_bridge', 'Nose bridge', 'Nose'],
	['mouth_width', 'Mouth width', 'Mouth'], ['smile', 'Smile', 'Mouth'], ['lip_up', 'Upper lip forward', 'Mouth'], ['lip_low', 'Lower lip forward', 'Mouth'], ['lip_rise', 'Upper lip height', 'Mouth'],
] as const;
export const SHAPE_GROUPS = ['Body', 'Chest', 'Face', 'Eyes', 'Nose', 'Mouth'] as const;
export type ShapeKey = (typeof SHAPES)[number][0];
export type Shape = Record<ShapeKey, number>;
export const HAIR_STYLES = ['none', 'buzz', 'short', 'pixie', 'bob', 'long', 'loose', 'wavy', 'curly', 'ponytail', 'braid', 'twin', 'bun', 'undercut', 'mohawk', 'bang'] as const;
export const BEARDS = ['none', 'stubble', 'beard'] as const;
export const OUTFITS = ['cyborg', 'suit', 'casual'] as const;
export const HELMETS = ['none', 'bubble', 'visor', 'hardshell'] as const;
export const PACKS = ['none', 'slim', 'survey', 'jet'] as const;
export const BOOTS = ['soft', 'mag', 'heavy'] as const;
export const PATTERNS = ['plain', 'panels', 'stripes', 'racer', 'hazard'] as const;
export const CHESTS = ['none', 'light', 'console', 'armour'] as const;
export const SLEEVES = ['long', 'short'] as const;

export interface Suit {
	base: string; panel: string; accent: string; boots: string; gloves: string; visor: string;
	pattern: (typeof PATTERNS)[number]; helmet: (typeof HELMETS)[number]; pack: (typeof PACKS)[number]; boot: (typeof BOOTS)[number]; chest: (typeof CHESTS)[number];
	gloved: boolean; bulk: number;
}
export const BOOT_MATERIALS = [['leather', 'Leather'], ['suede', 'Suede'], ['rubber', 'Rubber'], ['carbon', 'Carbon'], ['brushed', 'Metal']] as const;
/** The one boot everybody wears: its colour, the colour of its straps and laces, and what it is made of (the PBR maps in public/fly/people/private/tex/pbr). */
export interface Boot { colour: string; trim: string; material: (typeof BOOT_MATERIALS)[number][0] }
export interface Casual { top: string; bottom: string; shoes: string; sleeves: (typeof SLEEVES)[number] }
export interface Look {
	build: Build; height: number; shape: Shape;
	skin: string; eyes: string; hair: string; hairStyle: (typeof HAIR_STYLES)[number]; beard: (typeof BEARDS)[number];
	outfit: (typeof OUTFITS)[number]; casual: Casual; suit: Suit; boot: Boot;
	/** casual clothes with cloth physics, worn over any body (cyborg, suit or bare) */ garments: Garments;
	/** the cyborg body kit (npc/cyber): worn when the outfit is 'cyborg' */ cyber: Cyber;
}

export const SKIN_TONES = ['#f3d9c8', '#e8c3a6', '#d9a983', '#c28e68', '#a7744f', '#8a5a3b', '#6b432c', '#4f3122', '#3a2419'];
export const HAIR_COLOURS = ['#0c0806', '#1f130c', '#3a2416', '#5c3a1e', '#8a5a2b', '#b98d52', '#d9bd84', '#6e2b18', '#8d8a86'];
export const EYE_COLOURS = ['#5a3a22', '#7a5430', '#3f6b8f', '#4d7a52', '#6b7078', '#3b2416'];
const CLOTH = ['#1c1d21', '#e9e7e2', '#7c2f2a', '#2e4668', '#35523f', '#b98a2e', '#5b4a78', '#8a8d93', '#c46b3c', '#2f7d7a', '#6b5137', '#d8c7a5'];

const S = (base: string, panel: string, accent: string, boots: string, gloves: string, visor: string, pattern: Suit['pattern'], helmet: Suit['helmet'], pack: Suit['pack'], boot: Suit['boot'], chest: Suit['chest'], bulk: number): Suit =>
	({ base, panel, accent, boots, gloves, visor, pattern, helmet, pack, boot, chest, gloved: true, bulk });
export const SUIT_PRESETS: Record<string, Suit> = {
	survey: S('#e8e4da', '#d9822b', '#3a3f4a', '#3a3f4a', '#d9822b', '#ffb347', 'panels', 'bubble', 'survey', 'mag', 'console', 0.5),
	rescue: S('#f4f4f0', '#c8322b', '#f2c230', '#2a2a30', '#c8322b', '#9fd8ff', 'hazard', 'visor', 'jet', 'mag', 'light', 0.55),
	racer: S('#171922', '#e5484d', '#f5f5f5', '#171922', '#171922', '#66e0ff', 'racer', 'visor', 'slim', 'soft', 'none', 0.15),
	industrial: S('#8a6a2f', '#4a4030', '#f2c230', '#2f2a22', '#4a4030', '#c9a24a', 'stripes', 'hardshell', 'survey', 'heavy', 'armour', 0.85),
	stealth: S('#20242b', '#2c333d', '#5b4a78', '#14171c', '#14171c', '#7c5cff', 'panels', 'visor', 'slim', 'soft', 'light', 0.25),
	station: S('#2e4668', '#8fb4e0', '#e9e7e2', '#22252c', '#22252c', '#9fd8ff', 'stripes', 'none', 'none', 'soft', 'none', 0.1),
};

export const neutralShape = (): Shape => Object.fromEntries(SHAPES.map(([k]) => [k, 0])) as Shape;
export function defaultLook(build: Build = 'female'): Look {
	return {
		build, height: build === 'male' ? 1.78 : 1.68, shape: neutralShape(), skin: '#c28e68', eyes: '#5a3a22', hair: '#1f130c',
		hairStyle: build === 'male' ? 'short' : 'bun', beard: 'none', outfit: 'cyborg', cyber: defaultCyber(), casual: { top: '#3f5f8a', bottom: '#2e4668', shoes: '#1c1d21', sleeves: 'long' },
		suit: { ...SUIT_PRESETS.survey }, boot: { colour: '#1d2026', trim: '#b0b7c0', material: 'leather' }, garments: defaultGarments(),
	};
}

const HEX = /^#[0-9a-f]{6}$/i;
function sanitizeGarments(raw: unknown): Garments {
	const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>, d = defaultGarments(), pick = <X extends string>(list: readonly (readonly [X, string])[], v: unknown, dv: X): X => (list.some(([k]) => k === v) ? (v as X) : dv), col = (v: unknown, dv: string) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : dv);
	return { top: pick(TOPS, r.top, d.top), outer: pick(OUTERS, r.outer, d.outer), bottom: pick(BOTTOMS, r.bottom, d.bottom), topColour: col(r.topColour, d.topColour), outerColour: col(r.outerColour, d.outerColour), bottomColour: col(r.bottomColour, d.bottomColour), trim: col(r.trim, d.trim), fabric: pick(FABRICS, r.fabric, d.fabric) };
}
const hex = (v: unknown, d: string) => (typeof v === 'string' && HEX.test(v) ? v.toLowerCase() : d);
const num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const one = <T extends string>(v: unknown, list: readonly T[], d: T): T => (list.includes(v as T) ? (v as T) : d);
const obj = (v: unknown) => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});

export const HEIGHT_RANGE = [1.5, 2.05] as const;
/** Turns anything (old save, hand-edited file, nothing) into a complete, in-range look. */
export function sanitizeLook(raw: unknown): Look {
	const r = obj(raw), build = one(r.build, ['female', 'male'] as const, 'female'), d = defaultLook(build), sh = obj(r.shape), c = obj(r.casual), s = obj(r.suit);
	return {
		build, height: num(r.height, HEIGHT_RANGE[0], HEIGHT_RANGE[1], d.height),
		shape: Object.fromEntries(SHAPES.map(([k]) => [k, num(sh[k], -1, 1, 0)])) as Shape,
		skin: hex(r.skin, d.skin), eyes: hex(r.eyes, d.eyes), hair: hex(r.hair, d.hair),
		hairStyle: one(r.hairStyle, HAIR_STYLES, d.hairStyle), beard: one(r.beard, BEARDS, d.beard), outfit: r.cyber === undefined && r.outfit === 'suit' ? 'cyborg' : one(r.outfit, OUTFITS, d.outfit), cyber: sanitizeCyber(r.cyber), /* everyone is enhanced: an older save with no kit moves over to the cyborg body */
		casual: { top: hex(c.top, d.casual.top), bottom: hex(c.bottom, d.casual.bottom), shoes: hex(c.shoes, d.casual.shoes), sleeves: one(c.sleeves, SLEEVES, d.casual.sleeves) },
		garments: sanitizeGarments(r.garments),
		boot: { colour: hex(obj(r.boot).colour, d.boot.colour), trim: hex(obj(r.boot).trim, d.boot.trim), material: one(obj(r.boot).material, BOOT_MATERIALS.map(([k]) => k), d.boot.material) },
		suit: {
			base: hex(s.base, d.suit.base), panel: hex(s.panel, d.suit.panel), accent: hex(s.accent, d.suit.accent), boots: hex(s.boots, d.suit.boots), gloves: hex(s.gloves, d.suit.gloves), visor: hex(s.visor, d.suit.visor),
			pattern: one(s.pattern, PATTERNS, d.suit.pattern), helmet: one(s.helmet, HELMETS, d.suit.helmet), pack: one(s.pack, PACKS, d.suit.pack), boot: one(s.boot, BOOTS, d.suit.boot), chest: one(s.chest, CHESTS, d.suit.chest),
			gloved: typeof s.gloved === 'boolean' ? s.gloved : d.suit.gloved, bulk: num(s.bulk, 0, 1, d.suit.bulk),
		},
	};
}

/** Same seed, same person. */
export function seeded(seed: number): () => number {
	let a = seed >>> 0;
	return () => { let t = (a += 0x6d2b79f5); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const hashSeed = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };

export function randomLook(seed: number, fixed: Partial<Look> = {}): Look {
	const r = seeded(seed), pick = <T>(a: readonly T[]) => a[Math.floor(r() * a.length)], bell = (s: number) => +(((r() + r() + r() - 1.5) / 1.5) * s).toFixed(2);
	const build = fixed.build ?? (r() < 0.5 ? 'female' : 'male');
	const shape = neutralShape();
	if (build === 'male') for (const [k] of SHAPES) shape[k] = bell(0.8); // women all have the Blender body exactly: no slider moves it
	return sanitizeLook({
		build, height: build === 'male' ? +(1.77 + bell(0.14)).toFixed(2) : 1.68, shape, skin: pick(SKIN_TONES), eyes: pick(EYE_COLOURS), hair: pick(HAIR_COLOURS),
		hairStyle: pick(build === 'male' ? (['short', 'short', 'buzz', 'none', 'pixie', 'undercut', 'curly', 'mohawk'] as const) : (['bun', 'long', 'loose', 'bang', 'short', 'pixie', 'bob', 'wavy', 'curly', 'ponytail', 'braid', 'twin', 'undercut', 'mohawk', 'buzz'] as const)),
		beard: build === 'male' ? pick(['none', 'none', 'stubble', 'beard'] as const) : 'none',
		outfit: 'cyborg', cyber: rollCyber(seed ^ 0x9e3779b9, isApproved), casual: { top: pick(CLOTH), bottom: pick(CLOTH), shoes: pick(CLOTH), sleeves: pick(SLEEVES) }, suit: pick(Object.values(SUIT_PRESETS)), boot: { colour: pick(CLOTH), trim: pick(['#b0b7c0', '#c8a26a', '#e9e7e2', '#43c8ff']), material: pick(BOOT_MATERIALS.map(([k]) => k)) },
		...fixed,
	});
}

interface NpcLike { id?: string; body: string; skin: string; hair: string; clothes: string }
/** The cast keeps its colours; the old body name picks the build, and the NPC's id fixes the rest. */
export function npcLook(n: NpcLike): Look {
	const build: Build = n.body === 'base-female' || n.body === 'sample-d' ? 'female' : 'male';
	const look = randomLook(hashSeed(n.id ?? n.body + n.clothes), { build, skin: n.skin, hair: n.hair });
	const suit = SUIT_PRESETS.station, blender = build === 'female'; // the Blender plated body, all machine, in its own proportions
	// station staff wear their own colour; the helmet stays off indoors
	return { ...look, outfit: 'cyborg', cyber: { ...look.cyber, ...(blender ? { style: 'classic', organic: [] } : {}), plate: hex(n.clothes, look.cyber.plate) }, suit: { ...suit, base: hex(n.clothes, suit.base), gloved: false, pattern: look.suit.pattern } };
}

export const LOOK_KEY = 'fly.look.v1';
export function loadLook(store: Pick<Storage, 'getItem'>): Look {
	try { return sanitizeLook(JSON.parse(store.getItem(LOOK_KEY) ?? 'null')); } catch { return defaultLook(); }
}
/** Saves and tells open 3D views to redraw the player. */
export function saveLook(store: Pick<Storage, 'setItem'>, look: Look): void {
	try { store.setItem(LOOK_KEY, JSON.stringify(look)); } catch { /* storage full or blocked: the change lasts for this visit */ }
	if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('fly:look', { detail: look }));
}
