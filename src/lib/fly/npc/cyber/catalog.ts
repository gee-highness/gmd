// src/lib/fly/npc/cyber/catalog.ts - the cyborg body kit (docs/fly/35-cyborg-bodies.md).
// Every person is built from eleven slots. Each option is both a look AND a change to how that body plays: how fast it runs, how high it
// jumps, whether it can hover or glide, what it can shoot, how much it carries and how much power it draws. The catalogue is data only (no
// three.js) so it can be tested, rolled for NPCs, and read by the movement code. What is allowed on screen is decided by approval.ts.

export const SLOTS = ['head', 'neck', 'chest', 'shoulders', 'armL', 'armR', 'waist', 'legs', 'back', 'finish', 'glow'] as const;
export type Slot = (typeof SLOTS)[number];
export const SLOT_LABEL: Record<Slot, string> = { head: 'Head gear', neck: 'Neck', chest: 'Chest core', shoulders: 'Shoulders', armL: 'Left arm', armR: 'Right arm', waist: 'Waist', legs: 'Legs', back: 'Back unit', finish: 'Panel finish', glow: 'Light behaviour' };

/** What a body can do. Every option adds to these (see `statsOf`). */
export interface Stats {
	/** run and walk speed multiplier */ speed: number;
	/** jump height multiplier */ jump: number;
	/** seconds of jet thrust in the tank */ jets: number;
	/** 0…1: how much a fall is slowed with the wings or fins out */ glide: number;
	/** damage soaked, 0…20 */ armour: number;
	/** kg carried before slowing down */ carry: number;
	/** minutes of air on foot outside */ air: number;
	/** metres a scan pulse reaches */ scan: number;
	/** terminal and lock work multiplier (higher = quicker, cheaper) */ hack: number;
	/** how quietly the body moves, 0…1.5 */ stealth: number;
	/** gun and blade strength, 0…20 */ fire: number;
	/** watts-ish: generated minus drawn. Below zero the jets and guns brown out */ power: number;
	/** kg of the added hardware */ mass: number;
}
export const BASE_STATS: Stats = { speed: 1, jump: 1, jets: 0, glide: 0, armour: 0, carry: 20, air: 60, scan: 40, hack: 1, stealth: 1, fire: 0, power: 0, mass: 0 };

export type Ability = 'doubleJump' | 'jetHover' | 'jetFly' | 'dash' | 'glide' | 'magGrip' | 'scanPulse' | 'shoulderGun' | 'pulse' | 'arc' | 'rail' | 'blade' | 'shield' | 'grapple' | 'repairBeam' | 'miningLaser' | 'cloak';
export const ABILITY_TEXT: Record<Ability, string> = {
	doubleJump: 'Second jump in the air', jetHover: 'Hold jump to hover on the jets', jetFly: 'Full jet flight (hold jump, steer)', dash: 'Short forward boost', glide: 'Fall slowly with wings or fins out',
	magGrip: 'Boots grip hulls and decks in zero gravity', scanPulse: 'Pulse that marks what is nearby', shoulderGun: 'Shoulder gun fires where you look', pulse: 'Pulse cannon: rapid bolts', arc: 'Arc caster: short stunning bolt',
	rail: 'Rail lance: slow, heavy shot', blade: 'Arm blade for close work', shield: 'Arm shield soaks a hit', grapple: 'Grapple line to ledges and hulls', repairBeam: 'Beam that mends hull plates', miningLaser: 'Cutting beam for rock and ice', cloak: 'Bends light: near invisible while still',
};

export interface Option { id: string; name: string; blurb: string; d: Partial<Stats>; abilities?: Ability[] }
const o = (id: string, name: string, blurb: string, d: Partial<Stats> = {}, abilities: Ability[] = []): Option => ({ id, name, blurb, d, abilities });

const ARMS: Option[] = [
	o('frame', 'Frame arm', 'A sculpted steel arm: ball elbow, segmented forearm, a working piston. Elegant and strong.', { speed: 0.03, carry: 8, armour: 1, power: -0.5, mass: 3 }),
	o('slim', 'Servo arm', 'Slim, quiet actuators. Fast hands, light load.', { speed: 0.02, carry: 4, mass: 2 }),
	o('plated', 'Plated arm', 'Overlapping ceramic plates over the actuators.', { armour: 2, mass: 4, power: -0.5 }),
	o('hydraulic', 'Hydraulic arm', 'Exposed rams and braided lines. Lifts a lot.', { carry: 14, mass: 5, power: -1 }),
	o('ceramic', 'Ghost arm', 'Matte ceramic, no light leaks. Hard to hear and see.', { stealth: 0.12, armour: 1, mass: 3 }),
	o('pulse', 'Pulse cannon', 'A forearm cannon firing rapid plasma bolts.', { fire: 4, mass: 5, power: -2 }, ['pulse']),
	o('arc', 'Arc caster', 'Twin prongs throw a short arc that stuns.', { fire: 3, mass: 3, power: -3 }, ['arc']),
	o('rail', 'Rail lance', 'A long magnetic barrel: slow, heavy, accurate.', { fire: 7, mass: 7, power: -4, speed: -0.02 }, ['rail']),
	o('blade', 'Blade arm', 'A forearm sheath and a monofilament blade.', { fire: 4, mass: 3, power: -0.5 }, ['blade']),
	o('shield', 'Shield arm', 'A forearm disc that throws a soaking field.', { armour: 4, mass: 5, power: -2 }, ['shield']),
	o('tool', 'Utility arm', 'Cutting beam on the left of the wrist, repair beam on the right.', { carry: 4, hack: 0.12, mass: 4, power: -2 }, ['miningLaser', 'repairBeam', 'grapple']),
];
const L = (arr: Option[]) => arr.map((a) => ({ ...a }));

export const OPTIONS: Record<Slot, Option[]> = {
	head: [
		o('clean', 'Clean', 'No hardware. Just you.'),
		o('halo', 'Sensor halo', 'A slim ring of sensors above the brow.', { scan: 25, power: -0.5, mass: 0.3 }),
		o('earcups', 'Comms cups', 'Ear cups with a boom: better links, better terminals.', { hack: 0.1, scan: 10, mass: 0.4 }),
		o('visor', 'Band visor', 'A thin lit visor across the eyes: a long way to see.', { scan: 45, power: -1, mass: 0.4 }),
		o('crest', 'Blade crest', 'A swept antenna crest at the back of the head.', { hack: 0.15, scan: 15, mass: 0.3 }),
		o('array', 'Twin array', 'Two tall antennae: the best reach, a constant draw.', { scan: 70, hack: 0.1, power: -1.5, mass: 0.6 }),
		o('circlet', 'Circlet', 'A jewelled plate on the brow: the best code breaker.', { hack: 0.3, power: -1, mass: 0.3 }),
		o('faceguard', 'Jaw guard', 'A jaw and chin plate with a rebreather.', { armour: 2, air: 30, mass: 0.8 }),
	],
	neck: [
		o('ring', 'Collar ring', 'A plain lit collar.', {}),
		o('cables', 'Cable bundle', 'Braided lines to the head: faster terminal work.', { hack: 0.1, mass: 0.3 }),
		o('tall', 'High collar', 'A tall armoured collar with a seal.', { armour: 1, air: 15, mass: 0.6 }),
		o('light', 'Throat lamp', 'A soft lamp that lights what you face.', { scan: 10, power: -0.3 }),
	],
	chest: [
		o('frame', 'Frame torso', 'A sculpted steel torso: overlapping abdomen plates that flex as you breathe and move, a lit core.', { armour: 2, power: 1.5, air: 10, mass: 5 }),
		o('lattice', 'Lattice core', 'White shell over open machinery, like a ribbed engine.', { power: 2, armour: 2, mass: 4 }),
		o('plate', 'Sculpted plate', 'A curved armoured plate with a lit seam.', { armour: 5, mass: 6, power: -0.5 }),
		o('reactor', 'Reactor core', 'A glowing ring reactor: lots of power, easy to spot.', { power: 6, mass: 6, stealth: -0.15 }),
		o('ribcage', 'Ribcage frame', 'Exposed ribs hold tanks: more air and more to carry.', { air: 25, carry: 10, armour: 1, mass: 5 }),
		o('chrome', 'Chrome shell', 'A polished shell. Tough, and it shines.', { armour: 3, stealth: -0.1, mass: 5 }),
		o('vented', 'Vented core', 'Cooling vents let the power plant run hot.', { power: 3, speed: 0.02, mass: 4 }),
		o('console', 'Console panel', 'A lit pad that works with terminals and scanners.', { hack: 0.3, scan: 20, power: -0.5, mass: 3 }),
		o('shieldcore', 'Shield core', 'An emitter in the sternum that bends light and blows.', { armour: 3, power: -2, mass: 4 }, ['shield']),
	],
	shoulders: [
		o('ball', 'Ball joints', 'Exposed steel ball shoulders with a working link piston. Full reach, fast swing.', { speed: 0.04, carry: 3, mass: 1.5 }),
		o('round', 'Round pauldrons', 'Domed shoulder armour.', { armour: 2, mass: 2 }),
		o('spiked', 'Spiked pads', 'Swept, bladed shoulder pads.', { armour: 1, fire: 1, mass: 2 }),
		o('slim', 'Slim servos', 'Just the joints. Fast and free.', { speed: 0.03, mass: 0.5 }),
		o('turret', 'Shoulder gun', 'A small turret that fires where you look.', { fire: 3, power: -2, mass: 3 }, ['shoulderGun']),
		o('servo', 'Load servos', 'Big shoulder motors for heavy loads.', { carry: 8, mass: 2, power: -0.5 }),
	],
	armL: L(ARMS), armR: L(ARMS),
	waist: [
		o('belt', 'Utility belt', 'Pouches and clips.', { carry: 6, mass: 1 }),
		o('skirt', 'Hip plates', 'Hinged plates around the hips.', { armour: 1, stealth: 0.05, mass: 2 }),
		o('harness', 'Cargo harness', 'Load straps tied into the frame.', { carry: 10, mass: 1.5 }),
		o('spine', 'Spine light', 'A lit spine actuator: quicker on the feet.', { speed: 0.03, power: -1, mass: 1 }),
	],
	legs: [
		o('frame', 'Frame legs', 'Sculpted steel legs: ball knee, calf plates, an achilles piston and a high-arched boot. Springy and swift.', { speed: 0.1, jump: 0.15, stealth: 0.05, power: -0.5, mass: 6 }),
		o('sleek', 'Sleek legs', 'Slim and quick.', { speed: 0.08, stealth: 0.1, mass: 4 }),
		o('plated', 'Plated legs', 'Thigh and shin armour.', { armour: 3, speed: -0.02, mass: 7, power: -0.5 }),
		o('spring', 'Spring legs', 'Coil springs behind the knee: big jumps and soft landings.', { jump: 0.45, mass: 5 }, ['doubleJump']),
		o('jets', 'Jump jets', 'Thrusters in the thighs and shins: jump, then hover.', { jump: 0.3, jets: 6, power: -3, mass: 8 }, ['jetHover']),
		o('boosters', 'Boosters', 'Calf boosters for fast dashes.', { speed: 0.2, power: -2, mass: 6 }, ['dash']),
		o('magboots', 'Mag boots', 'Heavy boots that hold on to hulls and decks.', { armour: 1, speed: -0.04, mass: 6 }, ['magGrip']),
		o('stealth', 'Ghost legs', 'Padded and damped: close to silent.', { stealth: 0.4, mass: 4 }),
		o('hydraulic', 'Hydraulic legs', 'Exposed rams: carry a lot and jump a little higher.', { carry: 15, jump: 0.15, mass: 9, power: -1 }),
		o('glider', 'Glide fins', 'Folding fins along the calves.', { glide: 0.6, jets: 2, power: -1, mass: 5 }, ['glide']),
		o('sprinter', 'Sprinter legs', 'Blade-like shins built to run.', { speed: 0.3, jump: 0.1, armour: -1, power: -1, mass: 5 }),
	],
	back: [
		o('none', 'Nothing', 'Keep the back clear.'),
		o('twinjets', 'Twin jets', 'Two big thrusters: full jet flight.', { jets: 10, power: -3, mass: 9 }, ['jetFly', 'jetHover']),
		o('wings', 'Blade wings', 'Folding wings: glide, and short bursts of flight.', { glide: 0.8, jets: 4, stealth: -0.2, power: -1.5, mass: 7 }, ['glide', 'jetHover']),
		o('vector', 'Vector thrusters', 'Small steerable thrusters: quick, agile, thirsty.', { jets: 7, speed: 0.05, power: -3.5, mass: 6 }, ['jetFly', 'dash']),
		o('battery', 'Battery pack', 'A big power cell.', { power: 4, mass: 6 }),
		o('mast', 'Sensor mast', 'A tall mast: sees far and links well.', { scan: 80, hack: 0.2, power: -1, mass: 3 }, ['scanPulse']),
		o('cargo', 'Cargo frame', 'A rigid frame for crates.', { carry: 30, speed: -0.03, mass: 5 }),
		o('sword', 'Blade mount', 'A long blade across the back, ready to draw.', { fire: 3, armour: 1, mass: 3 }, ['blade']),
	],
	finish: [
		o('plain', 'Plain', 'Clean panels.'),
		o('seams', 'Seam lines', 'Fine lit seams between panels.', { scan: 5 }),
		o('chevron', 'Chevron plates', 'Layered chevron armour plates.', { armour: 1 }),
		o('circuit', 'Circuit trace', 'Etched circuit lines on the shell.', { hack: 0.08 }),
		o('hex', 'Hex scales', 'Fine hexagon scales that soften your outline.', { stealth: 0.06 }),
		o('racer', 'Racing stripe', 'A long stripe that makes you look fast. It helps.', { speed: 0.02 }),
	],
	glow: [
		o('steady', 'Steady', 'The lights stay on.', { stealth: -0.05 }),
		o('pulse', 'Pulse', 'The lights beat slowly.', { scan: 8 }),
		o('breathe', 'Breathe', 'The lights swell and fade.', {}),
		o('flicker', 'Flicker', 'The lights stutter like a bad circuit.', { hack: 0.05 }),
		o('sweep', 'Sweep', 'A bar of light runs along the limbs.', { speed: 0.01 }),
		o('reactive', 'Reactive', 'Bright when you work hard, dark when you rest.', { stealth: 0.05 }),
	],
};

/** Body parts that can be flesh or machine. The head is always flesh. */
export const REGIONS = ['neck', 'chest', 'waist', 'armL', 'armR', 'legL', 'legR'] as const;
export type Region = (typeof REGIONS)[number];
export const REGION_LABEL: Record<Region, string> = { neck: 'Neck', chest: 'Chest', waist: 'Waist', armL: 'Left arm', armR: 'Right arm', legL: 'Left leg', legR: 'Right leg' };
/** The order a body turns to machine as the "how much machine" level rises: legs first, the neck last. */
export const CYBERISE_ORDER: readonly Region[] = ['legL', 'legR', 'armL', 'armR', 'waist', 'chest', 'neck'];
export const PLATE_STYLES = [['classic', 'Classic'], ['hex', 'Hex mail'], ['lattice', 'Lattice'], ['scale', 'Scales'], ['slats', 'Slats'], ['armour', 'Knight'], ['facets', 'Facets'], ['lamella', 'Lamellar'], ['weave', 'Basket'], ['shard', 'Shards']] as const;
export const FINISHES = [['brushed', 'Brushed alloy'], ['carbon', 'Carbon fibre'], ['forged', 'Forged steel'], ['ceramic', 'Ceramic'], ['anodised', 'Anodised'], ['titanium', 'Titanium']] as const;
export interface Cyber {
	/** which Blender plate layout the shell uses */ style: string; /** the surface finish (PBR maps) */ metal: string;
	/** parts that stay flesh (no hardware, bare skin where the undersuit allows) */ organic: Region[];
	head: string; neck: string; chest: string; shoulders: string; armL: string; armR: string; waist: string; legs: string; back: string; finish: string; glow: string;
	/** shell colour, undersuit, and the colour of the lights */ plate: string; under: string; light: string;
}
export const defaultCyber = (): Cyber => ({ style: 'classic', metal: 'brushed', organic: [], head: 'earcups', neck: 'ring', chest: 'frame', shoulders: 'ball', armL: 'frame', armR: 'frame', waist: 'belt', legs: 'frame', back: 'none', finish: 'seams', glow: 'breathe', plate: '#c9d3de', under: '#1c2430', light: '#43c8ff' });

const HEX = /^#[0-9a-f]{6}$/i;
const hex = (v: unknown, d: string) => (typeof v === 'string' && HEX.test(v) ? v.toLowerCase() : d);
const BARE: Option = { id: '', name: 'Bare', blurb: 'Nothing fitted here.', d: {} };
/** The option with this id, or "bare" (nothing fitted) for an id that is empty or unknown. */
export const optionOf = (slot: Slot, id: string): Option => OPTIONS[slot].find((x) => x.id === id) ?? BARE;
/** Turns anything into a complete, valid body. */
export function sanitizeCyber(raw: unknown): Cyber {
	const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>, d = defaultCyber(), out = { ...d } as Cyber;
	out.organic = Array.isArray(r.organic) ? REGIONS.filter((g) => (r.organic as unknown[]).includes(g)) : [];
	for (const s of SLOTS) out[s] = OPTIONS[s].some((x) => x.id === r[s]) ? (r[s] as string) : d[s];
	out.style = PLATE_STYLES.some(([id]) => id === r.style) ? (r.style as string) : d.style; out.metal = FINISHES.some(([id]) => id === r.metal) ? (r.metal as string) : d.metal;
	out.plate = hex(r.plate, d.plate); out.under = hex(r.under, d.under); out.light = hex(r.light, d.light);
	return out;
}

/** How many parts are machine, 0 (all flesh) to 7 (only the head is flesh). */
export const machineLevel = (c: Pick<Cyber, 'organic'>) => REGIONS.length - c.organic.length;
/** The body with its first n parts (in CYBERISE_ORDER) turned to machine and the rest flesh. */
export const withLevel = (c: Cyber, n: number): Cyber => ({ ...c, organic: REGIONS.filter((g) => CYBERISE_ORDER.indexOf(g) >= Math.max(0, Math.min(REGIONS.length, Math.round(n)))) });
/** Flips one part between flesh and machine. */
export const toggleRegion = (c: Cyber, g: Region): Cyber => ({ ...c, organic: c.organic.includes(g) ? c.organic.filter((x) => x !== g) : [...c.organic, g] });
/** Hardware that sits on a flesh part is not fitted: those slots go empty, so they add nothing to the stats either. */
export function blankOrganic(c: Cyber): Cyber {
	const o = new Set(c.organic), out = { ...c };
	if (o.has('neck')) out.neck = '';
	if (o.has('chest')) { out.chest = ''; out.shoulders = ''; out.back = ''; }
	if (o.has('waist')) out.waist = '';
	if (o.has('armL')) out.armL = ''; if (o.has('armR')) out.armR = '';
	if (o.has('legL') && o.has('legR')) out.legs = '';
	return out;
}

/** How many different bodies the kit can make before colour is chosen. */
export function combinations(): number { return SLOTS.reduce((n, s) => n * OPTIONS[s].length, 1); }

export interface Build { stats: Stats; abilities: Ability[]; parts: Option[]; /** 0.4…1: how much of the jets and guns the power plant can feed */ uptime: number }
/** The body's real numbers: the sum of its parts, with power and weight changing the result. */
export function statsOf(c: Cyber): Build {
	const parts = SLOTS.map((s) => optionOf(s, c[s])), st: Stats = { ...BASE_STATS }, abilities = new Set<Ability>();
	for (const p of parts) { for (const [k, v] of Object.entries(p.d) as [keyof Stats, number][]) st[k] += v; for (const a of p.abilities ?? []) abilities.add(a); }
	const uptime = Math.max(0.4, Math.min(1, 1 + st.power * 0.06));
	st.speed = Math.max(0.6, st.speed - Math.max(0, st.mass - 40) * 0.004); /* hardware past 40 kg slows you */
	st.jump = Math.max(0.5, st.jump - Math.max(0, st.mass - 45) * 0.004);
	st.jets *= uptime; st.armour = Math.max(0, st.armour); st.stealth = Math.max(0, st.stealth);
	return { stats: st, abilities: [...abilities], parts, uptime };
}

/** A deterministic, unique-looking body for a seed (NPCs, "Surprise me"). `allowed` limits each slot to the approved designs. */
export function rollCyber(seed: number, allowed: (slot: Slot, id: string) => boolean = () => true): Cyber {
	let s = (seed >>> 0) || 1; const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
	const pick = (slot: Slot) => { const l = OPTIONS[slot].filter((x) => allowed(slot, x.id)); return (l.length ? l : OPTIONS[slot].slice(0, 1))[Math.floor(rnd() * (l.length || 1))]!.id; };
	const hsl = (h: number, sat: number, lum: number) => { const a = sat * Math.min(lum, 1 - lum), f = (n: number) => { const k = (n + h * 12) % 12, c = lum - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); return Math.round(c * 255).toString(16).padStart(2, '0'); }; return `#${f(0)}${f(8)}${f(4)}`; };
	const c = { organic: [] } as unknown as Cyber; for (const sl of SLOTS) c[sl] = pick(sl);
	c.organic = withLevel(c, 3 + Math.floor(rnd() * 5)).organic;
	c.plate = hsl(rnd(), 0.12 + rnd() * 0.3, 0.5 + rnd() * 0.42); c.under = hsl(rnd(), 0.15, 0.08 + rnd() * 0.08); c.light = hsl(rnd(), 0.9, 0.55 + rnd() * 0.1);
	return c;
}
