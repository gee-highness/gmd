'use client';
import { useMemo, useState } from 'react';
import { Box, Button, Text } from '@chakra-ui/react';
import { settle } from '@/lib/fly/game/arrival';
import { loadGame, saveGame, logEvent } from '@/lib/fly/game/store';
import { shipById } from '@/lib/fly/game/fleet';
import { DIFFICULTY } from '@/lib/fly/menu/newgame';
import { loadSettings } from '@/lib/fly/menu/settings';
/** Crash result: insurance payout and rescue fee through the pure rules, applied once when the pilot restarts. */
export default function CrashPanel({ cause, onRestart, onRewind }: { cause: string; onRestart: () => void; onRewind?: () => void }) {
	const g = useMemo(() => loadGame(), []);
	const ins = useMemo(() => { try { return DIFFICULTY[loadSettings(localStorage).gameplay.difficulty as keyof typeof DIFFICULTY]?.insurance ?? 0.6; } catch { return 0.6; } }, []);
	const ship = shipById(g.hangar.selected), r = useMemo(() => settle({ verdict: 'crash', contractPay: 0, fuelUsedPct: 100, hullPct: 0, shipValue: ship?.price ?? 0, insurance: ins, credits: g.credits, insured: true }), [g, ship, ins]);
	const [done, setDone] = useState(false);
	const go = () => { if (!done) { setDone(true); try { const s = loadGame(); s.credits = r.credits; saveGame(s); logEvent('insurance', `${cause}`, r.payout - r.rescueFee); } catch { /* keep going */ } } onRestart(); };
	return (<Box textAlign="center" data-testid="crash-panel">
		<Text className="holo-text" fontSize="lg" fontWeight={800}>{cause}</Text>
		{r.lines.map((l) => <Text key={l} fontSize="sm">{l}</Text>)}
		<Text fontSize="sm">Balance {g.credits} → {r.credits} cr</Text>
		<Button size="sm" mt={2} className="holo-btn" onClick={go} data-testid="crash-restart">Claim and restart in orbit</Button>
		{onRewind && <Button size="sm" mt={2} ml={2} variant="ghost" onClick={onRewind} data-testid="crash-rewind">Go back 10 seconds, no cost</Button>}
	</Box>);
}
