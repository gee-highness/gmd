// People tab: talk to the cast. Every line comes from the script system and every choice is written to the save's memory.
'use client';
import { voiceUrl } from '@/lib/fly/npc/voiceplay';
import React, { useState } from 'react';
import { Box, Button, Flex, Text } from '@chakra-ui/react';
import type { Save } from '@/lib/fly/game/career';
import { CAST } from '@/lib/fly/npc/cast';
import { ALL_NODES, byId } from '@/lib/fly/npc/scripts';
import { choicesOf, choose, pick, say, topicsFor, type Ctx, type Node } from '@/lib/fly/npc/script';
import { newMemory, relOf, reputationLine, tierOf } from '@/lib/fly/npc/memory';
import { crewIds } from '@/lib/fly/npc/ctx';
import { regulars } from '@/lib/fly/npc/dockside';
import { loadSettings } from '@/lib/fly/settings';

const TOPIC_NAMES: Record<string, string> = { work: 'Work', advice: 'Advice', ships: 'Ships', insurance: 'Insurance', upgrade: 'Upgrades', paint: 'Paint', history: 'About me', personal: 'Personal', crew: 'Crew', rumour: 'Rumours' };
export default function People({ save, act }: { save: Save; act: (f: (g: Save) => string | null | void) => void }) {
  const [who, setWho] = useState(CAST[0].id), [node, setNode] = useState<Node | null>(null), [seed, setSeed] = useState(1);
  const mem = save.memory ?? newMemory(), c: Ctx = { day: Math.floor(save.day), wanted: Math.min(5, Math.floor(save.wanted.heat / 20)), credits: save.credits, tier: 0, crew: (save.crew ?? []).length, aboard: false, paragon: 0, renegade: 0, hour: 12, extra: { crewmate: crewIds(save).includes(who) ? 1 : 0 } };
  const npc = CAST.find((n) => n.id === who)!, rel = relOf(mem, who);
  const audioRef = React.useRef<HTMLAudioElement | null>(null);
  const speak = (n: Node | null, extra: string[] = []) => { if (!n) { setNode(null); return; } try { audioRef.current?.pause(); const a = new Audio(voiceUrl(n)); a.volume = 0.9; audioRef.current = a; a.play().catch(() => { /* no recorded voice yet: subtitles only */ }); } catch { /* no audio */ } act((g) => { const m = g.memory ?? newMemory(), r = say(n, m, c, extra); g.memory = r.memory; g.credits += r.deltas.credits; if (r.jobs.length) return `Job offered: ${r.jobs.join(', ')}`; }); setNode(n); setSeed((x) => x + 1); };
  const topic = (t: string) => speak(pick(ALL_NODES, who, t, mem, c, seed));
  const take = (i: number) => { if (!node) return; const r = choose(node, i, mem, c); act((g) => { g.memory = r.result.memory; g.credits += r.result.deltas.credits; if (r.result.jobs.length) return `Job offered: ${r.result.jobs.join(', ')}`; }); const next = r.next ? byId(r.next) ?? null : null; setNode(next); if (next) speak(next); };
  return (
    <Box>
      <Text fontWeight="bold">People · {reputationLine(mem)}</Text>
      <Flex wrap="wrap" gap={1} my={2}>{CAST.map((n) => (<Button key={n.id} size="xs" variant={n.id === who ? 'solid' : 'outline'} onClick={() => { setWho(n.id); setNode(null); }} data-testid={`talk-${n.id}`}>{n.name}</Button>))}</Flex>
      <Text fontSize="sm">{npc.name} · {npc.role} · {tierOf(rel)} · trust {rel.trust} · fondness {rel.fond}{rel.fear ? ` · fear ${rel.fear}` : ''}</Text>
      <Box p={3} my={2} borderWidth="1px" borderColor="cyan.300" borderRadius="md" minH="64px" data-testid="npc-line"><Text>{node ? node.text.replace(/\{(\w+)\}/g, (_, k) => (k === 'callsign' ? save.callsign || 'pilot' : '')) : 'Say hello.'}</Text></Box>
      {node && choicesOf(node, mem, c).map((ch, i) => (<Button key={i} size="sm" mr={2} mb={1} className="holo-btn" onClick={() => take(i)}>{ch.label}</Button>))}
      <Flex wrap="wrap" gap={1} mt={1}>
        <Button size="xs" className="holo-btn" onClick={() => topic('greet')} data-testid="talk-greet">Greet</Button>
        {topicsFor(ALL_NODES, who, mem, c).map((t) => (<Button key={t} size="xs" variant="outline" onClick={() => topic(t)}>{TOPIC_NAMES[t] ?? t}</Button>))}
        <Button size="xs" variant="ghost" onClick={() => topic('bye')}>Goodbye</Button>
      </Flex>
      <Text fontWeight="bold" mt={4}>On the dock</Text>
      {(() => { const hub = loadSettings().homeHub || 'hub-mbabane', seen = save.visits?.[hub] ?? save.done; return regulars(hub, seen).map((r) => <Box key={r.role} p={2} mt={1} borderWidth="1px" borderColor="whiteAlpha.300" borderRadius="md" data-testid="regular"><Text fontSize="sm" fontWeight={700}>{r.name}</Text><Text fontSize="sm">{r.line}</Text></Box>); })()}
    </Box>
  );
}
