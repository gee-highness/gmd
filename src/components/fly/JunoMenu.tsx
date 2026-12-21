// src/components/fly/JunoMenu.tsx - everything you can ask Wren to do, as a menu of categories and sub-categories: no typing.
// F2 (or the Wren button) opens it; click, use the number keys, the arrows and Enter, or a gamepad. Backspace goes back a step, Escape closes.
'use client';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Box, Button, Flex, Text } from '@chakra-ui/react';
import type { CoAct } from '@/lib/fly/wrist/copilot';
import { BODIES } from '@/lib/fly/worlds/bodies';
import { DESTINATIONS } from '@/lib/fly/sim/quantum';
import { habits, suggest, type Mind, type Now, type Standing } from '@/lib/fly/wrist/junoMind';

/** orders only the flight itself can carry out; `key` presses the same key you would */
export type JunoOrder =
	| { do: 'key'; key: string; reply: string; shift?: boolean }
	| { do: 'summon' | 'attack' | 'cease' | 'repair' | 'refuel' | 'engage' | 'disengage' | 'routeFly' | 'routeClear' | 'rewind' | 'tower' | 'hangar' | 'hall' | 'mineOn' | 'mineOff' | 'crate' | 'sellOre' | 'payFine' | 'rearm' | 'status' | 'station' | 'weather' | 'climb' | 'circularise' | 'dock' | 'scoop' | 'target' | 'camera' | 'autoaim' }
	| { do: 'course' | 'routeAdd'; dest: string }
	| { do: 'standing'; name: keyof Standing; on: boolean };
/** jobs she sees through, and what she does with her memory */
export type Job = { kind: 'safety' | 'ready' | 'explore' | 'stop' } | { kind: 'land' | 'trip'; dest: string; body: string; name: string };
export type Recall = 'remember' | 'recall' | 'forget' | 'again' | 'back';
export type Pick = { act: CoAct } | { order: JunoOrder } | { job: Job } | { memory: Recall } | { felt: string };
export interface Node { label: string; pick?: Pick; items?: Node[] | (() => Node[]) }

const act = (label: string, a: CoAct): Node => ({ label, pick: { act: a } });
const order = (label: string, o: JunoOrder): Node => ({ label, pick: { order: o } });
const press = (label: string, key: string, reply: string, shift = false): Node => ({ label, pick: { order: { do: 'key', key, reply, shift } } });
const group = (label: string, items: Node[] | (() => Node[])): Node => ({ label, items });

/** every world, then what to do about each place on it */
const places = (make: (d: { id: string; kind: string }) => Pick): Node[] => BODIES.map((b) => group(b.name, () => DESTINATIONS.filter((d) => d.body === b.id).map((d) => ({ label: d.kind === 'orbit' ? 'Its orbit' : d.name, pick: make(d) }))));
const courseId = (id: string) => (id.startsWith('orbit:') ? `body:${id.slice(6)}` : `site:${id}`);

export const TREE: Node = group('Wren', [
	group('Flying', [
		group('Take off and landing', [
			act('Lift off', { type: 'liftoff' }), act('Take us to orbit', { type: 'orbit' }), act('Land for me', { type: 'land' }), act('Slow down', { type: 'slow' }),
			act('I have control', { type: 'stop' }), press('Hover assist on or off', 'h', 'Hover assist switched.'),
		]),
		group('Point the ship', [
			press('Forward along the path', 't', 'Holding prograde.'), press('Backwards along the path', 'r', 'Holding retrograde.'), press('Away from the world', 'y', 'Holding radial.'),
			press('At the target', 'u', 'Nose on the target.'), press('Free the nose', 'c', 'Attitude free.'), order('Circularise the orbit', { do: 'circularise' }), order('Dock with the station', { do: 'dock' }),
		]),
		group('Speed', [
			press('Full throttle', 'z', 'Full throttle.'), press('Engines off', 'x', 'Engines off.'), press('Match the target’s speed', '/', 'Matching velocity.'),
			press('Speed limiter on or off', '\\', 'Speed limiter switched.'), press('Drive mode: cruise or manoeuvre', 'b', 'Changing drive mode.'),
		]),
		group('Time', [press('Faster time', '.', 'Time speeding up.'), press('Slower time', ',', 'Time slowing down.'), press('Six hours later', '}', 'Six hours on.'), press('Six hours earlier', '{', 'Six hours back.')]),
	]),
	group('Navigation', [
		group('Jump to', () => places((d) => ({ act: { type: 'jump', dest: d.id } }))),
		group('Set a course to', () => places((d) => ({ order: { do: 'course', dest: courseId(d.id) } }))),
		group('Autopilot and route', [
			order('Engage the autopilot', { do: 'engage' }), order('Cancel the autopilot', { do: 'disengage' }), order('Fly the route', { do: 'routeFly' }), order('Clear the route', { do: 'routeClear' }),
			group('Add to the route', () => places((d) => ({ order: { do: 'routeAdd', dest: courseId(d.id) } }))),
			press('Rendezvous help', '9', 'Rendezvous aid changed.'), press('Quantum jump menu', 'j', 'Opening the jump menu.'),
		]),
		group('Maps', [act('Open the map', { type: 'map' }), press('Minimap on or off', 'm', 'Minimap switched.'), order('Nearest station', { do: 'station' })]),
	]),
	group('Ship', [
		order('Bring my ship to me', { do: 'summon' }),
		group('Getting about', [press('Step outside', 'o', 'Opening the hatch.'), press('Stand up, or sit down', '-', 'On your feet, or back in your seat.'), press('Seat view or outside view', 'v', 'Changing view.'), press('Ship lights on or off', 'k', 'Ship lights switched.')]),
		group('Power and systems', [
			press('Power to engines', 'F5', 'Power to engines.'), press('Power to systems', 'F6', 'Power to systems.'), press('Power to shields', 'F7', 'Power to shields.'),
			press('Vent the cabin', '3', 'Venting.'), press('Secure or release cargo', '[', 'Cargo clamps switched.'),
		]),
		group('Service', [order('Refuel', { do: 'refuel' }), order('Repair', { do: 'repair' }), order('Rearm', { do: 'rearm' }), order('Ship status', { do: 'status' })]),
	]),
	group('Combat', [
		order('Attack the nearest enemy', { do: 'attack' }), order('Cease fire', { do: 'cease' }),
		order('Target the nearest ship', { do: 'target' }), order('Change camera (relaxed, fixed, seat)', { do: 'camera' }), order('Auto-aim on or off', { do: 'autoaim' }), press('Fire the cannon once', 'f', 'Firing.'), press('Launch a missile', ']', 'Missile.'),
		press('Drop decoys', '=', 'Decoys out.'), press('Radar ping', '1', 'Pinging.'), press('Hail the nearest ship', '2', 'Hailing.'),
	]),
	group('Science and work', [
		group('Science', [press('Scan this world', '4', 'Launching a probe.'), press('Run experiments and keep them', '5', 'Recording.'), press('Run experiments and send them', '6', 'Transmitting.')]),
		group('Industry', [order('Fuel scoop on or off', { do: 'scoop' }), press('Salvage what is near', '0', 'Reaching out.'), order('Start the mining drill', { do: 'mineOn' }), order('Stop the mining drill', { do: 'mineOff' }), order('Load a crate', { do: 'crate' }), order('Sell ore', { do: 'sellOre' })]),
		group('Port', [order('Call the tower', { do: 'tower' }), order('Into the hangar', { do: 'hangar' }), order('Walk into the station', { do: 'hall' }), order('Pay the fine', { do: 'payFine' })]),
	]),
	group('Tell me', [
		act('Where am I?', { type: 'where' }), order('What is the weather?', { do: 'weather' }), order('Ship status', { do: 'status' }), order('Nearest station', { do: 'station' }),
		act('What have I seen?', { type: 'log' }), act('Show me something', { type: 'tour' }), act('What can you do?', { type: 'help' }),
	]),
	group('Settings and comfort', [
		group('How you help', [act('Guide me', { type: 'level', level: 'guide' }), act('Warnings only', { type: 'level', level: 'warn' }), act('Be quiet', { type: 'level', level: 'silent' })]),
		group('Difficulty', [act('Relaxed flying', { type: 'relaxed', on: true }), act('Realistic flying', { type: 'relaxed', on: false })]),
		group('Camera and screen', [press('Photo mode', 'p', 'Photo mode.'), press('Show the controls', '?', 'Controls on screen.'), press('Pause', 'Escape', 'Pausing.')]),
		order('Go back ten seconds', { do: 'rewind' }),
	]),
	group('Something felt wrong', ['The controls', 'The camera', 'The ground', 'It stuttered', 'Something else'].map((x) => ({ label: x, pick: { felt: x } }))),
]);

const childrenOf = (n: Node): Node[] => (typeof n.items === 'function' ? n.items() : n.items ?? []);
const job = (label: string, j: Job): Node => ({ label, pick: { job: j } });
const memory = (label: string, m: Recall): Node => ({ label, pick: { memory: m } });
const placesFor = (kind: 'land' | 'trip') => BODIES.map((b) => group(b.name, () => DESTINATIONS.filter((d) => d.body === b.id && (kind === 'trip' || d.kind !== 'orbit')).map((d) => ({ label: d.kind === 'orbit' ? 'Its orbit' : d.name, pick: { job: { kind, dest: d.id, body: b.id, name: d.kind === 'orbit' ? b.name : d.name } } as Pick }))));
/** a named entry anywhere in the fixed menu */
const find = (label: string, n: Node): Node | undefined => (n.label === label ? n : Array.isArray(n.items) ? n.items.map((c) => find(label, c)).find(Boolean) : undefined);

/** The whole menu as it stands now: what would help this moment comes first, then jobs, standing orders, memory and every command. */
export function buildTree(mind: Mind, now: Now | null): Node {
	const jobs = group('Automations', [
		job('Get me out of danger', { kind: 'safety' }), job('Get the ship ready', { kind: 'ready' }),
		group('Fly there and land', placesFor('land')), group('Lift off and go to', placesFor('trip')),
		job('Take me somewhere new and land', { kind: 'explore' }), job('Stop the job', { kind: 'stop' }),
	]);
	const toggle = (label: string, name: keyof Standing) => order(`${label}: ${mind.standing[name] ? 'on' : 'off'}`, { do: 'standing', name, on: !mind.standing[name] });
	const standing = group('Standing orders', [toggle('Defend me', 'defend'), toggle('Decoys on incoming missiles', 'decoys'), toggle('Keep the ship maintained', 'maintain')]);
	const remembered = group('Memory', [
		memory('Remember this place', 'remember'), group('Go to a remembered place', mind.marks.map((p) => act(p.name, { type: 'jump', dest: p.dest }))),
		memory('Take me back', 'back'), memory('Do that again', 'again'), memory('What do you remember?', 'recall'), memory('Forget what you know', 'forget'),
	]);
	const known = (label: string) => [jobs, standing, remembered, TREE].map((n) => find(label, n)).find(Boolean);
	const often = habits(mind, 8).filter((h) => !(h.pick as { order?: { do: string } }).order || (h.pick as { order: { do: string } }).order.do !== 'standing').slice(0, 5).map((h) => ({ label: h.label, pick: h.pick as Pick }));
	const now_ = suggest(now, mind).map(known).filter((n): n is Node => !!n);
	return group('Wren', [group('Suggested now', now_), ...(often.length ? [group('What you ask most', often)] : []), jobs, standing, remembered, ...childrenOf(TREE)]);
}
const PAGE = 9;

export default function JunoMenu({ tree = TREE, start, onPick, onClose }: { tree?: Node; /** a top-level category to open on */ start?: string; onPick: (p: Pick, label: string) => void; onClose: () => void }) {
	const [path, setPath] = useState<Node[]>(() => { const s = start ? childrenOf(tree).find((n) => n.label === start) : undefined; return s ? [tree, s] : [tree]; });
	const [at, setAt] = useState(0), [page, setPage] = useState(0);
	const here = path[path.length - 1]!, items = useMemo(() => childrenOf(here), [here]);
	const pages = Math.max(1, Math.ceil(items.length / PAGE)), shown = items.slice(page * PAGE, page * PAGE + PAGE);
	const to = (p: Node[]) => { setPath(p); setAt(0); setPage(0); };
	const back = () => { if (path.length > 1) to(path.slice(0, -1)); else onClose(); };
	const choose = (n: Node | undefined) => { if (!n) return; if (n.items) to([...path, n]); else if (n.pick) { onClose(); onPick(n.pick, n.label); } };
	const turn = (d: number) => { setPage((p) => (p + d + pages) % pages); setAt(0); };
	const live = useRef({ at, shown, pages, choose, back, turn }); live.current = { at, shown, pages, choose, back, turn };
	useEffect(() => {
		const key = (e: KeyboardEvent) => {
			if (!e.isTrusted) return; /* the key presses she sends herself are for the ship */
			const s = live.current, n = Number(e.key);
			const mine = (n >= 1 && n <= PAGE) || ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', 'Backspace', 'Escape'].includes(e.key);
			if (!mine) return; /* flight keys still fly the ship */
			e.preventDefault(); e.stopImmediatePropagation();
			if (e.type !== 'keydown') return;
			if (n >= 1 && n <= PAGE) s.choose(s.shown[n - 1]);
			else if (e.key === 'ArrowDown') setAt((s.at + 1) % Math.max(1, s.shown.length));
			else if (e.key === 'ArrowUp') setAt((s.at + s.shown.length - 1) % Math.max(1, s.shown.length));
			else if (e.key === 'ArrowRight') s.turn(1);
			else if (e.key === 'ArrowLeft') s.turn(-1);
			else if (e.key === 'Enter') s.choose(s.shown[s.at]);
			else s.back();
		};
		window.addEventListener('keydown', key, true); window.addEventListener('keyup', key, true);
		return () => { window.removeEventListener('keydown', key, true); window.removeEventListener('keyup', key, true); };
	}, []);

	return (
		<Box className="holo" p={3} borderRadius="lg" w="min(320px, 92vw)" maxH="62vh" overflowY="auto" role="menu" aria-label={here.label} data-testid="juno-menu" data-padnav="1">
			<Flex justify="space-between" align="center" mb={2} gap={2}>
				<Text fontWeight={800} className="holo-text" fontSize="sm">{path.map((n) => n.label).join(' › ')}</Text>
				<Flex gap={1}>
					{path.length > 1 && <Button size="xs" className="holo-btn" onClick={back} data-testid="juno-back">Back</Button>}
					<Button size="xs" className="holo-btn" onClick={onClose} aria-label="Close Wren's menu">✕</Button>
				</Flex>
			</Flex>
			{path.length === 1 && <Flex wrap="wrap" gap={1} mb={2} data-testid="juno-quick">
				{['Bring my ship to me', 'Attack the nearest enemy', 'Lift off', 'Land for me', 'Take us to orbit', 'Open the map'].map((l) => <Button key={l} size="sm" flex="1 0 45%" className="holo-btn" onClick={() => choose(find(l, TREE))}>{l.replace('the nearest enemy', 'enemy').replace(' to me', '')}</Button>)}
			</Flex>}
			{shown.map((n, i) => (
				<Button key={n.label} size="sm" w="100%" mb={1} justifyContent="flex-start" className="holo-btn" role="menuitem" variant={i === at ? 'solid' : 'outline'} onMouseEnter={() => setAt(i)} onClick={() => choose(n)}>
					<Text as="span" opacity={0.6} mr={2}>{i + 1}</Text>{n.label}{n.items ? ' ›' : ''}
				</Button>
			))}
			{pages > 1 && <Flex justify="space-between" align="center" mt={1}>
				<Button size="xs" className="holo-btn" onClick={() => turn(-1)} aria-label="Previous page">◀</Button>
				<Text fontSize="xs" opacity={0.7}>{page + 1} of {pages}</Text>
				<Button size="xs" className="holo-btn" onClick={() => turn(1)} aria-label="Next page">▶</Button>
			</Flex>}
		</Box>
	);
}
