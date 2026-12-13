// Draws the active HUD layout: widgets placed by rectOf, filtered by context, themed, with immersion effects.
'use client';
import React from 'react';
import { Box, Text } from '@chakra-ui/react';
import * as L from '@/lib/fly/hud/layout';
import { HAS_READOUT, readout, type Readout, type Tele, type Tone } from '@/lib/fly/hud/telemetry';

const TONE: Record<Tone, string> = { ok: '', warn: '#ffb347', crit: '#ff5c5c' };
function Arc({ frac, color, size }: { frac: number; color: string; size: number }) {
	const r = size / 2 - 3, c = Math.PI * 1.5 * r, f = Math.max(0, Math.min(1, frac));
	return <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden style={{ position: 'absolute', inset: 0 }}><circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeOpacity={0.2} strokeWidth={3} strokeDasharray={`${c} 999`} transform={`rotate(135 ${size / 2} ${size / 2})`} /><circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={3} strokeDasharray={`${c * f} 999`} transform={`rotate(135 ${size / 2} ${size / 2})`} /></svg>;
}
function Body({ p, r, color, size }: { p: L.Placement; r: Readout; color: string; size: { w: number; h: number } }) {
	const v = p.variant, col = TONE[r.tone] || color, tiny = size.h < 34;
	if (r.frac !== undefined && size.h > size.w * 1.6) return <Box position="relative" w="100%" h="100%" overflow="hidden" borderRadius="inherit"><Box position="absolute" left={0} right={0} bottom={0} h={`${Math.max(0, Math.min(1, r.frac)) * 100}%`} bg={col} opacity={0.35} /><Box position="absolute" inset={0} display="flex" flexDir="column" alignItems="center" justifyContent="space-between" py="4px"><Text fontSize="9px" opacity={0.7}>{r.title.slice(0, 4)}</Text><Text fontWeight={800} fontSize="13px" color={col}>{r.value}</Text></Box></Box>;
	if (r.frac !== undefined && (v === 'dial' || v === 'ball')) return <Box position="relative" w="100%" h="100%"><Arc frac={r.frac} color={col} size={Math.min(size.w, size.h)} /><Box position="absolute" inset={0} display="flex" flexDir="column" alignItems="center" justifyContent="center" lineHeight="1.05"><Text fontSize="9px" opacity={0.7}>{r.title}</Text><Text fontWeight={800} fontSize="13px" color={col}>{r.value}</Text></Box></Box>;
	return <Box w="100%" h="100%" px="6px" py="3px" display="flex" flexDir="column" justifyContent="center" lineHeight="1.15" overflow="hidden">
		<Text fontSize="9px" letterSpacing="0.08em" opacity={0.7}>{r.title}</Text>
		<Text fontWeight={800} fontSize={tiny ? '12px' : '14px'} color={col} noOfLines={2}>{r.value}</Text>
		{r.sub && !tiny && <Text fontSize="10px" opacity={0.8} noOfLines={1}>{r.sub}</Text>}
		{r.rows && !tiny && r.rows.slice(0, 4).map((x, i) => <Text key={i} fontSize="10px" opacity={0.85} noOfLines={1}>{x}</Text>)}
		{r.frac !== undefined && (v === 'bar' || v === 'holo' || v === 'tape') && <Box mt="2px" h="3px" bg="whiteAlpha.200"><Box h="100%" w={`${Math.max(0, Math.min(1, r.frac)) * 100}%`} bg={col} /></Box>}
	</Box>;
}
export default function HudRoot({ layout, ctx, tele, vp, emp = 0, reduceMotion = false, t = 0 }: { layout: L.Layout; ctx: L.Context; tele: Tele; vp: { w: number; h: number }; emp?: number; reduceMotion?: boolean; t?: number }) {
	const theme = L.themeById(layout.theme), v: L.Viewport = { w: vp.w, h: vp.h, safe: 0.02 };
	const power = Math.min(1, tele.hull < 0.01 ? 0 : 1), fx = L.immersion({ hull: tele.hull, power, heat: tele.heat, emp, reduceMotion, speedFrac: Math.min(1, tele.speed / 8000), theme }, layout);
	const dark = new Set(fx.darkIds), jitter = fx.shake > 0 ? { x: Math.sin(t * 37) * fx.shake * 3, y: Math.cos(t * 41) * fx.shake * 3 } : { x: 0, y: 0 };
	const flick = fx.flicker > 0 && Math.sin(t * 53) > 1 - fx.flicker * 1.5 ? 0.6 : 1;
	return <Box position="absolute" inset={0} pointerEvents="none" data-testid="hud-root" data-ctx={ctx} data-layout={layout.name} color={theme.main} style={{ transform: `translate(${jitter.x}px, ${jitter.y}px)`, opacity: fx.dim * flick }}>
		{L.visibleIn(layout, ctx).filter((p) => HAS_READOUT.has(p.id)).map((p) => {
			const r = readout(p.id, tele); if (!r) return null; const rc = L.rectOf(p, v, layout), off = dark.has(p.uid);
			return <Box key={p.uid} position="absolute" left={`${rc.x}px`} top={`${rc.y}px`} w={`${rc.w}px`} h={`${rc.h}px`} opacity={(off ? 0.25 : 1) * p.opacity * layout.globalOpacity} data-testid={`hud-widget-${p.id}`}
				bg={layout.panelStyle === 'bare' ? 'transparent' : 'rgba(4,14,24,.55)'} borderWidth={layout.panelStyle === 'bare' ? 0 : '1px'} borderColor={theme.main} borderRadius={layout.panelStyle === 'frame' ? 0 : 'md'} boxShadow={layout.panelStyle === 'glass' ? `0 0 ${Math.round(14 * theme.glow)}px ${theme.main}55` : undefined} style={fx.glitch > 0.2 && Math.sin(t * 29 + rc.x) > 0.6 ? { transform: `translateX(${(fx.glitch * 4).toFixed(1)}px)` } : undefined}>
				<Body p={p} r={r} color={theme.main} size={rc} /></Box>;
		})}
	</Box>;
}
