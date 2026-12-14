'use client';
import { useEffect, useState } from 'react';
import { Box, Button, Text } from '@chakra-ui/react';
import { TUTORIAL, nextStep, progress, type Step } from '@/lib/fly/menu/help';
import { loadSettings } from '@/lib/fly/menu/settings';
const KEY = 'fly.tutorial.v1';
const TEXT: Record<Step, string> = { throttle: 'Press W or S to work the throttle.', steer: 'Steer with the arrow keys or A and D.', map: 'Press Tab to open the map.', land: 'Land the ship: slow down, level up, touch down gently.', band: 'Press the backquote key to open your Band.' };
const KEYS: Record<string, Step> = { w: 'throttle', s: 'throttle', ArrowUp: 'steer', ArrowDown: 'steer', ArrowLeft: 'steer', ArrowRight: 'steer', a: 'steer', d: 'steer', Tab: 'map', '`': 'band' };
const read = (): { done: Step[]; off: boolean } => { try { const v = JSON.parse(localStorage.getItem(KEY) ?? 'null'); if (v && Array.isArray(v.done)) return { done: v.done.filter((x: string) => (TUTORIAL as readonly string[]).includes(x)), off: !!v.off }; } catch { /* none */ } return { done: [], off: false }; };
/** On-screen tutorial prompts: one step at a time, ticked by the real key presses, hidden when hints are off or the pilot dismisses it. */
export default function TutorialOverlay({ landed }: { landed?: boolean }) {
	const [st, setSt] = useState<{ done: Step[]; off: boolean } | null>(null), [hints, setHints] = useState(true);
	useEffect(() => { setSt(read()); try { setHints(loadSettings(localStorage).gameplay.hints); } catch { /* default on */ } }, []);
	const save = (n: { done: Step[]; off: boolean }) => { setSt(n); try { localStorage.setItem(KEY, JSON.stringify(n)); } catch { /* skip */ } };
	useEffect(() => { if (!st) return; const k = (e: KeyboardEvent) => { const t = e.target as HTMLElement | null; if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return; const s = KEYS[e.key]; if (s && nextStep(st.done) === s) save({ ...st, done: [...st.done, s] }); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [st]);
	useEffect(() => { if (st && landed && nextStep(st.done) === 'land') save({ ...st, done: [...st.done, 'land'] }); }, [landed, st]);
	if (!st || st.off || !hints) return null; const step = nextStep(st.done); if (!step) return null;
	return (<Box position="fixed" bottom="64px" left="50%" zIndex={30} px={4} py={2} textAlign="center" role="status" data-testid="tutorial" style={{ transform: 'translateX(-50%)', background: 'rgba(8,28,44,.92)', border: '1px solid rgba(110,220,255,.45)', borderRadius: 12, color: '#d6f4ff', maxWidth: 'calc(100vw - 24px)' }}>
		<Text fontSize="xs" opacity={0.7}>Tutorial {progress(st.done)}%</Text><Text fontSize="sm" fontWeight={700}>{TEXT[step]}</Text>
		<Button size="xs" mt={1} variant="ghost" onClick={() => save({ ...st, off: true })} data-testid="tutorial-off">Hide tutorial</Button>
	</Box>);
}
