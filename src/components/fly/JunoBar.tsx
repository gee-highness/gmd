'use client';
// Wren in flight: one line at a time (Enter accepts, Backspace dismisses), typed orders (F2), the first-flight lesson,
// the relaxed switch, a photo (F9) and the "that felt wrong" report (F8). She flies by pressing the same keys you would,
// so any key of yours takes straight over.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Box, Button, Flex, Text } from '@chakra-ui/react';
import JunoMenu, { buildTree, type Job as JobPick, type JunoOrder, type Pick, type Recall } from './JunoMenu';
import * as mind from '@/lib/fly/wrist/junoMind';
import { hush, junoSay } from '@/lib/fly/wrist/junoVoice';
import { LESSON, lessonAt, offerFor, type CoAct, type CoState, type Level } from '@/lib/fly/wrist/copilot';
import { logLine, markSeen, nextTour, seen, siteNear } from '@/lib/fly/game/tours';
import { saveFelt, type Moment } from '@/lib/fly/game/rewind';
import { isRelaxed, setRelaxed } from '@/lib/fly/game/ease';
import { siteById } from '@/lib/fly/worlds/sites';
import { destinationById } from '@/lib/fly/sim/quantum';

export interface JunoState extends Omit<CoState, 'idle'> { lat: number; lon: number; radius: number; /** the sun is above the horizon here */ day: boolean }
const PREFS = 'fly.juno.v1';
const FLIGHT = ['w', 'a', 's', 'd', 'q', 'e', ' ', 'Shift', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'l', 'j', 'g', 'x', 'z'];
const read = (): { level: Level; lesson: number } => { try { const v = JSON.parse(localStorage.getItem(PREFS) ?? '{}'); return { level: v.level ?? 'guide', lesson: v.lesson ?? 0 }; } catch { return { level: 'guide', lesson: 0 }; } };
const key = (type: 'keydown' | 'keyup', k: string) => window.dispatchEvent(new KeyboardEvent(type, { key: k, code: k === ' ' ? 'Space' : k, bubbles: true }));

export default function JunoBar({ scene, state, onJump, onOrder, moments, top = '56px' }: { scene: 'earth' | 'space'; state: JunoState | null; onJump: (dest: string) => void; /** orders only the flight can carry out; returns what she says */ onOrder?: (o: JunoOrder) => string; moments?: () => Moment<unknown>[]; top?: string }) {
	const working = useRef<mind.Job | null>(null);
	const [prefs, setPrefs] = useState(read), [said, setSaid] = useState<{ text: string; act: CoAct | null } | null>(null), [menu, setMenu] = useState<'' | 'all' | 'Something felt wrong'>(''), [relaxed, setEase] = useState(false);
	const dismissed = useRef(new Set<string>()), held = useRef(new Set<string>()), busyKeys = useRef(0), shownAt = useRef({ id: '', at: 0 }), touched = useRef(Date.now()), wasDay = useRef(true), urged = useRef(false);
	const live = useRef<JunoState | null>(state); live.current = state;
	useEffect(() => { setEase(isRelaxed()); }, []);
	const save = useCallback((n: { level: Level; lesson: number }) => { setPrefs(n); try { localStorage.setItem(PREFS, JSON.stringify(n)); } catch { /* skip */ } }, []);
	const say = useCallback((t: string, act: CoAct | null = null, ms = 9000) => { window.clearTimeout(busyKeys.current); setSaid({ text: t, act }); busyKeys.current = window.setTimeout(() => setSaid(null), ms); }, []);

	/* while she has the controls, the flight keeps an eye out ahead for her (sim/avoid) */
	const hands = () => window.dispatchEvent(new CustomEvent('fly:junoflying', { detail: held.current.size > 0 || !!working.current }));
	const release = useCallback(() => { held.current.forEach((k) => key('keyup', k)); held.current.clear(); hands(); }, []);
	const hold = (k: string, ms: number) => { held.current.add(k); hands(); key('keydown', k); if (ms) window.setTimeout(() => { if (held.current.delete(k)) { key('keyup', k); hands(); } }, ms); };
	const tap = (k: string) => { key('keydown', k); key('keyup', k); };

	const run = useCallback((a: CoAct) => {
		const s = live.current; setSaid(null);
		if (a.type === 'level') { save({ ...read(), level: a.level }); say(a.level === 'silent' ? 'I will stay quiet. F2 to talk.' : a.level === 'warn' ? 'Warnings only.' : 'I will guide you.'); return; }
		if (a.type === 'relaxed') { setRelaxed(a.on); setEase(a.on); say(a.on ? 'Relaxed: no damage, no attacks, and a crash puts you back.' : 'Realistic: damage, heat and hard landings count.'); return; }
		if (a.type === 'log') { say(logLine(seen(localStorage))); return; }
		if (a.type === 'help') { say('I can lift us off, take us to orbit, land, slow down, or jump anywhere. I can bring your ship to you and fire on enemies. Choose from my menu.', null, 14_000); return; }
		if (a.type === 'tour') { const t = nextTour(seen(localStorage)); if (t) say(t.line, { type: 'jump', dest: t.id }, 20_000); else say('You have seen everything on my list.'); return; }
		if (!s) { say('Get in the seat first.'); return; }
		if (a.type === 'where') { say(`${s.body}, ${s.agl < 10_000 ? `${Math.round(s.agl)} m` : `${Math.round(s.agl / 1000)} km`} up, ${s.speed < 1000 ? `${Math.round(s.speed)} m/s` : `${(s.speed / 1000).toFixed(2)} km/s`}${s.inOrbit ? ', in orbit' : ''}.`); return; }
		if (a.type === 'map') { tap('Tab'); return; }
		if (a.type === 'jump') { release(); say('Course set. Jumping.'); onJump(a.dest); return; }
		if (a.type === 'stop') { release(); tap('s'); say('You have the ship.'); return; }
		if (a.type === 'land') { release(); tap('l'); say('Landing. Any flight key takes over.'); return; }
		if (a.type === 'slow') { release(); if (s.agl < 200_000 && !s.landed) tap('l'); else hold('s', 4000); say('Slowing us down.'); return; }
		if (a.type === 'liftoff') { release(); if (onOrder) say(onOrder({ do: 'climb' })); else { hold(' ', 3500); say('Lifting off.'); } return; }
		/* orbit: over Earth she holds the climb; on other worlds the drive takes us straight up to it */
		release();
		if (scene === 'space') { onJump(`orbit:${s.body}`); return; }
		if (s.landed) hold(' ', 3000);
		window.setTimeout(() => { hold('w', 0); hold('ArrowUp', 2500); }, s.landed ? 3000 : 0);
		say('Holding the climb. Any flight key takes over.');
	}, [save, say, release, onJump, onOrder, scene]);

	/* ── memory: kept on this computer, so she knows where you have been, what you like and what she was told ── */
	const [known, setKnown] = useState(() => (typeof window === 'undefined' ? mind.fresh() : mind.load(localStorage)));
	const knownRef = useRef(known);
	const keep = useCallback((m: mind.Mind) => { knownRef.current = m; setKnown(m); mind.save(localStorage, m); }, []);
	useEffect(() => {
		const m = mind.load(localStorage), hello = window.setTimeout(() => { if (m.last) say(mind.greeting(m), null, 10_000); }, 3000);
		keep({ ...m, sessions: m.sessions + 1 });
		return () => window.clearTimeout(hello);
	}, [keep, say]);
	const bodyNow = state?.body, landedNow = state?.landed;
	useEffect(() => { const s = live.current; if (s) keep(mind.noticed(knownRef.current, s)); }, [bodyNow, landedNow, keep]);

	/* ── jobs she sees through: watched a few times a second, each step starting when the last is done ── */
	const begin = useCallback((steps: mind.Step[]) => { working.current = mind.startJob(steps); say(steps[0]!.say); run(steps[0]!.act); say(steps[0]!.say); }, [say, run]);
	useEffect(() => {
		const tick = window.setInterval(() => {
			const s = live.current, j = working.current; if (!j || !s) return;
			const r = mind.advance(j, s); working.current = r.job; hands();
			if (r.step) { run(r.step.act); say(r.step.say); } else if (r.end) say(r.end === 'finished' ? 'Done.' : 'That is taking too long. I have stopped: you have the ship.');
		}, 500);
		return () => window.clearInterval(tick);
	}, [run, say]);
	const doJob = (j: JobPick) => {
		if (j.kind === 'stop') { working.current = null; run({ type: 'stop' }); return; }
		if (j.kind === 'ready') { const out = (['refuel', 'repair', 'rearm'] as const).map((d) => onOrder?.({ do: d })); say(out.includes('Get in the seat first.') ? 'Get in the seat first.' : 'Fuel, repairs and racks: seen to.'); return; }
		if (!live.current) { say('Get in the seat first.'); return; }
		if (j.kind === 'safety') { onOrder?.({ do: 'key', key: '=', reply: '' }); begin(live.current.landed ? [{ say: 'We are on the ground and safe.', act: { type: 'stop' }, done: () => true }] : mind.jobSafety); return; }
		if (j.kind === 'explore') { const t = nextTour(seen(localStorage)), dest = t?.id; if (!dest) { say('You have seen everything on my list.'); return; } const to = destinationById(dest); if (!to) { say('I cannot plot that one.'); return; } begin(mind.jobGoAndLand(dest, to.body, to.name)); return; }
		if (j.kind === 'land' || j.kind === 'trip') begin(j.kind === 'land' ? mind.jobGoAndLand(j.dest, j.body, j.name) : mind.jobTour(j.dest, j.body));
	};
	const remember = (what: Recall) => {
		const s = live.current, m = knownRef.current;
		if (what === 'recall') { say(mind.recall(m), null, 14_000); return; }
		if (what === 'forget') { keep(mind.forget(m)); say('Forgotten. We start again.'); return; }
		if (what === 'again') { const last = [...m.asked].reverse().find((a) => !(a.pick as { memory?: Recall }).memory); if (last) pick(last.pick as Pick, last.label); else say('You have not asked me for anything yet.'); return; }
		if (what === 'back') { if (m.before) run({ type: 'jump', dest: `orbit:${m.before}` }); else say('We have not come from anywhere yet.'); return; }
		if (!s) { say('Get in the seat first.'); return; }
		const id = siteNear(s.body, s.lat, s.lon, s.radius), name = id ? siteById(id)!.name : s.body;
		keep(mind.mark(m, { name, dest: id ?? `orbit:${s.body}` })); say(`I will remember ${name}.`);
	};

	/* the flight reports what she has done (target destroyed, ship arrived); the Band asks her to open her menu */
	useEffect(() => {
		const told = (e: Event) => say((e as CustomEvent<{ text: string }>).detail.text), open = () => setMenu('all');
		window.addEventListener('fly:junosay', told); window.addEventListener('fly:junomenu', open);
		return () => { window.removeEventListener('fly:junosay', told); window.removeEventListener('fly:junomenu', open); };
	}, [say]);

	const offer = state ? offerFor({ ...state, idle: (Date.now() - touched.current) / 1000 }, prefs.level, dismissed.current) : null;
	const teaching = prefs.level === 'guide' && prefs.lesson < LESSON.length ? LESSON[prefs.lesson]! : null;
	const warn = offer && (offer.id === 'sink' || offer.id === 'fuel' || offer.id === 'hull') ? offer : null;
	if (offer && shownAt.current.id !== offer.id) shownAt.current = { id: offer.id, at: Date.now() };
	const stale = !!offer && !warn && Date.now() - shownAt.current.at > 12_000; // goes quiet if ignored
	const shown = said ? { id: 'said', text: said.text, act: said.act } : warn ? { id: warn.id, text: warn.line, act: warn.act }
		: teaching && state && !state.busy ? { id: 'lesson', text: teaching.say, act: teaching.act } : offer && !stale && !teaching ? { id: offer.id, text: offer.line, act: offer.act } : null;
	const shownRef = useRef(shown); shownRef.current = shown;

	/* what is worth noticing as the flight goes on */
	useEffect(() => {
		if (!state) return;
		if (state.inOrbit) release();
		if (prefs.lesson < LESSON.length) { const n = lessonAt(prefs.lesson, { ...state, idle: 0 }); if (n !== prefs.lesson) { save({ ...prefs, lesson: n }); if (n === LESSON.length) say('That was a whole flight: up, across and down. It is all yours now.'); } }
		if (state.landed || (!state.busy && state.agl < 50_000)) { const id = siteNear(state.body, state.lat, state.lon, state.radius); if (id && markSeen(id, localStorage)) say(`${siteById(id)!.name}. I have added it to your log.`); }
		if (state.inOrbit && state.day && !wasDay.current && prefs.level === 'guide') say('Sunrise.', null, 6000);
		wasDay.current = state.day;
		if (offer?.urgent && !urged.current && offer.act) { urged.current = true; run(offer.act); }
		if (!offer?.urgent) urged.current = false;
	});

	useEffect(() => {
		const down = (e: KeyboardEvent) => {
			if (!e.isTrusted) return;
			const t = e.target as HTMLElement | null; if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
			const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
			if (FLIGHT.includes(k)) { touched.current = Date.now(); release(); if (working.current) { working.current = null; say('You have the ship.'); } }
			if (k === 'F2') { e.preventDefault(); setMenu((m) => (m ? '' : 'all')); }
			else if (k === 'F8') { e.preventDefault(); setMenu('Something felt wrong'); }
			else if (k === 'F9') { e.preventDefault(); requestAnimationFrame(() => { const c = [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0]; c?.toBlob((b) => { if (!b) return; const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `fly-${Date.now()}.png`; a.click(); window.setTimeout(() => URL.revokeObjectURL(a.href), 5000); say('Photo saved.', null, 4000); }); }); }
			else if (k === 'Enter' && !e.repeat && shownRef.current?.act) { e.preventDefault(); e.stopPropagation(); run(shownRef.current.act); }
			else if (k === 'Backspace' && shownRef.current) { dismissed.current.add(shownRef.current.id); setSaid(null); if (shownRef.current.id === 'lesson') save({ ...read(), lesson: LESSON.length }); }
		};
		window.addEventListener('keydown', down, true);
		return () => { window.removeEventListener('keydown', down, true); release(); };
	}, [run, say, save, release]);

	/* she says aloud whatever is newly on show: once per line, not again as its figures change */
	const spokenKey = shown ? (shown.id === 'said' ? `said:${shown.text}` : shown.id) : '';
	useEffect(() => { if (spokenKey && shownRef.current) void junoSay(shownRef.current.text); }, [spokenKey]);
	useEffect(() => () => hush(), []);

	const pick = (p: Pick, label: string) => {
		if (!('felt' in p)) keep(mind.asked(knownRef.current, label.replace(/: (on|off)$/, ''), p));
		if ('job' in p) doJob(p.job);
		else if ('memory' in p) remember(p.memory);
		else if ('act' in p) { working.current = null; run(p.act); }
		else if ('order' in p) { const o = p.order; if (o.do === 'standing') keep({ ...knownRef.current, standing: { ...knownRef.current.standing, [o.name]: o.on } }); say(onOrder ? onOrder(o) : 'Get in the seat first.'); }
		else { const n = saveFelt({ when: new Date().toISOString(), note: p.felt, scene, moments: moments?.() ?? [] }, localStorage); say(n ? 'Noted and saved on this computer, with the last 30 seconds.' : 'I could not save that: storage is blocked.'); }
	};

	return (<Box position="fixed" top={top} left="50%" transform="translateX(-50%)" zIndex={25} maxW="min(620px, 94vw)" data-testid="juno-bar">
		<Flex direction="column" align="center" gap={2}>
			<Flex gap={2} justify="center" align="center">
				{shown && <Box className="holo" px={3} py={1} borderRadius="full" fontSize="sm" role="status" data-testid="juno-line">{shown.text}{shown.act && <Text as="span" opacity={0.7}> · Enter</Text>}</Box>}
				<Button size="xs" className="holo-btn" onClick={() => setMenu((m) => (m ? '' : 'all'))} aria-label="Wren's menu (F2)" aria-expanded={!!menu} data-testid="juno-ask">Wren F2</Button>
				{relaxed && <Text fontSize="xs" opacity={0.7}>relaxed</Text>}
			</Flex>
			{menu && <JunoMenu key={menu} tree={buildTree(known, state ? { ...state } : null)} start={menu === 'all' ? undefined : menu} onPick={pick} onClose={() => setMenu('')} />}
		</Flex>
	</Box>);
}
