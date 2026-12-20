'use client';
// src/components/fly/CharacterScreen.tsx - change your person, cyborg body and space suit at any time. Every change is saved at once.
// Laid out like a character creator: a category bar across the top, sub-sections as chips, option tiles, swatch grids,
// centred sliders (double-click one to zero it), undo/redo, saved looks and a surprise button.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Box, Button, Flex, Text } from '@chakra-ui/react';
import CharacterView from './CharacterView';
import {
	BEARDS, BOOTS, BOOT_MATERIALS, CHESTS, EYE_COLOURS, HAIR_COLOURS, HAIR_STYLES, HEIGHT_RANGE, HELMETS, OUTFITS, PACKS, PATTERNS, SHAPES, SHAPE_GROUPS, SKIN_TONES, SLEEVES, SUIT_PRESETS,
	defaultLook, loadLook, neutralShape, randomLook, sanitizeLook, saveLook, type Casual, type Look, type Suit,
} from '@/lib/fly/npc/look';
import { TOPS, OUTERS, BOTTOMS, FABRICS, dressed, type Garments } from '@/lib/fly/npc/garments';
import { OPTIONS, SLOTS, SLOT_LABEL, ABILITY_TEXT, rollCyber, statsOf, REGIONS, REGION_LABEL, PLATE_STYLES, FINISHES, machineLevel, withLevel, toggleRegion, type Slot, type Option } from '@/lib/fly/npc/cyber/catalog';
import { approvedIds, drawable, isApproved, loadApprovals } from '@/lib/fly/npc/cyber/approval';

const TABS = [['Body', '🧍'], ['Face', '🙂'], ['Hair', '💇'], ['Cyborg', '🦾'], ['Suit', '🧑‍🚀'], ['Clothes', '👕']] as const;
type Tab = (typeof TABS)[number][0];
const NAMES: Record<string, string> = { bang: 'fringe', loose: 'loose', hardshell: 'hard shell', soft: 'soft', mag: 'magnetic', armour: 'armour' };
const name = (v: string) => { const n = NAMES[v] ?? v; return n[0].toUpperCase() + n.slice(1); };
const ACCENT = '#7fe0ff';
const SAVES = 'fly.looks';
type Saved = { at: number; look: Look }[];

const Section = ({ title, children, right }: { title: string; children: React.ReactNode; right?: React.ReactNode }) => (
	<Box mb={4}><Flex align="center" justify="space-between" mb={1.5}><Text fontSize="xs" letterSpacing="0.14em" textTransform="uppercase" color={ACCENT} opacity={0.85}>{title}</Text>{right}</Flex>{children}</Box>
);
const Chip = ({ on, children, onClick, tid }: { on?: boolean; children: React.ReactNode; onClick: () => void; tid?: string }) => (
	<button type="button" aria-pressed={on} data-testid={tid} onClick={onClick} style={{ padding: '4px 11px', borderRadius: 999, fontSize: 12, color: on ? '#04202b' : '#d6f4ff', background: on ? ACCENT : 'rgba(110,220,255,.08)', border: '1px solid rgba(110,220,255,.35)', cursor: 'pointer' }}>{children}</button>
);
const Mini = ({ children, onClick, tid, title }: { children: React.ReactNode; onClick: () => void; tid?: string; title?: string }) => (
	<button type="button" title={title} data-testid={tid} onClick={onClick} style={{ padding: '2px 8px', borderRadius: 6, fontSize: 11, color: '#bfeaff', background: 'rgba(110,220,255,.08)', border: '1px solid rgba(110,220,255,.25)', cursor: 'pointer' }}>{children}</button>
);
/** a grid of big option tiles, one of them selected */
function Tiles<V extends string>({ label, value, options, onPick, sub }: { label: string; value: V; options: readonly V[]; onPick: (v: V) => void; sub?: (v: V) => string | undefined }) {
	return <Box display="grid" gridTemplateColumns="repeat(auto-fill,minmax(92px,1fr))" gap={1.5}>{options.map((o) => (
		<button key={o} type="button" aria-pressed={value === o} data-testid={`look-${label}-${o}`.toLowerCase().replace(/\s+/g, '-')} onClick={() => onPick(o)}
			style={{ padding: '10px 6px', borderRadius: 10, textAlign: 'center', fontSize: 12, color: '#d6f4ff', cursor: 'pointer', background: value === o ? 'rgba(127,224,255,.22)' : 'rgba(110,220,255,.06)', border: value === o ? `2px solid ${ACCENT}` : '1px solid rgba(110,220,255,.25)', boxShadow: value === o ? '0 0 14px rgba(127,224,255,.35)' : 'none' }}>
			<div>{name(o)}</div>{sub?.(o) && <div style={{ fontSize: 10, opacity: 0.65, marginTop: 2 }}>{sub(o)}</div>}
		</button>))}</Box>;
}
const Swatches = ({ label, value, swatches, onPick }: { label: string; value: string; swatches?: string[]; onPick: (v: string) => void }) => (
	<Section title={label}><Flex gap={1.5} wrap="wrap" align="center">
		{swatches?.map((c) => <button key={c} type="button" aria-label={`${label} ${c}`} aria-pressed={value === c} onClick={() => onPick(c)} style={{ width: 26, height: 26, borderRadius: 999, background: c, border: value === c ? `3px solid ${ACCENT}` : '1px solid rgba(255,255,255,.35)', boxShadow: value === c ? '0 0 10px rgba(127,224,255,.6)' : 'none' }} />)}
		<label title="Any colour" style={{ position: 'relative', width: 26, height: 26, borderRadius: 999, overflow: 'hidden', border: '1px dashed rgba(255,255,255,.55)', background: 'conic-gradient(red,yellow,lime,cyan,blue,magenta,red)' }}>
			<input type="color" aria-label={`${label} colour`} value={value} onChange={(e) => onPick(e.target.value)} style={{ position: 'absolute', inset: -6, opacity: 0, width: 40, height: 40, cursor: 'pointer' }} /></label>
	</Flex></Section>
);
/** a slider with a centre mark; double-click it to put it back to the middle */
const Slider = ({ label, value, min, max, step, onSet, zero = 0, shown }: { label: string; value: number; min: number; max: number; step: number; onSet: (v: number) => void; zero?: number; shown?: string }) => {
	const pct = ((value - min) / (max - min)) * 100, mid = ((zero - min) / (max - min)) * 100, a = Math.min(pct, mid), b = Math.max(pct, mid);
	return <Flex align="center" gap={2} py={1}><Text fontSize="xs" w="124px" flexShrink={0} onDoubleClick={() => onSet(zero)} title="Double-click to reset">{label}</Text>
		<Box position="relative" flex={1} h="22px" onDoubleClick={() => onSet(zero)}>
			<Box position="absolute" left={0} right={0} top="10px" h="3px" bg="rgba(110,220,255,.2)" borderRadius={2} />
			<Box position="absolute" left={`${a}%`} width={`${b - a}%`} top="10px" h="3px" bg={ACCENT} borderRadius={2} />
			<Box position="absolute" left={`${mid}%`} top="5px" w="2px" h="13px" bg="rgba(255,255,255,.55)" />
			<input type="range" aria-label={label} min={min} max={max} step={step} value={value} onChange={(e) => onSet(Number(e.target.value))} style={{ position: 'absolute', inset: 0, width: '100%', opacity: 0.0001, cursor: 'ew-resize' }} />
			<Box position="absolute" left={`calc(${pct}% - 7px)`} top="4px" w="14px" h="14px" borderRadius="999px" bg="#eafaff" border={`2px solid ${ACCENT}`} pointerEvents="none" />
		</Box>
		<Text fontSize="xs" w="38px" textAlign="right" opacity={0.8}>{shown ?? `${value > 0 ? '+' : ''}${Math.round(value * 100)}`}</Text></Flex>;
};

const FACE_GROUPS = ['Face', 'Eyes', 'Nose', 'Mouth'] as const;
const BODY_GROUPS = ['Body', 'Chest'] as const;
const sub = (o: Option) => Object.entries(o.d).filter(([, v]) => v).slice(0, 2).map(([k, v]) => `${k} ${(v as number) > 0 ? '+' : ''}${v}`).join(' · ');

export default function CharacterScreen() {
	const [open, setOpen] = useState(false), [tab, setTab] = useState<Tab>('Body'), [look, setLook] = useState<Look>(defaultLook);
	const [group, setGroup] = useState<string>('Face'), [slot, setSlot] = useState<Slot>('chest'), [saved, setSaved] = useState<Saved>([]);
	const past = useRef<Look[]>([]), future = useRef<Look[]>([]), [, tick] = useState(0);
	useEffect(() => {
		setLook(loadLook(localStorage));
		try { setSaved(JSON.parse(localStorage.getItem(SAVES) ?? '[]')); } catch { /* none saved */ }
		if (new URLSearchParams(location.search).get('screen') === 'character') setOpen(true);
		const show = () => setOpen(true);
		window.addEventListener('fly:character', show);
		return () => window.removeEventListener('fly:character', show);
	}, []);
	// tells the new-game flow that dressing is finished
	const [was, setWas] = useState(false);
	useEffect(() => { if (open) setWas(true); else if (was) { setWas(false); window.dispatchEvent(new CustomEvent('fly:characterClosed')); } }, [open, was]);

	const apply = useCallback((n: Look) => { saveLook(localStorage, n); setLook(n); }, []);
	const change = (next: Partial<Look>) => { const n = sanitizeLook({ ...look, ...next }); past.current = [...past.current.slice(-60), look]; future.current = []; apply(n); tick((x) => x + 1); };
	const undo = useCallback(() => { const p = past.current.pop(); if (!p) return; future.current.push(look); apply(p); tick((x) => x + 1); }, [look, apply]);
	const redo = useCallback(() => { const f = future.current.pop(); if (!f) return; past.current.push(look); apply(f); tick((x) => x + 1); }, [look, apply]);
	useEffect(() => {
		if (!open) return;
		const k = (e: KeyboardEvent) => {
			if (e.key === 'Escape') setOpen(false);
			if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
			if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); }
			e.stopPropagation(); // flight keys stay quiet while dressing
		};
		window.addEventListener('keydown', k, true);
		return () => window.removeEventListener('keydown', k, true);
	}, [open, undo, redo]);

	const suit = (s: Partial<Suit>) => change({ suit: { ...look.suit, ...s } });
	const casual = (c: Partial<Casual>) => change({ casual: { ...look.casual, ...c } });
	const [boots, setBoots] = useState(false);
	const garm = (p: Partial<Garments>) => change({ garments: { ...look.garments, ...p } });
	const clothesUi = (<>
		<Section title="Casual clothing"><Flex gap={1.5} wrap="wrap">{TOPS.map(([id, name]) => <Chip key={id} on={look.garments.top === id} onClick={() => garm({ top: id })} tid={`garment-top-${id}`}>{name}</Chip>)}</Flex></Section>
		<Text fontSize="xs" opacity={0.7} mb={2}>A fitted ribbed knit playsuit for every build. It is skin tight and moves exactly with the body.</Text>
		<Swatches label="Playsuit colour" value={look.garments.topColour} onPick={(topColour) => garm({ topColour })} swatches={['#15161a', '#e9e7e2', '#7c2f2a', '#2e4668', '#35523f', '#5b4a78', '#c46b3c', '#8a8d93']} />
		<Swatches label="Strap and neckline trim" value={look.garments.trim} onPick={(trim) => garm({ trim })} swatches={['#f4f1ea', '#15161a', '#c8a26a', '#43c8ff', '#ff4a6a']} />
	</>);
	const bootUi = (<>
		<Section title="Boots (every outfit)" right={<Mini onClick={() => setBoots((b) => !b)} tid="boots-closeup" title="Look at the boots close up">{boots ? '↩ Whole body' : '🔍 Close-up'}</Mini>}><Flex gap={1.5} wrap="wrap">{BOOT_MATERIALS.map(([id, name]) => <Chip key={id} on={look.boot.material === id} onClick={() => change({ boot: { ...look.boot, material: id } })} tid={`boot-material-${id}`}>{name}</Chip>)}</Flex></Section>
		<Swatches label="Boot colour" value={look.boot.colour} onPick={(colour) => change({ boot: { ...look.boot, colour } })} swatches={['#1d2026', '#e9e7e2', '#6b5137', '#7c2f2a', '#2e4668', '#35523f', '#b98a2e', '#8a8d93']} />
		<Swatches label="Straps and laces" value={look.boot.trim} onPick={(trim) => change({ boot: { ...look.boot, trim } })} swatches={['#b0b7c0', '#c8a26a', '#e9e7e2', '#43c8ff', '#ff4a6a', '#1d2026']} />
	</>);
	const store = (next: Saved) => { setSaved(next); try { localStorage.setItem(SAVES, JSON.stringify(next)); } catch { /* private mode */ } };
	const groupKeys = (g: string) => SHAPES.filter((s) => s[2] === g).map((s) => s[0]);
	const sliders = (g: string) => SHAPES.filter((s) => s[2] === g).map(([k, label]) => <Slider key={k} label={label} value={look.shape[k]} min={-1} max={1} step={0.05} onSet={(v) => change({ shape: { ...look.shape, [k]: v } })} />);
	const resetGroup = (g: string) => change({ shape: { ...look.shape, ...Object.fromEntries(groupKeys(g).map((k) => [k, 0])) } });
	const rollGroup = (g: string) => { const r = randomLook(Date.now() >>> 0, { build: look.build, outfit: look.outfit }).shape; change({ shape: { ...look.shape, ...Object.fromEntries(groupKeys(g).map((k) => [k, Math.round(r[k] * 10) / 10])) } }); };
	const groupHead = (g: string) => <Flex gap={1}><Mini onClick={() => rollGroup(g)} title="Random values for this group">🎲</Mini><Mini onClick={() => resetGroup(g)} title="Back to the middle">Reset</Mini></Flex>;

	const approvals = loadApprovals(), cy = drawable(look.cyber, approvals), build = statsOf(cy), s = build.stats;
	const pendingHere = OPTIONS[slot].filter((o) => !isApproved(slot, o.id, approvals)).length;
	const focus = tab === 'Hair' ? 'head' : tab === 'Face' ? 'face' : boots ? 'feet' : 'body';

	return (<>
		<Button className="holo-btn" size="xs" position="fixed" bottom="10px" left="162px" zIndex={40} onClick={() => setOpen((o) => !o)} data-testid="character-toggle">◉ Character</Button>
		{open && <Box position="fixed" inset={0} zIndex={60} bg="#040b14" color="#d6f4ff" role="dialog" aria-label="Character" data-testid="character">
			<Flex h="100%" direction="column">
				<Flex gap={1} px={3} py={2} align="center" borderBottom="1px solid rgba(110,220,255,.3)" bg="rgba(8,24,38,.9)" wrap="wrap">
					{TABS.map(([t, icon]) => <button key={t} type="button" aria-pressed={tab === t} data-testid={`look-tab-${t.toLowerCase()}`} onClick={() => setTab(t)}
						style={{ minWidth: 68, padding: '6px 10px', borderRadius: 12, textAlign: 'center', color: '#d6f4ff', cursor: 'pointer', background: tab === t ? 'rgba(127,224,255,.22)' : 'transparent', border: tab === t ? `1px solid ${ACCENT}` : '1px solid transparent', boxShadow: tab === t ? '0 0 14px rgba(127,224,255,.3)' : 'none' }}>
						<div style={{ fontSize: 20, lineHeight: 1 }}>{icon}</div><div style={{ fontSize: 11, marginTop: 2 }}>{t}</div></button>)}
					<Box flex={1} />
					<Mini onClick={undo} tid="look-undo" title="Undo (Ctrl+Z)">↶ Undo</Mini><Mini onClick={redo} tid="look-redo" title="Redo (Ctrl+Y)">↷ Redo</Mini>
					<Button size="xs" className="holo-btn" ml={2} onClick={() => setOpen(false)} data-testid="character-done">✓ Done</Button>
				</Flex>
				<Flex flex={1} minH={0} direction={{ base: 'column', md: 'row' }}>
					<Box flex={1} minH={{ base: '38%', md: 0 }} position="relative">
						<CharacterView look={look} focus={focus} />
						<Flex position="absolute" left={3} bottom={3} gap={1.5} wrap="wrap" maxW="90%">
							{saved.map((sv, i) => <Flex key={sv.at} className="holo-btn" align="center" gap={1} px={2} py={1} borderRadius={8} fontSize="xs" cursor="pointer" onClick={() => change(sv.look)} title="Wear this saved look" data-testid={`look-saved-${i}`}>
								<span>Look {i + 1}</span><button type="button" aria-label={`Delete look ${i + 1}`} onClick={(e) => { e.stopPropagation(); store(saved.filter((_, j) => j !== i)); }} style={{ opacity: 0.6 }}>✕</button></Flex>)}
							{saved.length < 6 && <Mini onClick={() => store([...saved, { at: Date.now(), look }])} tid="look-save" title="Keep this look">＋ Save look</Mini>}
						</Flex>
					</Box>
					<Flex direction="column" w={{ base: '100%', md: '430px' }} minH={0} flex={{ base: 1, md: 'none' }} borderLeft="1px solid rgba(110,220,255,.3)" bg="rgba(6,16,26,.85)">
						<Box flex={1} overflowY="auto" px={3} py={3}>
							{tab === 'Body' && <>
								<Section title="Build"><Tiles label="Build" value={look.build} options={['female', 'male'] as const} onPick={(build) => change({ build })} /></Section>
								<Swatches label="Skin" value={look.skin} swatches={SKIN_TONES} onPick={(skin) => change({ skin })} />
								<Section title="Height"><Slider label="Height (m)" value={look.height} min={HEIGHT_RANGE[0]} max={HEIGHT_RANGE[1]} step={0.01} zero={look.build === 'male' ? 1.78 : 1.68} shown={look.height.toFixed(2)} onSet={(height) => change({ height })} /></Section>
								{BODY_GROUPS.map((g) => <Section key={g} title={g === 'Body' ? 'Shape' : 'Chest'} right={groupHead(g)}>{sliders(g)}</Section>)}
							</>}
							{tab === 'Face' && <>
								<Flex gap={1.5} mb={3} wrap="wrap">{FACE_GROUPS.map((g) => <Chip key={g} on={group === g || (!FACE_GROUPS.includes(group as never) && g === 'Face')} onClick={() => setGroup(g)}>{g}</Chip>)}</Flex>
								{(() => { const g = FACE_GROUPS.includes(group as never) ? group : 'Face'; return <Section title={g} right={groupHead(g)}>{g === 'Eyes' && <Swatches label="Eye colour" value={look.eyes} swatches={EYE_COLOURS} onPick={(eyes) => change({ eyes })} />}{sliders(g)}</Section>; })()}
							</>}
							{tab === 'Hair' && <>
								<Section title="Style"><Tiles label="Style" value={look.hairStyle} options={HAIR_STYLES} onPick={(hairStyle) => change({ hairStyle })} /></Section>
								<Swatches label="Hair colour" value={look.hair} swatches={HAIR_COLOURS} onPick={(hair) => change({ hair })} />
								<Section title="Facial hair"><Tiles label="Beard" value={look.beard} options={BEARDS} onPick={(beard) => change({ beard })} /></Section>
								{look.outfit === 'suit' && look.suit.helmet !== 'none' && <Text fontSize="xs" opacity={0.75}>Long styles are tucked away while a helmet is on.</Text>}
							</>}
							{tab === 'Cyborg' && <>
								<Section title="Wearing"><Tiles label="Wearing" value={look.outfit} options={OUTFITS} onPick={(outfit) => change({ outfit })} /></Section>
								<Section title="How much machine" right={<span style={{ fontSize: 11, opacity: 0.8 }}>{machineLevel(look.cyber) === 0 ? 'All flesh' : machineLevel(look.cyber) === REGIONS.length ? 'Only the head is flesh' : `${machineLevel(look.cyber)} of ${REGIONS.length} parts`}</span>}>
									<input type="range" min={0} max={REGIONS.length} step={1} value={machineLevel(look.cyber)} aria-label="How much machine" data-testid="cyber-level" onChange={(e) => change({ cyber: withLevel(look.cyber, Number(e.target.value)) })} style={{ width: '100%' }} />
									<Flex gap={1.5} mt={2} wrap="wrap">{REGIONS.map((g) => <Chip key={g} on={!look.cyber.organic.includes(g)} onClick={() => change({ cyber: toggleRegion(look.cyber, g) })} tid={`cyber-part-${g}`}>{REGION_LABEL[g]}: {look.cyber.organic.includes(g) ? 'flesh' : 'machine'}</Chip>)}</Flex>
								</Section>
								<Flex gap={1.5} mb={3} wrap="wrap">{SLOTS.filter((x) => x !== 'glow' && x !== 'finish').concat(['finish', 'glow'] as never[]).map((x) => <Chip key={x} on={slot === x} onClick={() => setSlot(x)} tid={`cyber-slot-${x}`}>{SLOT_LABEL[x]}</Chip>)}</Flex>
								<Section title={SLOT_LABEL[slot]} right={<Mini onClick={() => change({ cyber: rollCyber(Date.now() >>> 0, (sl, id) => isApproved(sl, id, approvals)) })} tid="cyber-roll" title="A whole new body from approved parts">🎲 New body</Mini>}>
									<Box display="grid" gridTemplateColumns="repeat(auto-fill,minmax(120px,1fr))" gap={1.5}>
										{approvedIds(slot, approvals).map((id) => { const o = OPTIONS[slot].find((x) => x.id === id)!; const on = look.cyber[slot] === id; return (
											<button key={id} type="button" aria-pressed={on} data-testid={`cyber-${slot}-${id}`} onClick={() => change({ cyber: { ...look.cyber, [slot]: id } })} title={o.blurb}
												style={{ padding: '9px 7px', borderRadius: 10, textAlign: 'left', fontSize: 12, color: '#d6f4ff', cursor: 'pointer', background: on ? 'rgba(127,224,255,.22)' : 'rgba(110,220,255,.06)', border: on ? `2px solid ${ACCENT}` : '1px solid rgba(110,220,255,.25)' }}>
												<div style={{ fontWeight: 600 }}>{o.name}</div><div style={{ fontSize: 10, opacity: 0.7, marginTop: 2 }}>{sub(o) || o.blurb}</div></button>); })}
									</Box>
									{approvedIds(slot, approvals).length <= 1 && <Text fontSize="xs" opacity={0.8} mt={1}>Nothing approved here yet.</Text>}
									{pendingHere > 0 && <Text fontSize="xs" opacity={0.65} mt={1}>{pendingHere} {pendingHere === 1 ? 'design is' : 'designs are'} waiting for your approval — <a href="/fly/designs" style={{ color: ACCENT, textDecoration: 'underline' }}>open the design review</a>.</Text>}
								</Section>
								<Section title="Plate style"><Flex gap={1.5} wrap="wrap">{PLATE_STYLES.map(([id, name]) => <Chip key={id} on={look.cyber.style === id} onClick={() => change({ cyber: { ...look.cyber, style: id } })} tid={`cyber-style-${id}`}>{name}</Chip>)}</Flex></Section>
								<Section title="Finish"><Flex gap={1.5} wrap="wrap">{FINISHES.map(([id, name]) => <Chip key={id} on={look.cyber.metal === id} onClick={() => change({ cyber: { ...look.cyber, metal: id } })} tid={`cyber-finish-${id}`}>{name}</Chip>)}</Flex></Section>
								{bootUi}
								<Swatches label="Plate colour" value={look.cyber.plate} onPick={(plate) => change({ cyber: { ...look.cyber, plate } })} swatches={['#c9d3de', '#8a949f', '#2b2f36', '#c8a26a', '#e8e4dc', '#6b7a8f', '#9c3b3b']} />
								<Swatches label="Undersuit" value={look.cyber.under} onPick={(under) => change({ cyber: { ...look.cyber, under } })} swatches={['#1c2430', '#0d0f12', '#3a2e2a', '#e0d8cc', '#24323f']} />
								<Swatches label="Light colour" value={look.cyber.light} onPick={(light) => change({ cyber: { ...look.cyber, light } })} swatches={['#43c8ff', '#ff4a6a', '#7dff9a', '#ffc44a', '#c28bff', '#ffffff']} />
								<Section title="This body plays like"><Flex gap={1} wrap="wrap">
									{([['Speed', s.speed.toFixed(2)], ['Jump', s.jump.toFixed(2)], ['Jet s', String(s.jets)], ['Glide', String(s.glide)], ['Armour', String(s.armour)], ['Carry kg', String(s.carry)], ['Scan m', String(s.scan)], ['Hack', s.hack.toFixed(2)], ['Stealth', s.stealth.toFixed(2)], ['Fire', String(s.fire)], ['Weight kg', String(s.mass + 20)]] as const).map(([k, v]) => <span key={k} style={{ fontSize: 11, padding: '2px 8px', borderRadius: 6, background: 'rgba(110,220,255,.1)', border: '1px solid rgba(110,220,255,.2)' }}>{k} {v}</span>)}</Flex>
									{build.abilities.length > 0 && <Text fontSize="xs" opacity={0.8} mt={2}>{build.abilities.map((a) => ABILITY_TEXT[a]).join(' · ')}</Text>}</Section>
							</>}
							{tab === 'Suit' && <>
								<Section title="Wearing"><Tiles label="Wearing" value={look.outfit} options={OUTFITS} onPick={(outfit) => change({ outfit })} /></Section>
								<Section title="Start from"><Flex gap={1.5} wrap="wrap">{Object.entries(SUIT_PRESETS).map(([k, v]) => <Chip key={k} onClick={() => change({ suit: { ...v }, outfit: 'suit' })} tid={`look-preset-${k}`}>{name(k)}</Chip>)}</Flex></Section>
								<Section title="Helmet"><Tiles label="Helmet" value={look.suit.helmet} options={HELMETS} onPick={(helmet) => suit({ helmet })} /></Section>
								<Section title="Backpack"><Tiles label="Backpack" value={look.suit.pack} options={PACKS} onPick={(pack) => suit({ pack })} /></Section>
								<Section title="Chest unit"><Tiles label="Chest unit" value={look.suit.chest} options={CHESTS} onPick={(chest) => suit({ chest })} /></Section>
								<Section title="Boots"><Tiles label="Boots" value={look.suit.boot} options={BOOTS} onPick={(boot) => suit({ boot })} /></Section>
								<Section title="Gloves"><Tiles label="Gloves" value={look.suit.gloved ? 'on' : 'off'} options={['on', 'off'] as const} onPick={(v) => suit({ gloved: v === 'on' })} /></Section>
								<Section title="Pattern"><Tiles label="Pattern" value={look.suit.pattern} options={PATTERNS} onPick={(pattern) => suit({ pattern })} /></Section>
								<Section title="Bulk"><Slider label="Bulk" value={look.suit.bulk} min={0} max={1} step={0.05} zero={0} shown={look.suit.bulk.toFixed(2)} onSet={(bulk) => suit({ bulk })} /></Section>
								{bootUi}
								{(['base', 'panel', 'accent', 'gloves', 'visor'] as const).map((k) => <Swatches key={k} label={name(k)} value={look.suit[k]} onPick={(v) => suit({ [k]: v })} />)}
							</>}
							{tab === 'Clothes' && <>
								<Text fontSize="xs" opacity={0.75} mb={2}>Clothes go over any body: cyborg, suit or bare.</Text>
								<Section title="Wearing"><Tiles label="Wearing" value={look.outfit} options={OUTFITS} onPick={(outfit) => change(outfit === 'casual' && !dressed(look.garments) ? { outfit, garments: { ...look.garments, top: 'romper' as const } } : { outfit })} /></Section>
								{clothesUi}
								{bootUi}
							</>}
						</Box>
						<Flex gap={2} p={2} borderTop="1px solid rgba(110,220,255,.25)">
							<Button size="xs" className="holo-btn" onClick={() => change(randomLook(Date.now() >>> 0, { build: look.build, outfit: look.outfit }))} data-testid="look-random">🎲 Surprise me</Button>
							<Button size="xs" className="holo-btn" onClick={() => change({ shape: neutralShape() })} data-testid="look-reset-shape">Reset shape</Button>
							<Button size="xs" className="holo-btn" onClick={() => change(defaultLook(look.build))} data-testid="look-reset">Start over</Button>
						</Flex>
					</Flex>
				</Flex>
			</Flex>
		</Box>}
	</>);
}
