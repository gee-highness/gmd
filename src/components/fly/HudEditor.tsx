// HUD editor: drag widgets on a live schematic of the screen, choose presets, hologram themes, per-widget style, and whether a layout is the default for all ships or custom for one.
'use client';
import React, { useRef, useState } from 'react';
import { Box, Button, Flex, Select, Slider, SliderFilledTrack, SliderThumb, SliderTrack, Text, Textarea } from '@chakra-ui/react';
import type { Save } from '@/lib/fly/game/career';
import * as L from '@/lib/fly/hud/layout';
import { rosterById } from '@/lib/fly/ships/roster';

const VP = { w: 1280, h: 720 }, K = 0.5; // schematic is drawn at half size
export default function HudEditor({ save, act }: { save: Save; act: (f: (g: Save) => string | null | void) => void }) {
  const profile = save.hud ?? L.newProfile(), shipId = save.hangar.selected, ship = rosterById(shipId);
  const [scope, setScope] = useState<'default' | 'ship'>(L.hasCustom(profile, shipId) ? 'ship' : 'default');
  const [sel, setSel] = useState<string | null>(null), [ctx, setCtx] = useState<L.Context | ''>(''), [code, setCode] = useState('');
  const layout = scope === 'ship' ? L.layoutFor(profile, shipId) : profile.default, theme = L.themeById(layout.theme);
  const drag = useRef<{ uid: string; dx: number; dy: number } | null>(null), [ghost, setGhost] = useState<{ uid: string; x: number; y: number } | null>(null);
  const commit = (l: L.Layout) => act((g) => { const p = g.hud ?? L.newProfile(); g.hud = scope === 'ship' ? L.setShipLayout(p, shipId, l) : L.setDefault(p, l); });
  const p = layout.placements.find((q) => q.uid === sel) ?? null, d = p ? L.widgetDef(p.id) : null;
  const issues = L.validate(layout, VP).filter((x) => !x.includes('off screen')), overlap = L.collisions(layout, VP, ctx || undefined).length;
  const vis = L.visibleIn(layout, ctx || undefined);
  return (
    <Box>
      <Text fontWeight="bold">HUD · {L.describe(layout)}</Text>
      <Flex gap={2} wrap="wrap" my={2} align="center">
        <Button size="xs" variant={scope === 'default' ? 'solid' : 'outline'} onClick={() => setScope('default')} data-testid="hud-scope-default">Default for all ships</Button>
        <Button size="xs" variant={scope === 'ship' ? 'solid' : 'outline'} onClick={() => { setScope('ship'); if (!L.hasCustom(profile, shipId)) commit({ ...L.layoutFor(profile, shipId), name: `${ship?.name ?? shipId} layout` }); }} data-testid="hud-scope-ship">Custom for {ship?.name ?? shipId}</Button>
        {scope === 'ship' && <Button size="xs" variant="ghost" onClick={() => { act((g) => { g.hud = L.clearShipLayout(g.hud ?? L.newProfile(), shipId); }); setScope('default'); }}>Use default</Button>}
        <Button size="xs" variant="outline" onClick={() => commit({ ...L.presetLayout(L.suggestPreset(ship?.career ?? '', ship?.role ?? '')), name: layout.name })}>Suggest for this ship</Button>
        <Select size="xs" w="auto" value="" onChange={(e) => e.target.value && commit(L.reset(layout, e.target.value))} data-testid="hud-preset"><option value="">Load preset…</option>{L.PRESET_IDS.map((id) => <option key={id} value={id}>{L.presetLayout(id).name}</option>)}</Select>
        <Select size="xs" w="auto" value={layout.theme} onChange={(e) => commit({ ...layout, theme: e.target.value })} data-testid="hud-theme">{L.THEMES.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</Select>
        <Select size="xs" w="auto" value={layout.mode} onChange={(e) => commit({ ...layout, mode: e.target.value as L.Mode })}><option value="overlay">Overlay</option><option value="diegetic">Diegetic cockpit</option><option value="minimal">Minimal</option></Select>
        <Select size="xs" w="auto" value={layout.panelStyle} onChange={(e) => commit({ ...layout, panelStyle: e.target.value as L.Layout['panelStyle'] })}><option value="glass">Glass</option><option value="frame">Frame</option><option value="bare">Bare</option></Select>
        <Select size="xs" w="auto" value={ctx} onChange={(e) => setCtx(e.target.value as L.Context | '')} data-testid="hud-context"><option value="">All contexts</option>{(['flight', 'cruise', 'landing', 'docking', 'combat', 'orbit', 'eva', 'walking', 'map'] as L.Context[]).map((c) => <option key={c} value={c}>Preview: {c}</option>)}</Select>
      </Flex>
      <Box position="relative" w={`${VP.w * K}px`} h={`${VP.h * K}px`} maxW="100%" bg="radial-gradient(circle at 50% 40%, #0b1b2b, #02060d)" borderWidth="1px" borderColor={theme.main} borderRadius="md" overflow="hidden" data-testid="hud-canvas"
        onPointerMove={(e) => { const dr = drag.current; if (!dr) return; const b = e.currentTarget.getBoundingClientRect(); setGhost({ uid: dr.uid, x: (e.clientX - b.left) / K - dr.dx, y: (e.clientY - b.top) / K - dr.dy }); }}
        onPointerUp={() => { const dr = drag.current, g = ghost; drag.current = null; setGhost(null); if (!dr || !g) return; const q = layout.placements.find((x) => x.uid === dr.uid)!, r = L.rectOf(q, VP, layout), np = L.placeFromRect({ ...r, x: g.x, y: g.y }, VP, q, layout); commit(L.move(layout, dr.uid, np.anchor, np.x, np.y)); }}>
        {[...layout.placements].sort((a, b) => { const ra = L.rectOf(a, VP, layout), rb = L.rectOf(b, VP, layout); return rb.w * rb.h - ra.w * ra.h; }).map((q) => { const r = L.rectOf(q, VP, layout), g = ghost?.uid === q.uid ? ghost : null, shown = vis.some((x) => x.uid === q.uid), nm = L.widgetDef(q.id)?.name ?? q.id; return (
          <Box key={q.uid} position="absolute" left={`${(g?.x ?? r.x) * K}px`} top={`${(g?.y ?? r.y) * K}px`} w={`${r.w * K}px`} h={`${r.h * K}px`} opacity={shown && q.visible ? q.opacity : 0.18} borderWidth="1px" borderStyle={q.id === 'navmarker' ? 'dashed' : 'solid'} borderColor={q.uid === sel ? 'white' : theme.main} bg={q.uid === sel ? 'whiteAlpha.300' : 'whiteAlpha.100'} borderRadius="sm" cursor={q.locked ? 'not-allowed' : 'grab'} fontSize="9px" color={theme.main} overflow="hidden" lineHeight="1.1" p="1px" userSelect="none" style={{ touchAction: 'none' }}
            onPointerDown={(e) => { e.stopPropagation(); setSel(q.uid); if (q.locked) return; const b = e.currentTarget.parentElement!.getBoundingClientRect(); drag.current = { uid: q.uid, dx: (e.clientX - b.left) / K - r.x, dy: (e.clientY - b.top) / K - r.y }; (e.currentTarget.parentElement as HTMLElement).setPointerCapture?.(e.pointerId); }} data-testid={`hud-w-${q.uid}`}>{q.locked ? '🔒 ' : ''}{nm}</Box>); })}
        <Box position="absolute" left="50%" top="50%" w="6px" h="6px" ml="-3px" mt="-3px" borderRadius="full" bg={theme.main} opacity={0.6} pointerEvents="none" />
      </Box>
      <Text fontSize="xs" color={issues.length ? 'orange.300' : 'content.muted'} mt={1}>{issues.length ? issues.join(' · ') : 'Layout valid'}{overlap ? ` · ${overlap} overlaps` : ''}</Text>
      <Flex gap={2} wrap="wrap" mt={2} align="center">
        <Select size="xs" w="auto" value="" onChange={(e) => e.target.value && commit(L.add(layout, e.target.value))} data-testid="hud-add"><option value="">+ Add widget…</option>{L.CATEGORIES.map((c) => <optgroup key={c} label={c}>{L.byCategory(c).map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</optgroup>)}</Select>
        <Button size="xs" variant="outline" onClick={() => commit(L.resolve(layout, VP, ctx || undefined))}>Fix overlaps</Button>
        <Button size="xs" variant="outline" onClick={() => commit(L.repair(layout, VP))}>Repair</Button>
      </Flex>
      {p && d && (
        <Box mt={2} p={2} borderWidth="1px" borderColor="whiteAlpha.300" borderRadius="md" data-testid="hud-inspector">
          <Text fontWeight="bold" fontSize="sm">{d.name} · {d.cat} · priority {d.priority} · binds {d.binds.join(', ')}</Text>
          <Flex gap={2} wrap="wrap" align="center" my={1}>
            <Select size="xs" w="auto" value={p.variant} onChange={(e) => commit(L.setVariant(layout, p.uid, e.target.value))}>{d.variants.map((v) => <option key={v} value={v}>{v}</option>)}</Select>
            <Text fontSize="xs">Scale</Text><Slider w="110px" min={0.5} max={2.5} step={0.1} value={p.scale} onChange={(v) => commit(L.rescale(layout, p.uid, v))}><SliderTrack><SliderFilledTrack /></SliderTrack><SliderThumb /></Slider>
            <Text fontSize="xs">Opacity</Text><Slider w="110px" min={0.1} max={1} step={0.05} value={p.opacity} onChange={(v) => commit(L.setOpacity(layout, p.uid, v))}><SliderTrack><SliderFilledTrack /></SliderTrack><SliderThumb /></Slider>
          </Flex>
          <Flex gap={1} wrap="wrap">
            <Button size="xs" onClick={() => commit(L.toggleVisible(layout, p.uid))}>{p.visible ? 'Hide' : 'Show'}</Button><Button size="xs" onClick={() => commit(L.toggleLock(layout, p.uid))}>{p.locked ? 'Unlock' : 'Lock'}</Button>
            <Button size="xs" onClick={() => commit(L.duplicate(layout, p.uid))}>Duplicate</Button><Button size="xs" colorScheme="red" variant="outline" onClick={() => { commit(L.remove(layout, p.uid)); setSel(null); }}>Remove</Button>
            {(['flight', 'combat', 'landing', 'docking', 'orbit'] as L.Context[]).map((c) => { const on = p.contexts?.includes(c); return <Button key={c} size="xs" variant={on ? 'solid' : 'outline'} onClick={() => commit(L.setContexts(layout, p.uid, on ? (p.contexts ?? []).filter((x) => x !== c) : [...(p.contexts ?? []), c]))}>{c}</Button>; })}
          </Flex>
        </Box>
      )}
      <Box mt={2}><Text fontSize="xs" color="content.muted">Share code (copy to share, paste to import)</Text>
        <Textarea size="xs" rows={2} value={code} onChange={(e) => setCode(e.target.value)} placeholder="HUD1…" data-testid="hud-code" />
        <Flex gap={1} mt={1}><Button size="xs" onClick={() => setCode(L.exportLayout(layout))}>Export</Button><Button size="xs" onClick={() => { const r = L.importLayout(code, VP); if (r.layout) { commit(r.layout); setCode(''); } else setCode(r.error ?? 'Could not import'); }}>Import</Button></Flex></Box>
    </Box>
  );
}
