// src/components/fly/Terminal.tsx
'use client';

import { ENTRIES, entryById, knowledgeOf, newCodex, progress as codexProgress } from '@/lib/fly/game/codex';
import { TECH, canUnlock, newScience, offers, unlock } from '@/lib/fly/game/science';
import React, { useMemo, useState } from 'react';
import { Box, Button, Flex, Heading, Input, Tab, TabList, TabPanel, TabPanels, Tabs, Text } from '@chakra-ui/react';
import { CITIES } from '@/lib/fly/earth/future/cities';
import { distanceKm, hubById } from '@/lib/fly/earth/hubs';
import { FLEET, careerTier, shipById } from '@/lib/fly/game/fleet';
import { COMMODITIES } from '@/lib/fly/game/economy';
import { acceptMission, abandonMission, cheat, marketOf, ships, tierOf, trade, type Save } from '@/lib/fly/game/career';
import { boardFor, loadGame, saveGame } from '@/lib/fly/game/store';
import { buyPrice, sellPrice } from '@/lib/fly/game/economy';
import { prettyPlace, ratePerMinute } from '@/lib/fly/game/missions';
import { FACTIONS, repTier, stars } from '@/lib/fly/game/factions';
import { CLASS_NEEDS, qualifies, rosterById } from '@/lib/fly/ships/roster';
import { exportSave, importSave } from '@/lib/fly/game/savefile';
import WorldsPanel from './WorldsPanel';
import { fire, hire, hireCost, loyaltyMission, LOYAL_AT, perks, pool, ROLE_OF, seats, SKILL_OF, wageOf } from '@/lib/fly/game/crew';
import { npcById } from '@/lib/fly/npc/cast';
import People from './People';
import HudEditor from './HudEditor';
import CareerPanel from './CareerPanel';
import { evaluate, newCareer } from '@/lib/fly/game/progress';
import { newMemory, remember } from '@/lib/fly/npc/memory';
import { REALITY } from '@/lib/fly/game/reality';
import { useBreakpointValue } from '@chakra-ui/react';
import { Empty, TabIcon } from './FlyIcons';
import { VAULT, buyVault, vaultTier } from '@/lib/fly/game/vault';
import { loadSettings } from '@/lib/fly/settings';
import ShipThumb from './ShipThumb';

const cr = (n: number) => Math.round(n).toLocaleString() + ' cr';
const dockOf = () => { const h = hubById(loadSettings().homeHub); const c = h ? [...CITIES].sort((a, b) => distanceKm(h.lat, h.lon, a.lat, a.lon) - distanceKm(h.lat, h.lon, b.lat, b.lon))[0] : CITIES.find((x) => x.name === 'Zürich')!; return `${c.id}-dock`; };

/** The Vault terminal: fleet (select / buy / sell / refuel), job board, market, status and the cheats console. Only the selected ship is ever loaded. */
const TAB_NAMES = ['Fleet', 'Jobs', 'Market', 'Worlds', 'Science', 'Codex', 'Crew', 'People', 'HUD', 'Career', 'Status', 'Console'];
export default function Terminal({ onBack, onFly, onFlyTo, onYard, initialTab }: { initialTab?: string; onYard?: () => void; onBack: () => void; onFly: (placeId: string) => void; onFlyTo?: (siteId: string) => void }) {
  const [s, setS] = useState<Save>(() => loadGame());
  const [dock] = useState(dockOf);
  const [msg, setMsg] = useState('');
  const [line, setLine] = useState('');
  const act = (f: (g: Save) => string | null | void) => { const g = structuredClone(s); let m: string | null | void; try { m = f(g); } catch (e) { m = (e as Error).message; } setMsg(m ?? ''); saveGame(g); setS(g); };
  const jobs = useMemo(() => boardFor(dock, s.day), [dock, s.day]);
  const market = marketOf(structuredClone(s), dock);
  const here = CITIES.find((c) => `${c.id}-dock` === dock);

  const rail = useBreakpointValue<'horizontal' | 'vertical'>({ base: 'horizontal', md: 'vertical' });
  return (
    <Flex position="fixed" inset={0} zIndex={20} direction="column" bg="radial-gradient(ellipse at 50% 0%, rgba(6,40,60,0.92), rgba(2,6,14,0.97))" p={{ base: 2, md: 4 }} overflowY="auto" data-padnav="1" data-testid="terminal">
      <Flex align="center" gap={3} mb={2} wrap="wrap" pr="48px">
        <Button size="sm" variant="ghost" onClick={onBack}>← Back</Button>
        <Button size="sm" variant="outline" onClick={() => { const blob = new Blob([exportSave(loadGame())], { type: 'application/json' }), a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'umoya-save.json'; a.click(); URL.revokeObjectURL(a.href); }} data-testid="export-save">Export save</Button>
        <Button size="sm" variant="outline" as="label" cursor="pointer">Import save<input type="file" accept="application/json" hidden data-testid="import-save" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; const r = importSave(await f.text()); if (r.save) { saveGame(r.save); setS(r.save); setMsg('Save imported'); } else setMsg(r.error ?? 'Could not import'); e.target.value = ''; }} /></Button>
        {onYard && <Button size="sm" colorScheme="cyan" variant="outline" onClick={onYard} data-testid="open-yard">Ship yard (3D)</Button>}
        <Heading className="holo-text" size="sm">2185 · Vault terminal · {here?.name ?? dock}</Heading>
        <Text fontSize="sm" ml="auto" data-testid="credits-balance">{cr(s.credits)} · tier {tierOf(s)}{s.sandbox ? ' · SANDBOX' : ''}</Text>
        <Button className="holo-btn" size="sm" onClick={() => onFly(dock)} data-testid="terminal-fly">Launch from {here?.name} Dock</Button>
      </Flex>
      {msg && <Text fontSize="sm" color="orange.200" mb={2} role="status">{msg}</Text>}
      <Tabs orientation={rail ?? 'horizontal'} className="holo" variant="enclosed" size="sm" isLazy p={2} borderRadius="lg" defaultIndex={Math.max(0, TAB_NAMES.indexOf(initialTab ?? ''))}>
        <Box className="holo-corners" aria-hidden="true" />
        <TabList flexShrink={0} flexWrap={rail === 'vertical' ? 'nowrap' : 'wrap'} data-testid="terminal-rail">{['Fleet', 'Jobs', 'Market', 'Worlds', 'Science', 'Codex', 'Crew', 'People', 'HUD', 'Career', 'Status', 'Console'].map((n) => <Tab key={n} justifyContent="flex-start"><TabIcon name={n} />{n}</Tab>)}</TabList>
        <TabPanels minW={0}>
          <TabPanel>
            {FLEET.map((f) => { const own = s.hangar.owned.includes(f.id); return (
              <Flex key={f.id} p={2} mb={1} gap={2} align="center" wrap="wrap" borderWidth="1px" borderColor={s.hangar.selected === f.id ? 'blue.300' : 'whiteAlpha.200'} borderRadius="md">
                <ShipThumb id={f.id} name={f.name} />
                <Box flex="1" minW="220px"><Text fontWeight="bold">{f.name} <Text as="span" fontSize="xs" color="content.muted">· {f.class} · {f.cargoT} t · {f.fuel}{f.model === 'planned' ? ' · model planned (flies as a Kestrel)' : ''}</Text></Text><Text fontSize="xs" color="content.muted">{f.blurb}</Text></Box>
                {own ? <>
                  <Button className="holo-btn" size="xs" isDisabled={s.hangar.selected === f.id} onClick={() => act((g) => { ships.select(g, f.id); })}>{s.hangar.selected === f.id ? 'Selected' : 'Select'}</Button>
                  {s.hangar.selected === f.id && <Button className="holo-btn" size="xs" onClick={() => act((g) => ships.refuel(g))}>Refuel</Button>}
                  <Button className="holo-btn" size="xs" onClick={() => act((g) => ships.sell(g, f.id))}>Sell {cr(f.price * 0.6)}</Button>
                </> : <Button className="holo-btn" size="xs" onClick={() => act((g) => ships.buy(g, f.id))}>Buy {cr(f.price)}{careerTier(s.earned) < f.tier ? ` (tier ${f.tier})` : ''}</Button>}
              </Flex>); })}
          </TabPanel>
          <TabPanel>
            {s.active.length > 0 && <Box mb={3}><Text fontWeight="bold" mb={1}>Active ({s.active.length}/3)</Text>{s.active.map((m) => <Flex key={m.id} gap={2} mb={1} align="center"><Text fontSize="sm" flex="1">{m.title} → {prettyPlace(m.to)} · {cr(m.payout)}</Text><Button className="holo-btn" size="xs" onClick={() => act((g) => abandonMission(g, m.id))}>Abandon</Button></Flex>)}</Box>}
            <Text fontWeight="bold" mb={1}>Board · day {Math.floor(s.day)}</Text>
            {jobs.map((m) => <Flex key={m.id} gap={2} mb={1} align="center" wrap="wrap"><Text fontSize="sm" flex="1" minW="240px">{m.title} · {m.class}{m.legal ? '' : ' · ILLEGAL'}{(() => { const r = rosterById(s.hangar.selected), n = CLASS_NEEDS[m.class]; const miss = r && n ? qualifies(r, n) : []; return miss.length ? <Text as="span" color="orange.300" data-testid={`unfit-${m.id}`}> · ship unfit ({miss[0]})</Text> : null; })()} · {Math.round(m.distanceKm).toLocaleString()} km · {m.minutes} min · fuel {m.fuelUnits} · {cr(m.payout)} ({Math.round(ratePerMinute(m))}/min)</Text><Button className="holo-btn" size="xs" isDisabled={s.active.some((a) => a.id === m.id)} onClick={() => act((g) => acceptMission(g, m))}>Accept</Button></Flex>)}
          </TabPanel>
          <TabPanel>
            <Text fontSize="xs" color="content.muted" mb={2}>Cargo you carry: {Object.entries(s.cargo).filter(([, q]) => q > 0).map(([k, q]) => `${k} ${q}`).join(', ') || 'none'}</Text>
            {COMMODITIES.filter((c) => c.id in market.stock).map((c) => <Flex key={c.id} gap={2} align="center" mb={1}><Text fontSize="sm" flex="1">{c.name}{c.legality !== 'legal' ? ` (${c.legality})` : ''} · stock {Math.round(market.stock[c.id])} · buy {Math.round(buyPrice(market, c.id))} / sell {Math.round(sellPrice(market, c.id))}</Text><Button className="holo-btn" size="xs" onClick={() => act((g) => { trade.buy(g, dock, c.id, 10); })}>Buy 10</Button><Button className="holo-btn" size="xs" onClick={() => act((g) => { trade.sell(g, dock, c.id, 10); })}>Sell 10</Button></Flex>)}
          </TabPanel>
          <TabPanel><WorldsPanel day={s.day} onFlyTo={onFlyTo} /></TabPanel>
          <TabPanel data-testid="science-tab">
            {(() => { const sc = s.science ?? newScience(), offered = offers(s.day, sc.unlocked), mine = s.contracts ?? []; return (<>
              <Text fontWeight="bold">Science points: {sc.points.toFixed(1)} · press 5 (recover) or 6 (transmit) in flight to run experiments</Text>
              <Heading size="xs" mt={2} mb={1}>Tech tree</Heading>
              {TECH.map((t) => (<Flex key={t.id} p={2} mb={1} gap={2} align="center" borderWidth="1px" borderColor={sc.unlocked.includes(t.id) ? 'green.300' : 'whiteAlpha.200'} borderRadius="md">
                <Box flex="1"><Text fontWeight="bold">{t.name} <Text as="span" fontSize="xs" color="content.muted">· {t.cost} sci{t.requires.length ? ` · needs ${t.requires.join(', ')}` : ''}</Text></Text><Text fontSize="xs" color="content.muted">{[...t.ships.map((x) => `ship ${x}`), ...t.perks].join(' · ')}</Text></Box>
                {sc.unlocked.includes(t.id) ? <Text fontSize="xs" color="green.300">Unlocked</Text> : <Button className="holo-btn" size="xs" isDisabled={!canUnlock(sc, t.id)} onClick={() => act((g) => { g.science ??= newScience(); return unlock(g.science, t.id) ? `Unlocked ${t.name}` : 'Not enough science or prerequisite missing'; })}>Unlock</Button>}
              </Flex>))}
              <Heading size="xs" mt={3} mb={1}>Contracts</Heading>
              {offered.filter((c) => !mine.some((m) => m.id === c.id) && !(s.doneContracts ?? []).includes(c.id)).map((c) => (<Flex key={c.id} p={2} mb={1} gap={2} align="center" borderWidth="1px" borderColor="whiteAlpha.200" borderRadius="md">
                <Box flex="1"><Text fontWeight="bold">{c.title}</Text><Text fontSize="xs" color="content.muted">{cr(c.credits)} · {c.science} science · rep +{c.rep}</Text></Box>
                <Button className="holo-btn" size="xs" onClick={() => act((g) => { g.contracts = [...(g.contracts ?? []), c.kind === 'salvage' ? { ...c, base: g.salvage?.total ?? 0 } : c]; return `Accepted: ${c.title}`; })}>Accept</Button></Flex>))}
              {mine.length > 0 && <Heading size="xs" mt={2} mb={1}>Active</Heading>}
              {mine.map((c) => (<Flex key={c.id} p={2} mb={1} gap={2} align="center" borderWidth="1px" borderColor="blue.300" borderRadius="md"><Text flex="1" fontSize="sm">{c.title} · {cr(c.credits)}</Text><Button size="xs" variant="ghost" onClick={() => act((g) => { g.contracts = (g.contracts ?? []).filter((x) => x.id !== c.id); })}>Drop</Button></Flex>))}
            </>); })()}
          </TabPanel>
          <TabPanel data-testid="codex-tab">
            {(() => { const cx = s.codex ?? newCodex(), pr = codexProgress(cx); return (<>
              <Text fontWeight="bold">Codex · {pr.known}/{pr.total} known. Knowledge is the reward: visit, land, scan and fly to fill it.</Text>
              {ENTRIES.filter((e) => knowledgeOf(cx, e.id) !== 'unknown').map((e) => { const k = knowledgeOf(cx, e.id); return (
                <Box key={e.id} p={2} mt={1} borderWidth="1px" borderColor={k === 'known' ? 'green.300' : 'yellow.300'} borderRadius="md" opacity={k === 'known' ? 1 : 0.85}>
                  <Text fontWeight="bold">{k === 'known' ? e.title : '??? ' + e.title.replace(/[A-Za-z]/g, (c, i) => (i < 2 ? c : '·'))}</Text>
                  <Text fontSize="sm" color={k === 'known' ? undefined : 'yellow.200'}>{k === 'known' ? e.text : `Rumor: ${e.clue}`}</Text>
                  {k === 'known' && e.links.length > 0 && <Text fontSize="xs" color="content.muted">Leads to: {e.links.map((l) => entryById(l)?.title ?? l).join(' · ')}</Text>}
                </Box>); })}
              <Text fontWeight="bold" mt={4}>Reality vs fiction</Text>
              {REALITY.map((c) => <Text key={c.topic} fontSize="sm" mt={1} data-testid="reality-row"><Text as="span" fontWeight={700} color={c.grade === 'real' ? 'green.300' : c.grade === 'plausible' ? 'yellow.300' : 'purple.200'}>{c.grade}</Text> · {c.topic}. <Text as="span" color="content.muted">{c.note}</Text></Text>)}
            </>); })()}
          </TabPanel>
          <TabPanel data-testid="crew-tab">
            {(() => { const crew = s.crew ?? [], free = seats(s.hangar.selected), pf = perks(crew); return (<>
              <Text fontWeight="bold">Crew · {crew.length}/{free} seats on your ship. Skills help in flight; loyalty unlocks a personal mission.</Text>
              <Text fontSize="xs" color="content.muted">Perks: scan ×{pf.scanMul.toFixed(2)} · salvage ×{pf.salvageMul.toFixed(2)} · hull repair {(pf.repairPerS * 0.2).toFixed(2)}%/s · wages {cr(crew.reduce((a, m) => a + wageOf(m), 0))}/landing</Text>
              {crew.map((m) => { const n = npcById(m.id), lm = loyaltyMission(m), has = (s.contracts ?? []).some((c) => c.id === `loyal:${m.id}`); return (
                <Box key={m.id} p={2} mt={1} borderWidth="1px" borderColor={m.loyalty >= 100 ? 'green.300' : 'cyan.300'} borderRadius="md">
                  <Flex gap={2} align="center" wrap="wrap"><Text fontWeight="bold" flex="1">{n?.name} · {m.role} · skill {m.skill}/5</Text><Text fontSize="sm">loyalty {m.loyalty}/100{m.unpaid ? ' · UNPAID' : ''}</Text>
                    {lm && !has && <Button size="xs" className="holo-btn" onClick={() => act((g) => { g.contracts = [...(g.contracts ?? []), lm]; return `Accepted: ${lm.title}`; })}>Loyalty mission</Button>}
                    <Button size="xs" variant="ghost" onClick={() => act((g) => { g.crew = fire(g.crew ?? [], m.id); })}>Dismiss</Button></Flex>
                  <Box h="4px" bg="whiteAlpha.200" borderRadius="full" mt={1}><Box h="4px" w={`${m.loyalty}%`} bg="cyan.300" borderRadius="full" /></Box>
                  <Text fontSize="xs" color="content.muted">{n?.line}{lm ? ` · ${lm.title}` : m.missionDone ? ' · devoted' : ` · mission at ${LOYAL_AT} loyalty`}</Text>
                </Box>); })}
              <Text fontWeight="bold" mt={3}>Available to hire</Text>
              {pool(crew).map((n) => (<Flex key={n.id} p={2} mt={1} gap={2} align="center" borderWidth="1px" borderColor="whiteAlpha.300" borderRadius="md"><Text flex="1" fontSize="sm">{n.name} · {ROLE_OF[n.id]} · skill {SKILL_OF[n.id]} · {cr(wageOf({ skill: SKILL_OF[n.id] }))}/landing</Text><Button size="xs" className="holo-btn" onClick={() => act((g) => { const r = hire(g.crew ?? [], g.credits, n.id, g.hangar.selected); if (r.error) return r.error; g.crew = r.crew; g.credits = r.credits; { const cr = (g.career ??= newCareer()); cr.stats.crewHired++; evaluate(cr, Math.floor(g.day)); } g.memory = remember(g.memory ?? newMemory(), { day: Math.floor(g.day), kind: 'crew_hired', who: n.id }, [n.id]); return `${n.name} joins your crew`; })} data-testid={`hire-${n.id}`}>Hire {cr(hireCost(SKILL_OF[n.id]))}</Button></Flex>))}
            </>); })()}
          </TabPanel>
          <TabPanel data-testid="people-tab"><People save={s} act={act} /></TabPanel>
          <TabPanel data-testid="hud-tab"><HudEditor save={s} act={act} /></TabPanel>
          <TabPanel><CareerPanel save={s} act={act} /></TabPanel>
          <TabPanel>
            <Flex gap={2} align="center" mb={3} wrap="wrap" data-testid="vault-tier"><Text flex="1">Vault: <b>{vaultTier(s.vaultTier ?? 0).name}</b> · {vaultTier(s.vaultTier ?? 0).slots} ship slots · more room brings more tool robots</Text>
              {VAULT[(s.vaultTier ?? 0) + 1] && <Button size="xs" className="holo-btn" onClick={() => act((g) => { const r = buyVault(g.credits, g.vaultTier ?? 0); if (r.error) return r.error; g.credits = r.credits; g.vaultTier = r.tier; return `Vault upgraded to ${vaultTier(r.tier).name}`; })}>Upgrade to {VAULT[(s.vaultTier ?? 0) + 1].name} · {cr(VAULT[(s.vaultTier ?? 0) + 1].price)}</Button>}</Flex>
            <Text mb={2}>Wanted: {stars(s.wanted)}★ · jobs done {s.done} · earned {cr(s.earned)} · ship {shipById(s.hangar.selected)?.name} fuel {Math.round(s.hangar.fuel[s.hangar.selected] ?? 0)}</Text>
            {FACTIONS.map((f) => <Text key={f.id} fontSize="sm">{f.name}: {s.rep[f.id]} ({repTier(s.rep[f.id])}) <Text as="span" fontSize="xs" color="content.muted">{f.blurb}</Text></Text>)}
          </TabPanel>
          <TabPanel>
            <Text fontSize="xs" color="content.muted" mb={2}>credits N · unlock all · fuel [off] · ammo · god · heat · wanted 0 · rep authority 100 · day +30 · paint free · station. Cheats count like normal play.</Text>
            <Flex gap={2}><Input size="sm" value={line} onChange={(e) => setLine(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { act((g) => cheat(g, line).message); setLine(''); } }} placeholder="command" data-testid="console-input" /><Button className="holo-btn" size="sm" onClick={() => { act((g) => cheat(g, line).message); setLine(''); }}>Run</Button></Flex>
          </TabPanel>
        </TabPanels>
      </Tabs>
    </Flex>
  );
}
