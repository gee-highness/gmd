'use client';
// Juno in flight: one line at a time (Enter accepts, Backspace dismisses), typed orders (F2), the first-flight lesson,
// the relaxed switch, a photo (F9) and the "that felt wrong" report (F8). She flies by pressing the same keys you would,
// so any key of yours takes straight over.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Box, Button, Flex, Input, Text } from '@chakra-ui/react';
import { LESSON, lessonAt, offerFor, parseCommand, type CoAct, type CoState, type Level } from '@/lib/fly/wrist/copilot';
import { logLine, markSeen, nextTour, seen, siteNear } from '@/lib/fly/game/tours';
import { saveFelt, type Moment } from '@/lib/fly/game/rewind';
import { isRelaxed, setRelaxed } from '@/lib/fly/game/ease';
import { siteById } from '@/lib/fly/worlds/sites';

export interface JunoState extends Omit<CoState, 'idle'> { lat: number; lon: number; radius: number; /** the sun is above the horizon here */ day: boolean }
const PREFS = 'fly.juno.v1';
const FLIGHT = ['w', 'a', 's', 'd', 'q', 'e', ' ', 'Shift', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'l', 'j', 'g', 'x', 'z'];
const read = (): { level: Level; lesson: number } => { try { const v = JSON.parse(localStorage.getItem(PREFS) ?? '{}'); return { level: v.level ?? 'guide', lesson: v.lesson ?? 0 }; } catch { return { level: 'guide', lesson: 0 }; } };
const key = (type: 'keydown' | 'keyup', k: string) => window.dispatchEvent(new KeyboardEvent(type, { key: k, code: k === ' ' ? 'Space' : k, bubbles: true }));

export default function JunoBar({ scene, state, onJump, moments, top = '56px' }: { scene: 'earth' | 'space'; state: JunoState | null; onJump: (dest: string) => void; moments?: () => Moment<unknown>[]; top?: string }) {
	const [prefs, setPrefs] = useState(read), [said, setSaid] = useState<{ text: string; act: CoAct | null } | null>(null), [typing, setTyping] = useState<'' | 'order' | 'felt'>(''), [text, setText] = useState(''), [relaxed, setEase] = useState(false);
	const dismissed = useRef(new Set<string>()), held = useRef(new Set<string>()), busyKeys = useRef(0), shownAt = useRef({ id: '', at: 0 }), touched = useRef(Date.now()), wasDay = useRef(true), urged = useRef(false);
	const live = useRef<JunoState | null>(state); live.current = state;
	useEffect(() => { setEase(isRelaxed()); }, []);
	const save = useCallback((n: { level: Level; lesson: number }) => { setPrefs(n); try { localStorage.setItem(PREFS, JSON.stringify(n)); } catch { /* skip */ } }, []);
	const say = useCallback((t: string, act: CoAct | null = null, ms = 9000) => { window.clearTimeout(busyKeys.current); setSaid({ text: t, act }); busyKeys.current = window.setTimeout(() => setSaid(null), ms); }, []);

	const release = useCallback(() => { held.current.forEach((k) => key('keyup', k)); held.current.clear(); }, []);
	const hold = (k: string, ms: number) => { held.current.add(k); key('keydown', k); if (ms) window.setTimeout(() => { if (held.current.delete(k)) key('keyup', k); }, ms); };
	const tap = (k: string) => { key('keydown', k); key('keyup', k); };

	const run = useCallback((a: CoAct) => {
		const s = live.current; setSaid(null);
		if (a.type === 'level') { save({ ...read(), level: a.level }); say(a.level === 'silent' ? 'I will stay quiet. F2 to talk.' : a.level === 'warn' ? 'Warnings only.' : 'I will guide you.'); return; }
		if (a.type === 'relaxed') { setRelaxed(a.on); setEase(a.on); say(a.on ? 'Relaxed: no damage, no attacks, and a crash puts you back.' : 'Realistic: damage, heat and hard landings count.'); return; }
		if (a.type === 'log') { say(logLine(seen(localStorage))); return; }
		if (a.type === 'help') { say('Try: take me to Mars · land · orbit · slow down · where am I · show me something · my log · relaxed · be quiet', null, 14_000); return; }
		if (a.type === 'tour') { const t = nextTour(seen(localStorage)); if (t) say(t.line, { type: 'jump', dest: t.id }, 20_000); else say('You have seen everything on my list.'); return; }
		if (!s) { say('Get in the seat first.'); return; }
		if (a.type === 'where') { say(`${s.body}, ${s.agl < 10_000 ? `${Math.round(s.agl)} m` : `${Math.round(s.agl / 1000)} km`} up, ${s.speed < 1000 ? `${Math.round(s.speed)} m/s` : `${(s.speed / 1000).toFixed(2)} km/s`}${s.inOrbit ? ', in orbit' : ''}.`); return; }
		if (a.type === 'map') { tap('Tab'); return; }
		if (a.type === 'jump') { release(); onJump(a.dest); return; }
		if (a.type === 'stop') { release(); tap('s'); say('You have the ship.'); return; }
		if (a.type === 'land') { release(); tap('l'); say('Landing. Any flight key takes over.'); return; }
		if (a.type === 'slow') { release(); if (s.agl < 200_000 && !s.landed) tap('l'); else hold('s', 4000); say('Slowing us down.'); return; }
		if (a.type === 'liftoff') { release(); hold(' ', 3500); say('Lifting off.'); return; }
		/* orbit: over Earth she holds the climb; on other worlds the drive takes us straight up to it */
		release();
		if (scene === 'space') { onJump(`orbit:${s.body}`); return; }
		if (s.landed) hold(' ', 3000);
		window.setTimeout(() => { hold('w', 0); hold('ArrowUp', 2500); }, s.landed ? 3000 : 0);
		say('Holding the climb. Any flight key takes over.');
	}, [save, say, release, onJump, scene]);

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
			if (FLIGHT.includes(k)) { touched.current = Date.now(); release(); }
			if (k === 'F2') { e.preventDefault(); setText(''); setTyping('order'); }
			else if (k === 'F8') { e.preventDefault(); setText(''); setTyping('felt'); }
			else if (k === 'F9') { e.preventDefault(); requestAnimationFrame(() => { const c = [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0]; c?.toBlob((b) => { if (!b) return; const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `fly-${Date.now()}.png`; a.click(); window.setTimeout(() => URL.revokeObjectURL(a.href), 5000); say('Photo saved.', null, 4000); }); }); }
			else if (k === 'Enter' && !e.repeat && shownRef.current?.act) { e.preventDefault(); e.stopPropagation(); run(shownRef.current.act); }
			else if (k === 'Backspace' && shownRef.current) { dismissed.current.add(shownRef.current.id); setSaid(null); if (shownRef.current.id === 'lesson') save({ ...read(), lesson: LESSON.length }); }
		};
		window.addEventListener('keydown', down, true);
		return () => { window.removeEventListener('keydown', down, true); release(); };
	}, [run, say, save, release]);

	const submit = () => {
		const t = text.trim(); setTyping('');
		if (typing === 'felt') { const n = saveFelt({ when: new Date().toISOString(), note: t, scene, moments: moments?.() ?? [] }, localStorage); say(n ? 'Noted and saved on this computer, with the last 30 seconds.' : 'I could not save that: storage is full.'); return; }
		if (!t) return;
		const a = parseCommand(t); if (a) run(a); else say(`I do not know "${t}". Ask me for help.`);
	};

	return (<Box position="fixed" top={top} left="50%" transform="translateX(-50%)" zIndex={25} maxW="min(620px, 94vw)" data-testid="juno-bar">
		{typing ? <Flex className="holo" px={3} py={1} gap={2} borderRadius="full" align="center">
			<Text fontSize="xs" whiteSpace="nowrap">{typing === 'felt' ? 'What felt wrong?' : 'Juno'}</Text>
			<Input size="sm" w="320px" autoFocus value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') submit(); if (e.key === 'Escape') setTyping(''); }} placeholder={typing === 'felt' ? 'Enter saves, Esc cancels' : 'take me to Mars'} aria-label={typing === 'felt' ? 'What felt wrong' : 'Order for Juno'} data-testid="juno-input" />
		</Flex> : <Flex gap={2} justify="center" align="center">
			{shown && <Box className="holo" px={3} py={1} borderRadius="full" fontSize="sm" role="status" data-testid="juno-line">{shown.text}{shown.act && <Text as="span" opacity={0.7}> · Enter</Text>}</Box>}
			<Button size="xs" className="holo-btn" onClick={() => { setText(''); setTyping('order'); }} aria-label="Talk to Juno (F2)" data-testid="juno-ask">Juno F2</Button>
			{relaxed && <Text fontSize="xs" opacity={0.7}>relaxed</Text>}
		</Flex>}
	</Box>);
}
