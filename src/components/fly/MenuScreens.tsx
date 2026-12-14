'use client';
// src/components/fly/MenuScreens.tsx - Settings, Save/Load and About screens built on lib/fly/menu (docs/fly/21).
import { useEffect, useRef, useState } from 'react';
import { Box, Button, Flex, Text } from '@chakra-ui/react';
import { DEFAULTS, THEMES, applyTier, loadSettings, sanitize, saveSettings, themeOf, type Settings, type Theme, type Tier } from '@/lib/fly/menu/settings';
import { SLOT_IDS, deleteSlot, exportSlot, importSave, listSlots, readSlot, writeSlot } from '@/lib/fly/menu/saveslots';

import { TOPICS, search as helpSearch } from '@/lib/fly/menu/help';
import { BUTTONS, move, repeater, stickDir } from '@/lib/fly/menu/padnav';

const SAVE_KEY = 'fly.save.v2';
type Tab = 'settings' | 'saves' | 'help' | 'about';
const holo = { background: 'linear-gradient(160deg, rgba(8,28,44,.94), rgba(4,14,26,.96))', border: '1px solid rgba(110,220,255,.45)', boxShadow: '0 0 30px rgba(60,190,255,.3)', borderRadius: 14, color: '#d6f4ff' } as const;
const Row = ({ label, children }: { label: string; children: React.ReactNode }) => <Flex justify="space-between" align="center" py={1} gap={3}><Text fontSize="sm">{label}</Text>{children}</Flex>;

/** Applies the current settings to the page (theme colours, text scale, reduced motion). Mounted once. */
export function useApplySettings(s: Settings) { useEffect(() => { const t = themeOf(s), r = document.documentElement.style; r.setProperty('--fly-bg', t.bg); r.setProperty('--fly-panel', t.panel); r.setProperty('--fly-accent', t.accent); r.setProperty('--fly-text', t.text); r.setProperty('--fly-warn', t.warn); r.setProperty('--fly-ok', t.ok); r.setProperty('--fly-text-scale', String(s.interface.textScale)); document.documentElement.dataset.flyMotion = s.accessibility.reducedMotion ? 'reduced' : 'full'; }, [s]); }

export default function MenuScreens() {
	const [open, setOpen] = useState(false), [tab, setTab] = useState<Tab>('settings'), [s, setS] = useState<Settings>(DEFAULTS), [msg, setMsg] = useState(''), [, bump] = useState(0), file = useRef<HTMLInputElement>(null);
	useEffect(() => { setS(loadSettings(localStorage)); }, []);
	useApplySettings(s);
	const [q, setQ] = useState('');
	// gamepad: Start toggles, stick moves focus between visible controls, A clicks, B closes
	const openRef = useRef(open); openRef.current = open;
	useEffect(() => {
		let raf = 0, was = { start: false, a: false, b: false }; const rep = repeater(380, 130);
		const tick = () => { raf = requestAnimationFrame(tick); const gp = navigator.getGamepads?.().find((x) => x && x.connected); if (!gp) return; const now = performance.now();
			const start = !!gp.buttons[BUTTONS.menu]?.pressed, a = !!gp.buttons[BUTTONS.confirm]?.pressed, b = !!gp.buttons[BUTTONS.back]?.pressed;
			if (start && !was.start) setOpen((o) => !o);
			if (openRef.current) {
				const root = document.querySelector('[data-testid="menu"]'); if (root) {
					const els = [...root.querySelectorAll<HTMLElement>('button,input,select')].filter((e) => e.offsetParent), items = els.map((e, i) => { const r = e.getBoundingClientRect(); return { id: String(i), x: r.left, y: r.top, w: r.width, h: r.height }; });
					const d = stickDir(gp.axes[0] ?? 0, gp.axes[1] ?? 0) ?? (gp.buttons[12]?.pressed ? 'up' : gp.buttons[13]?.pressed ? 'down' : gp.buttons[14]?.pressed ? 'left' : gp.buttons[15]?.pressed ? 'right' : null);
					if (rep(!!d, now) && d) { const cur = els.indexOf(document.activeElement as HTMLElement), nx = move(items, cur >= 0 ? String(cur) : null, d); if (nx !== null) els[+nx]?.focus(); }
					if (a && !was.a) (document.activeElement as HTMLElement | null)?.click(); if (b && !was.b) setOpen(false);
				}
			}
			was = { start, a, b }; };
		raf = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf);
	}, []);
	// autosave: copy the live save into the rolling 'auto' slot every N minutes (keeps one backup copy)
	useEffect(() => { const id = setInterval(() => { try { const raw = localStorage.getItem(SAVE_KEY); if (raw) writeSlot(localStorage, 'auto', 'Autosave', JSON.parse(raw), `Autosave ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`); } catch { /* skip */ } }, s.gameplay.autosaveMin * 60_000); return () => clearInterval(id); }, [s.gameplay.autosaveMin]);
	const set = (f: (x: Settings) => Settings) => setS((p) => { const n = sanitize(f(p)); saveSettings(localStorage, n); return n; });
	useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && open) { e.stopPropagation(); setOpen(false); } }; window.addEventListener('keydown', k, true); return () => window.removeEventListener('keydown', k, true); }, [open]);
	const slider = (v: number, lo: number, hi: number, step: number, on: (n: number) => void, label: string) => <input type="range" min={lo} max={hi} step={step} value={v} onChange={(e) => on(+e.target.value)} aria-label={label} />;
	const check = (v: boolean, on: (b: boolean) => void, label: string) => <input type="checkbox" checked={v} onChange={(e) => on(e.target.checked)} aria-label={label} />;
	const sel = <T extends string | number>(v: T, opts: readonly T[], on: (x: T) => void, label: string) => <select value={String(v)} onChange={(e) => on((typeof v === 'number' ? Number(e.target.value) : e.target.value) as T)} aria-label={label} style={{ background: '#06202f', color: '#d6f4ff', padding: 2 }}>{opts.map((o) => <option key={String(o)} value={String(o)}>{String(o)}</option>)}</select>;
	const saveNow = (id: string) => { let data: unknown = null; try { data = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null'); } catch { /* none */ } if (!data) { setMsg('Nothing to save yet: play a little first.'); return; } const r = writeSlot(localStorage, id, id === 'auto' ? 'Autosave' : `Slot ${id.slice(1)}`, data, `Saved ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`); setMsg(r.ok ? 'Saved.' : r.error); bump((n) => n + 1); };
	const loadNow = (id: string) => { const r = readSlot(localStorage, id); if (!r.ok) { setMsg(r.error); return; } localStorage.setItem(SAVE_KEY, JSON.stringify(r.file.data)); setMsg(r.restored ? 'Loaded from the backup copy (the main one was damaged). Reloading…' : 'Loaded. Reloading…'); setTimeout(() => location.reload(), 600); };
	const doExport = (id: string) => { const e = exportSlot(localStorage, id); if (!e) { setMsg('Could not export that slot.'); return; } const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([e.text], { type: 'application/json' })); a.download = e.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
	const doImport = async (f: File | undefined) => { if (!f) return; const r = importSave(localStorage, await f.text()); setMsg(r.ok ? `Imported into slot ${r.meta.id}.` : r.error); bump((n) => n + 1); };
	const g = s.graphics, a = s.audio, c = s.controls, ui = s.interface, x = s.accessibility, p = s.gameplay;
	return (<>
		<Button className="holo-btn" size="xs" position="fixed" bottom="10px" left="86px" zIndex={40} onClick={() => setOpen((o) => !o)} data-testid="menu-toggle">☰ Menu</Button>
		{open && <Box position="fixed" inset={0} zIndex={60} bg="rgba(0,0,0,.55)" display="flex" alignItems="center" justifyContent="center" onClick={() => setOpen(false)}><Box w="min(560px, calc(100vw - 20px))" maxH="85vh" display="flex" flexDirection="column" style={holo} onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Game menu" data-testid="menu">
			<Flex px={3} py={2} gap={2} borderBottom="1px solid rgba(110,220,255,.25)" align="center">{(['settings', 'saves', 'help', 'about'] as Tab[]).map((t) => <Button key={t} size="xs" className="holo-btn" aria-pressed={tab === t} onClick={() => { setTab(t); setMsg(''); }} data-testid={`menu-tab-${t}`}>{t === 'saves' ? 'Save / Load' : t[0].toUpperCase() + t.slice(1)}</Button>)}<Box flex={1} /><Button size="xs" variant="ghost" color="inherit" onClick={() => setOpen(false)} aria-label="Close menu">✕</Button></Flex>
			<Box p={3} overflowY="auto" fontSize="sm">
				{tab === 'settings' && <>
					<Text fontWeight={800} mt={1}>Graphics</Text>
					<Row label="Quality">{sel<Tier>(g.tier, ['low', 'medium', 'high', 'ultra'], (t) => set((z) => applyTier(z, t)), 'Graphics quality')}</Row><Row label="Shadows">{check(g.shadows, (b) => set((z) => ({ ...z, graphics: { ...z.graphics, shadows: b } })), 'Shadows')}</Row><Row label="Bloom">{check(g.bloom, (b) => set((z) => ({ ...z, graphics: { ...z.graphics, bloom: b } })), 'Bloom')}</Row><Row label={`Render scale ${g.renderScale}`}>{slider(g.renderScale, 0.5, 1.5, 0.05, (n) => set((z) => ({ ...z, graphics: { ...z.graphics, renderScale: n } })), 'Render scale')}</Row>
					<Text fontWeight={800} mt={3}>Audio</Text>
					{(['master', 'music', 'sfx', 'ui', 'voice'] as const).map((k) => <Row key={k} label={k[0].toUpperCase() + k.slice(1)}>{slider(a[k], 0, 1, 0.05, (n) => set((z) => ({ ...z, audio: { ...z.audio, [k]: n } })), `${k} volume`)}</Row>)}
					<Text fontWeight={800} mt={3}>Controls</Text>
					<Row label="Invert Y">{check(c.invertY, (b) => set((z) => ({ ...z, controls: { ...z.controls, invertY: b } })), 'Invert Y')}</Row><Row label={`Sensitivity ${c.sensitivity}`}>{slider(c.sensitivity, 0.2, 3, 0.1, (n) => set((z) => ({ ...z, controls: { ...z.controls, sensitivity: n } })), 'Sensitivity')}</Row><Row label={`Stick dead zone ${c.deadzone}`}>{slider(c.deadzone, 0, 0.5, 0.02, (n) => set((z) => ({ ...z, controls: { ...z.controls, deadzone: n } })), 'Dead zone')}</Row>
					<Text fontWeight={800} mt={3}>Interface</Text>
					<Row label="Theme">{sel<Theme>(ui.theme, Object.keys(THEMES) as Theme[], (t) => set((z) => ({ ...z, interface: { ...z.interface, theme: t } })), 'Theme')}</Row><Row label={`Text size ${ui.textScale}`}>{slider(ui.textScale, 0.8, 1.6, 0.1, (n) => set((z) => ({ ...z, interface: { ...z.interface, textScale: n } })), 'Text size')}</Row><Row label="Units">{sel(ui.units, ['metric', 'imperial'] as const, (u) => set((z) => ({ ...z, interface: { ...z.interface, units: u } })), 'Units')}</Row>
					<Text fontWeight={800} mt={3}>Accessibility</Text>
					<Row label="Reduced motion">{check(x.reducedMotion, (b) => set((z) => ({ ...z, accessibility: { ...z.accessibility, reducedMotion: b } })), 'Reduced motion')}</Row><Row label="High contrast">{check(x.highContrast, (b) => set((z) => ({ ...z, accessibility: { ...z.accessibility, highContrast: b } })), 'High contrast')}</Row><Row label="Subtitles">{check(x.subtitles, (b) => set((z) => ({ ...z, accessibility: { ...z.accessibility, subtitles: b } })), 'Subtitles')}</Row><Row label={`Screen shake ${x.screenShake}`}>{slider(x.screenShake, 0, 1, 0.1, (n) => set((z) => ({ ...z, accessibility: { ...z.accessibility, screenShake: n } })), 'Screen shake')}</Row>
					<Text fontWeight={800} mt={3}>Gameplay</Text>
					<Row label="Hints">{check(p.hints, (b) => set((z) => ({ ...z, gameplay: { ...z.gameplay, hints: b } })), 'Hints')}</Row><Row label="Difficulty">{sel(p.difficulty, ['relaxed', 'standard', 'hard'] as const, (d) => set((z) => ({ ...z, gameplay: { ...z.gameplay, difficulty: d } })), 'Difficulty')}</Row><Row label={`Autosave every ${p.autosaveMin} min`}>{slider(p.autosaveMin, 1, 60, 1, (n) => set((z) => ({ ...z, gameplay: { ...z.gameplay, autosaveMin: n } })), 'Autosave minutes')}</Row>
					<Button size="xs" mt={3} className="holo-btn" onClick={() => set(() => DEFAULTS)} data-testid="settings-reset">Reset to defaults</Button>
				</>}
				{tab === 'saves' && <>{listSlots(localStorage).map((sl) => <Box key={sl.id} mb={2} p={2} border="1px solid rgba(110,220,255,.25)" borderRadius={8} data-testid={`slot-${sl.id}`}><Flex justify="space-between"><Text fontWeight={700}>{sl.id === 'auto' ? 'Autosave' : `Slot ${sl.id.slice(1)}`}</Text><Text fontSize="xs" opacity={0.8}>{sl.meta ? `${new Date(sl.meta.at).toISOString().slice(0, 16).replace('T', ' ')} · ${(sl.meta.bytes / 1024).toFixed(1)} KB` : sl.error ?? 'Empty'}</Text></Flex>{sl.meta && <Text fontSize="xs" opacity={0.8}>{sl.meta.summary}</Text>}<Flex gap={1} mt={1} wrap="wrap"><Button size="xs" className="holo-btn" onClick={() => saveNow(sl.id)}>Save here</Button><Button size="xs" className="holo-btn" isDisabled={!sl.meta} onClick={() => loadNow(sl.id)}>Load</Button><Button size="xs" className="holo-btn" isDisabled={!sl.meta} onClick={() => doExport(sl.id)}>Export</Button><Button size="xs" className="holo-btn" isDisabled={!sl.meta && !sl.error} onClick={() => { deleteSlot(localStorage, sl.id); bump((n) => n + 1); }}>Delete</Button></Flex></Box>)}<input ref={file} type="file" accept=".save,application/json" hidden onChange={(e) => { void doImport(e.target.files?.[0]); e.target.value = ''; }} /><Button size="xs" className="holo-btn" onClick={() => file.current?.click()} data-testid="slot-import">Import .save file</Button></>}
				{tab === 'help' && <><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search help" aria-label="Search help" style={{ width: '100%', background: 'rgba(0,0,0,.4)', border: '1px solid rgba(110,220,255,.4)', borderRadius: 6, padding: '6px 8px', color: 'inherit' }} data-testid="help-search" />{(q ? helpSearch(q) : TOPICS).map((t) => <Box key={t.id} mt={2} data-testid={`help-${t.id}`}><Text fontWeight={800}>{t.title}</Text><Text opacity={0.9}>{t.body}</Text></Box>)}{q && !helpSearch(q).length && <Text mt={2} opacity={0.8}>Nothing matches. Ask Juno on the Band.</Text>}</>}
				{tab === 'about' && <><Text fontWeight={800}>2185</Text><Text opacity={0.85}>An offline-first spaceflight game on real Earth. Saves stay on this device; nothing is sent anywhere. Band: ` · Menu: this button · Fullscreen: F.</Text><Text mt={2} fontSize="xs" opacity={0.7}>{SLOT_IDS.length} save slots · autosave every {p.autosaveMin} min</Text></>}
				{msg && <Text mt={2} color="#ffd27a" role="status" data-testid="menu-msg">{msg}</Text>}
			</Box>
		</Box></Box>}
	</>);
}
