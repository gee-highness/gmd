'use client';
// src/components/fly/ControlsCard.tsx - the controls, drawn: next to the Menu, a PS4 pad outline with every button labelled for what
// it does right now (when a controller is connected), or a keyboard with the keys that matter lit up (when none is).
import { useEffect, useState } from 'react';
import { Box, Button, Text } from '@chakra-ui/react';
import { usePadStatus } from '@/components/input/usePad';
import * as rumble from '@/lib/fly/rumble';

type Mode = 'earth' | 'space' | 'other';
type L = Record<string, string>;
/** What each pad control does, per scene. */
const PAD: Record<Mode, L> = {
	space: { l2: 'Reverse thrust', r2: 'Thrust', l1: 'Roll left · hold: 2nd layer', r1: 'Roll right', share: 'Map', options: 'Pause', touchpad: 'Quantum jump', ps: 'Menu', up: 'Target nearest', down: 'Hold: drive mode', left: 'Time warp −', right: 'Time warp +', cross: 'FIRE', circle: 'Autopilot', square: 'Land for me', triangle: 'View', l3: 'Reload (press stick)', r3: 'Switch gun (press stick)', ls: 'Steer: left/right, up/down', rs: 'Look around' },
	earth: { l2: 'Reverse thrust', r2: 'Thrust', l1: 'Roll left (strafe in hover)', r1: 'Roll right (strafe in hover)', share: 'Map', options: 'Pause', touchpad: 'Help', ps: 'Menu', up: 'Hide HUD', down: 'Hover ⇄ flight mode', left: 'Time warp −', right: 'Time warp +', cross: 'Use · hover assist', circle: 'Autopilot · get out', square: 'Land for me', triangle: 'View', l3: 'Minimap', r3: 'Photo', ls: 'Steer (hover: up/down climbs)', rs: 'Look around' },
	other: { l2: '', r2: '', l1: 'Hold: 2nd layer', r1: '', share: 'Map', options: 'Pause', touchpad: '', ps: 'Menu', up: 'Move', down: 'Move', left: 'Move', right: 'Move', cross: 'Select / use', circle: 'Back', square: '', triangle: 'Home', l3: '', r3: '', ls: 'Move · walk', rs: 'Look · scroll' },
};
const L1_LAYER: Record<Mode, string> = {
	space: 'Hold L1 + ✕ board · □ sit/stand · △ step out · D-pad up radar, down vent · L3 match velocity · R3 speed limiter · touchpad full power · Options Band · Share Menu. R3 switches between the lock cannon and free-aim guns.',
	earth: 'Hold L1 + □ lift down to the Vault · Options Band · Share Menu',
	other: 'L1 + Options opens the Band (stays in flight) · L1 + Share opens the Menu',
};

const BTN = { fill: 'rgba(20,50,70,.9)', stroke: '#6edcff' };
const line = (x1: number, y1: number, x2: number, y2: number) => <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="rgba(110,220,255,.45)" strokeWidth="1" />;

function PadSvg({ labels }: { labels: L }) {
	// button anchors in body coordinates (body is drawn at translate(150,16)); label columns left x=140 (end) and right x=... (start)
	type Lab = { id: string; sym: string; ax: number; ay: number; side: 'l' | 'r'; y: number };
	const labs: Lab[] = [
		{ id: 'l2', sym: 'L2', ax: 181, ay: 27, side: 'l', y: 26 }, { id: 'l1', sym: 'L1', ax: 184, ay: 46, side: 'l', y: 54 },
		{ id: 'share', sym: 'Share', ax: 234, ay: 94, side: 'l', y: 82 }, { id: 'up', sym: '↑ D-pad', ax: 186, ay: 100, side: 'l', y: 110 },
		{ id: 'left', sym: '← D-pad', ax: 168, ay: 118, side: 'l', y: 134 }, { id: 'down', sym: '↓ D-pad', ax: 186, ay: 136, side: 'l', y: 158 },
		{ id: 'right', sym: '→ D-pad', ax: 204, ay: 118, side: 'l', y: 182 }, { id: 'ls', sym: 'Left stick', ax: 262, ay: 170, side: 'l', y: 214 },
		{ id: 'l3', sym: 'L3 (press stick)', ax: 262, ay: 170, side: 'l', y: 240 },
		{ id: 'r2', sym: 'R2', ax: 439, ay: 27, side: 'r', y: 26 }, { id: 'r1', sym: 'R1', ax: 436, ay: 46, side: 'r', y: 54 },
		{ id: 'options', sym: 'Options', ax: 386, ay: 94, side: 'r', y: 82 }, { id: 'triangle', sym: '△', ax: 412, ay: 94, side: 'r', y: 110 },
		{ id: 'circle', sym: '○', ax: 432, ay: 112, side: 'r', y: 134 }, { id: 'cross', sym: '✕', ax: 412, ay: 130, side: 'r', y: 158 },
		{ id: 'square', sym: '□', ax: 392, ay: 112, side: 'r', y: 182 }, { id: 'rs', sym: 'Right stick', ax: 358, ay: 170, side: 'r', y: 214 },
		{ id: 'r3', sym: 'R3 (press stick)', ax: 358, ay: 170, side: 'r', y: 240 },
		{ id: 'touchpad', sym: 'Touchpad (press)', ax: 310, ay: 103, side: 'r', y: 266 }, { id: 'ps', sym: 'PS button', ax: 310, ay: 170, side: 'l', y: 266 },
	];
	const symColor: Record<string, string> = { '△': '#7ee0a0', '○': '#ff7a8a', '✕': '#7ab6ff', '□': '#f0a0e0' };
	return (
		<svg viewBox="0 0 620 290" width="100%" role="img" aria-label="PlayStation controller layout" style={{ display: 'block' }}>
			<g transform="translate(150,16)">
				<path d="M70 52 C100 38 220 38 250 52 C292 60 322 128 336 190 C346 238 316 258 292 248 C262 236 250 196 222 182 L98 182 C70 196 58 236 28 248 C4 258 -26 238 -16 190 C-2 128 28 60 70 52 Z" fill="rgba(8,24,38,.95)" stroke="#6edcff" strokeWidth="1.6" />
				<rect x="-0" y="2" width="62" height="18" rx="6" {...BTN} /><rect x="258" y="2" width="62" height="18" rx="6" {...BTN} />
				<rect x="-2" y="24" width="72" height="12" rx="5" {...BTN} /><rect x="250" y="24" width="72" height="12" rx="5" {...BTN} />
				<rect x="106" y="62" width="108" height="50" rx="10" fill="rgba(30,70,95,.55)" stroke="#6edcff" strokeWidth="1" />
				<rect x="80" y="70" width="8" height="16" rx="2" {...BTN} /><rect x="232" y="70" width="8" height="16" rx="2" {...BTN} />
				<circle cx="160" cy="154" r="8" {...BTN} />
				<path d="M-2 92 h20 v-16 h16 v16 h20 v16 h-20 v16 h-16 v-16 h-20 z" transform="translate(10,2)" fill="rgba(20,50,70,.9)" stroke="#6edcff" />
				<circle cx="112" cy="154" r="22" fill="rgba(4,14,24,.95)" stroke="#6edcff" strokeWidth="1.4" /><circle cx="112" cy="154" r="11" fill="rgba(110,220,255,.25)" />
				<circle cx="208" cy="154" r="22" fill="rgba(4,14,24,.95)" stroke="#6edcff" strokeWidth="1.4" /><circle cx="208" cy="154" r="11" fill="rgba(110,220,255,.25)" />
				{[['△', 262, 78], ['○', 282, 96], ['✕', 262, 114], ['□', 242, 96]].map(([g, x, y]) => <g key={String(g)}><circle cx={+x} cy={+y} r="10" {...BTN} /><text x={+x} y={+y + 4} textAnchor="middle" fontSize="12" fill={symColor[String(g)]}>{g}</text></g>)}
			</g>
			{labs.filter((l) => labels[l.id]).map((l) => {
				const tx = l.side === 'l' ? 124 : 496, anchor = l.side === 'l' ? 'end' : 'start';
				return <g key={l.id}>
					{line(l.side === 'l' ? tx + 3 : tx - 3, l.y + 2, l.ax, l.ay)}
					<text x={tx} y={l.y - 4} textAnchor={anchor} fontSize="10.5" fontWeight={700} fill={symColor[l.sym] ?? '#8be9ff'}>{l.sym}</text>
					<text x={tx} y={l.y + 8} textAnchor={anchor} fontSize="10" fill="#d6f4ff">{labels[l.id]}</text>
				</g>;
			})}
		</svg>
	);
}

/** Keyboard, per scene: key -> short caption. */
const KEYS: Record<Mode, Record<string, string>> = {
	space: { w: 'go', s: 'slow', a: 'turn L', d: 'turn R', ' ': 'nose up', Shift: 'nose dn', f: 'FIRE', t: 'target', l: 'land', j: 'jump', g: 'auto', b: 'drive', v: 'view', x: 'cut', z: 'full', ',': 'warp−', '.': 'warp+', Tab: 'map', Esc: 'pause', '1': 'radar', '2': 'hail', '3': 'vent', e: 'board', '`': 'Band', n: 'node', m: 'run', o: 'out', '-': 'sit', '\\': 'limit', '/': 'match' },
	earth: { w: 'thrust', s: 'retro', a: 'strafe', d: 'strafe', q: 'yaw L', e: 'yaw R/use', ' ': 'climb', Shift: 'descend', l: 'land', j: 'jump', c: 'mode', v: 'view', h: 'assist', r: 'takeoff', i: 'hide', ',': 'warp−', '.': 'warp+', '[': 'time−', ']': 'time+', Tab: 'map', Esc: 'pause', g: 'auto/out', o: 'out', y: 'lift dn', '`': 'Band', '↑': 'pitch', '↓': 'pitch', '←': 'roll', '→': 'roll' },
	other: { w: 'move', a: 'move', s: 'move', d: 'move', e: 'use', Enter: 'use', Shift: 'run', ' ': 'jump', Tab: 'map', Esc: 'back', '`': 'Band', '↑': 'look', '↓': 'look', '←': 'look', '→': 'look' },
};
const ROWS: [string, number][][] = [
	[['Esc', 1.2], ['F3', 1], ['F5', 1], ['F6', 1], ['F7', 1]],
	[['`', 1], ['1', 1], ['2', 1], ['3', 1], ['4', 1], ['5', 1], ['6', 1], ['7', 1], ['8', 1], ['9', 1], ['0', 1], ['-', 1], ['=', 1], ['⌫', 1.8]],
	[['Tab', 1.5], ['q', 1], ['w', 1], ['e', 1], ['r', 1], ['t', 1], ['y', 1], ['u', 1], ['i', 1], ['o', 1], ['p', 1], ['[', 1], [']', 1], ['\\', 1.3]],
	[['Caps', 1.8], ['a', 1], ['s', 1], ['d', 1], ['f', 1], ['g', 1], ['h', 1], ['j', 1], ['k', 1], ['l', 1], [';', 1], ["'", 1], ['Enter', 2.2]],
	[['Shift', 2.3], ['z', 1], ['x', 1], ['c', 1], ['v', 1], ['b', 1], ['n', 1], ['m', 1], [',', 1], ['.', 1], ['/', 1], ['Shift', 2.7]],
	[['Ctrl', 1.4], ['Alt', 1.2], [' ', 6.4], ['←', 1], ['↓', 1], ['↑', 1], ['→', 1]],
];

function KeyboardSvg({ caps }: { caps: Record<string, string> }) {
	const U = 31, G = 3; const out: React.ReactNode[] = []; let y = 4;
	ROWS.forEach((row, ri) => {
		let x = 4;
		row.forEach(([k, w], i) => {
			const cap = caps[k] ?? caps[k.toLowerCase()] ?? (k === 'Shift' && caps.Shift ? caps.Shift : ''), on = !!cap, wpx = w * U + (w - 1) * G;
			out.push(<g key={`${ri}-${i}`}>
				<rect x={x} y={y} width={wpx} height={U} rx="4" fill={on ? 'rgba(40,130,170,.85)' : 'rgba(14,34,50,.9)'} stroke={on ? '#8be9ff' : 'rgba(110,220,255,.3)'} strokeWidth={on ? 1.4 : 1} />
				<text x={x + wpx / 2} y={y + (on ? 12 : 19)} textAnchor="middle" fontSize={k.length > 2 ? 8 : 11} fill={on ? '#fff' : '#7fa8bb'} fontWeight={on ? 800 : 400}>{k === ' ' ? 'Space' : k.length === 1 ? k.toUpperCase() : k}</text>
				{on && <text x={x + wpx / 2} y={y + 24} textAnchor="middle" fontSize="7.5" fill="#d6f4ff">{cap}</text>}
			</g>);
			x += wpx + G;
		});
		y += U + G + (ri === 0 ? 6 : 0);
	});
	return <svg viewBox={`0 0 ${15 * (U + G) + 8} ${y + 4}`} width="100%" role="img" aria-label="Keyboard layout" style={{ display: 'block' }}>{out}</svg>;
}

export default function ControlsCard({ mode = 'other' }: { mode?: Mode }) {
	const pad = usePadStatus();
	const [wide, setWide] = useState(true), [, bump] = useState(0), [on, setOn] = useState(true);
	useEffect(() => { const f = () => setWide(window.innerWidth >= 1120); f(); window.addEventListener('resize', f); setOn(rumble.rumbleOn()); return () => window.removeEventListener('resize', f); }, []);
	if (!wide) return null;
	return (
		<Box w="min(560px, 44vw)" maxH="85vh" overflowY="auto" p={3} borderRadius={14} onClick={(e) => e.stopPropagation()} data-testid="controls-card"
			style={{ background: 'linear-gradient(160deg, rgba(8,28,44,.94), rgba(4,14,26,.96))', border: '1px solid rgba(110,220,255,.45)', boxShadow: '0 0 30px rgba(60,190,255,.3)', color: '#d6f4ff' }}>
			<Text fontWeight={800} fontSize="sm" mb={1}>{pad ? `Controller · ${pad.label}` : 'Keyboard'} <span style={{ opacity: .6, fontWeight: 400 }}>· {mode === 'space' ? 'in space' : mode === 'earth' ? 'flying on Earth' : 'on foot and in menus'}</span></Text>
			{pad ? <>
				<PadSvg labels={PAD[mode]} />
				<Text fontSize="xs" opacity={0.85} mt={1}>{L1_LAYER[mode]}</Text>
				<Text fontSize="xs" mt={1}><b>In any menu:</b> D-pad moves · ✕ select · ○ back · right stick scrolls · L1+Options Band · L1+Share Menu</Text>
				{mode === 'space' && <Text fontSize="xs" mt={1} color="#ffd27a">To shoot: D-pad up targets the nearest ship; with the lock cannon aim until it says LOCK, then ✕. R3 (press the right stick) switches to free-aim guns.</Text>}
				<Box mt={2} display="flex" gap={2} alignItems="center">
					<Button size="xs" className="holo-btn" onClick={() => { rumble.test(); }} data-testid="rumble-test">Test vibration</Button>
					<label style={{ fontSize: 12 }}><input type="checkbox" checked={on} onChange={(e) => { rumble.setRumbleOn(e.target.checked); setOn(e.target.checked); bump((n) => n + 1); }} /> Vibration</label>
					<Text fontSize="xs" opacity={0.7}>{rumble.rumbleSupported() ? 'This pad can vibrate.' : 'The browser reports no vibration motor for this pad (a wired USB or Bluetooth DualShock normally has one).'}</Text>
				</Box>
			</> : <>
				<KeyboardSvg caps={KEYS[mode]} />
				<Text fontSize="xs" opacity={0.85} mt={1}>{mode === 'space' ? 'Lit keys do something right now. To shoot: T targets the nearest ship, aim at it until it says LOCK, then F (] fires the free-aim guns).' : mode === 'earth' ? 'Lit keys do something right now. Y rides the lift down to the Vault when you are landed on your home pad.' : 'Lit keys do something here. ` opens the Band, Esc goes back.'}</Text>
				<Text fontSize="xs" opacity={0.6} mt={1}>Connect a controller (press any button) and this card turns into the controller layout.</Text>
			</>}
		</Box>
	);
}
