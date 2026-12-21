import { existsSync, readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CAST } from './cast';
import { LOOK_KEY, SHAPES, SUIT_PRESETS, defaultLook, loadLook, neutralShape, npcLook, randomLook, sanitizeLook, saveLook } from './look';
import { MORPHS, applyShape } from './shape';
import { beardArea, clothAt, hairline, limbOf } from './outfit';
import { parsePack } from './pack';
import { slice, type Surface } from './slice';
import { buildCharacter } from './character';

describe('look', () => {
	it('completes and clamps whatever it is given', () => {
		const l = sanitizeLook({ build: 'male', height: 9, shape: { waist: -7, head: 'big' }, skin: 'red', suit: { helmet: 'crown', bulk: 2 } });
		expect(l.build).toBe('male');
		expect(l.height).toBe(2.05);
		expect(l.shape.waist).toBe(-1);
		expect(l.shape.head).toBe(0);
		expect(l.skin).toBe(defaultLook('male').skin);
		expect(l.suit.helmet).toBe(defaultLook('male').suit.helmet);
		expect(l.suit.bulk).toBe(1);
		expect(sanitizeLook(null)).toEqual(defaultLook());
	});
	it('keeps every preset valid', () => {
		for (const suit of Object.values(SUIT_PRESETS)) expect(sanitizeLook({ suit }).suit).toEqual(suit);
	});
	it('random looks repeat for a seed and differ between seeds', () => {
		expect(randomLook(7)).toEqual(randomLook(7));
		expect(randomLook(7)).not.toEqual(randomLook(8));
	});
	it('gives every cast member their own look in their own colours', () => {
		const looks = CAST.map(npcLook);
		expect(new Set(looks.map((l) => JSON.stringify(l))).size).toBe(CAST.length);
		CAST.forEach((n, i) => { expect(looks[i].skin).toBe(n.skin); expect(looks[i].suit.base).toBe(n.clothes); });
	});
	it('round-trips through storage and survives junk', () => {
		const m = new Map<string, string>(), store = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
		const l = randomLook(3);
		saveLook(store, l);
		expect(loadLook(store)).toEqual(l);
		m.set(LOOK_KEY, '{oops');
		expect(loadLook(store)).toEqual(defaultLook());
	});
});

describe('shape', () => {
	const base = new Float32Array([0.1, 1.08, 0.08, 0.1, 0.05, 0.02]); // a waist point and a foot point
	it('has a morph for every slider', () => {
		expect(Object.keys(MORPHS).sort()).toEqual(SHAPES.map(([k]) => k).sort());
	});
	it('moves only the region it names and never edits the input', () => {
		const wide = applyShape(base, { ...neutralShape(), waist: 1 });
		expect(wide[0]).toBeGreaterThan(base[0]);
		expect([...wide.slice(3)]).toEqual([...base.slice(3)]);
		expect(base[0]).toBeCloseTo(0.1);
		expect([...applyShape(base, neutralShape())]).toEqual([...base]);
	});
});

describe('slice', () => {
	it('cuts a triangle on the plane without cracks and keeps the weights whole', () => {
		const s: Surface = { pos: [0, 0, 0, 1, 0, 0, 0, 2, 0], nrm: [0, 0, 1, 0, 0, 1, 0, 0, 1], rest: [0, 0, 0, 1, 0, 0, 0, 2, 0], bones: [[[0, 1]], [[1, 1]], [[2, 1]]], idx: [0, 1, 2] };
		slice(s, 1, 1);
		expect(s.idx.length).toBe(9);
		expect(s.rest.length / 3).toBe(5);
		expect(s.rest[3 * 3 + 1]).toBeCloseTo(1);
		for (const w of s.bones) expect(w.reduce((a, x) => a + x[1], 0)).toBeCloseTo(1);
	});
});

describe('outfit', () => {
	const look = { ...defaultLook('male'), outfit: 'suit' as const };
	it('a machine part is plate colour, a flesh part is skin, and plates sit over a sunk dark core', () => {
		const c = { ...look, outfit: 'cyborg' as const };
		expect(clothAt(c, 0.12, 0.05, 0, 'leg').colour).toBe(c.cyber.plate);
		expect(clothAt({ ...c, cyber: { ...c.cyber, organic: ['legL'] } }, 0.1, 0.05, 0, 'leg').colour).toBe(c.skin);
		expect(clothAt(c, 0.1, 0.05, 0, 'leg', true).push).toBeLessThan(0);
	});
	it('names limbs from bones', () => {
		expect(limbOf('CC_Base_L_Forearm')).toBe('arm');
		expect(limbOf('CC_Base_R_Calf')).toBe('leg');
		expect(limbOf('CC_Base_Spine02')).toBe('torso');
		expect(limbOf('CC_Base_L_RingToe1')).toBe('leg');
	});
	it('colours boots, gloves and base, and thickens with bulk', () => {
		expect(clothAt(look, 0.1, 0.05, 0, 'leg').colour).toBe(look.suit.boots);
		expect(clothAt(look, 0.6, 1.3, 0, 'arm').colour).toBe(look.suit.gloves);
		expect(clothAt(look, 0.05, 1.15, 0.1, 'torso').colour).toBe(look.suit.base);
		const thin = { ...look, suit: { ...look.suit, bulk: 0 } };
		expect(clothAt(look, 0.05, 1.15, 0.1, 'torso').push).toBeGreaterThan(clothAt(thin, 0.05, 1.15, 0.1, 'torso').push);
	});
	it('always covers the body in casual clothes, baring only forearms in short sleeves', () => {
		const casual = { ...look, outfit: 'casual' as const, casual: { ...look.casual, sleeves: 'short' as const } };
		for (let y = 0.02; y < 1.5; y += 0.02) for (const limb of ['torso', 'leg'] as const) {
			const c = clothAt(casual, 0.05, y, 0.05, limb);
			expect(c.colour).not.toBe(casual.skin);
			expect(c.push).toBeGreaterThan(0);
		}
		expect(clothAt(casual, 0.45, 1.3, 0, 'arm').colour).toBe(casual.skin);
	});
	it('puts hair on the crown and beard on the chin', () => {
		expect(hairline(0, 1.72, 0)).toBeGreaterThan(0);
		expect(hairline(0, 1.6, 0.09)).toBeLessThan(0);
		expect(beardArea(0, 1.56, 0.08)).toBeGreaterThan(0);
		expect(beardArea(0, 1.65, 0.08)).toBeLessThan(0);
	});
});

// The private pack only exists on the owner's machine.
const DIR = 'public/fly/people/private/';
describe.skipIf(!existsSync(`${DIR}female.bin`))('character pack', () => {
	const load = (b: string) => { const bin = readFileSync(`${DIR}${b}.bin`); return parsePack(JSON.parse(readFileSync(`${DIR}${b}.json`, 'utf8')), bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength) as ArrayBuffer); };
	it('has the parts and no untextured gaps in the rig', () => {
		for (const b of ['female', 'male']) {
			const p = load(b);
			for (const id of ['head', 'hands', 'suit', 'eyes', 'hair-long', 'hair-bun']) expect(p.parts.has(id), `${b} ${id}`).toBe(true);
			expect(p.bones.length).toBe(101);
		}
	});
	it('builds every suit preset on both builds, standing on the floor at the asked height', () => {
		// eye textures need a canvas, so stand one in
		const canvas = { width: 0, height: 0, getContext: () => ({ drawImage: () => {}, getImageData: () => ({ data: new Uint8ClampedArray(4) }), putImageData: () => {} }) };
		(globalThis as { document?: unknown }).document ??= { createElement: () => canvas };
		const t = new THREE.Texture(), textures = { head: t, headN: t, hands: t, hair: t, brow: t, lash: t, eye: { width: 1, height: 1 } as HTMLImageElement, mean: {} };
		for (const build of ['female', 'male'] as const) {
			const pack = load(build);
			for (const suit of Object.values(SUIT_PRESETS)) {
				const look = { ...randomLook(11, { build }), suit, height: 1.8 };
				const c = buildCharacter(THREE, look, { pack, textures });
				const suitMesh = c.group.getObjectByName('suit') as THREE.SkinnedMesh;
				suitMesh.computeBoundingBox();
				const box = suitMesh.boundingBox!.clone().applyMatrix4(suitMesh.matrixWorld);
				expect(box.min.y).toBeGreaterThan(-0.06);
				expect(box.min.y).toBeLessThan(0.06);
				expect(box.max.x - box.min.x).toBeLessThan(1); // arms are down
				c.tick(1.5);
				c.dispose();
			}
		}
	}, 60000); // builds a dozen full characters: slow on a weak GPU machine
});
