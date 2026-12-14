'use client';
import { useMemo, useState } from 'react';
import { Box, Button, Text } from '@chakra-ui/react';
import { settle } from '@/lib/fly/game/arrival';
import { loadGame, saveGame } from '@/lib/fly/game/store';
import { shipById } from '@/lib/fly/game/fleet';
/** Shown after the landing sequence: settles the active contracts through the pure rules and lets the pilot collect. */
export default function ArrivalPanel({ onDone }: { onDone: () => void }) {
	const g = useMemo(() => loadGame(), []);
	const pay = g.active.reduce((s, m) => s + (m.payout || 0), 0), ship = shipById(g.hangar.selected);
	const r = useMemo(() => settle({ verdict: 'ok', contractPay: pay, fuelUsedPct: 60, hullPct: 100, shipValue: ship?.price ?? 0, insurance: 0.6, credits: g.credits, insured: true }), [g, pay, ship]);
	const [done, setDone] = useState(false);
	const collect = () => { if (done) return; const s = loadGame(); const n = s.active.length; s.credits = r.credits; s.earned += r.pay + r.bonus; s.done += n; s.active = []; saveGame(s); setDone(true); onDone(); };
	return (<Box position="fixed" inset={0} zIndex={55} display="flex" alignItems="center" justifyContent="center" bg="rgba(0,0,0,.5)" data-testid="arrival">
		<Box role="dialog" aria-label="Arrival" p={5} w="min(360px, calc(100vw - 20px))" style={{ background: 'linear-gradient(160deg, rgba(8,28,44,.95), rgba(4,14,26,.97))', border: '1px solid rgba(110,220,255,.45)', borderRadius: 14, color: '#d6f4ff' }}>
			<Text fontWeight={800} fontSize="lg" color="#ffd27a">Landed safely</Text>
			<Text fontSize="sm" mt={1}>{g.active.length ? `${g.active.length} contract${g.active.length > 1 ? 's' : ''} delivered.` : 'No active contracts. Nothing to collect.'}</Text>
			{r.lines.map((l) => <Text key={l} fontSize="sm">{l}</Text>)}
			<Text fontSize="sm" mt={1}>Pay {r.pay} cr · Balance {g.credits} → {r.credits} cr</Text>
			<Button className="holo-btn" size="sm" mt={3} onClick={collect} data-testid="arrival-collect">{g.active.length ? 'Collect pay' : 'Continue'}</Button>
		</Box>
	</Box>);
}
