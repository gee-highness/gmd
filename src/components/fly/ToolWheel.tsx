// src/components/fly/ToolWheel.tsx - the radial item wheel for being on foot (hold Tab or L1, aim, let go). Drawn only while open; the pick is made by the flight scene.
'use client';
import React from 'react';
import { WHEEL, type HeldId } from '@/lib/fly/game/loadout';

const R_OUT = 190, R_IN = 62;
const pt = (r: number, a: number) => `${(Math.sin(a) * r).toFixed(1)},${(-Math.cos(a) * r).toFixed(1)}`;
const seg = (i: number, n: number) => {
	const a0 = ((i - 0.5) / n) * Math.PI * 2 + 0.02, a1 = ((i + 0.5) / n) * Math.PI * 2 - 0.02;
	return `M ${pt(R_IN, a0)} L ${pt(R_OUT, a0)} A ${R_OUT} ${R_OUT} 0 0 1 ${pt(R_OUT, a1)} L ${pt(R_IN, a1)} A ${R_IN} ${R_IN} 0 0 0 ${pt(R_IN, a0)} Z`;
};

export default function ToolWheel({ open, hover, held }: { open: boolean; hover: number; held: HeldId }) {
	if (!open) return null;
	const n = WHEEL.length, cur = hover >= 0 ? WHEEL[hover] : null;
	return (
		<div data-testid="tool-wheel" role="listbox" aria-label="Items" style={{ position: 'fixed', inset: 0, zIndex: 60, pointerEvents: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'radial-gradient(ellipse at center, rgba(4,10,20,.55), rgba(4,10,20,.15) 60%, transparent)' }}>
			<svg width={R_OUT * 2 + 40} height={R_OUT * 2 + 40} viewBox={`${-R_OUT - 20} ${-R_OUT - 20} ${R_OUT * 2 + 40} ${R_OUT * 2 + 40}`} style={{ overflow: 'visible' }}>
				{WHEEL.map((it, i) => {
					const a = (i / n) * Math.PI * 2, on = i === hover, equipped = it.id !== null && it.id === held, mid = (R_IN + R_OUT) / 2;
					return (
						<g key={i} role="option" aria-selected={on} opacity={it.id ? 1 : 0.45}>
							<path d={seg(i, n)} fill={on ? 'rgba(67,200,255,.38)' : 'rgba(10,22,40,.72)'} stroke={equipped ? '#ffb347' : on ? '#43c8ff' : 'rgba(150,200,255,.35)'} strokeWidth={equipped || on ? 2.5 : 1} />
							<text x={Math.sin(a) * mid} y={-Math.cos(a) * mid + 8} textAnchor="middle" fontSize="30" style={{ userSelect: 'none' }}>{it.icon}</text>
							<text x={Math.sin(a) * mid} y={-Math.cos(a) * mid + 30} textAnchor="middle" fontSize="11" fill="#cfe9ff" style={{ userSelect: 'none' }}>{it.name}</text>
						</g>
					);
				})}
				<circle r={R_IN - 6} fill="rgba(6,14,28,.85)" stroke="rgba(150,200,255,.35)" />
				<text y={-4} textAnchor="middle" fontSize="15" fontWeight="700" fill="#ffd27a">{cur ? cur.name : 'Items'}</text>
				<text y={16} textAnchor="middle" fontSize="10" fill="#9fb8d0">{cur ? cur.blurb.slice(0, 28) : 'aim · release'}</text>
			</svg>
		</div>
	);
}
