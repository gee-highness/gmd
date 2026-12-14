'use client';
import { useEffect, useState } from 'react';
import { Box, Button, Flex, Text } from '@chakra-ui/react';
import { add, free, remove, sortBy, used, type Hold } from '@/lib/fly/game/cargoui';
const KEY = 'fly.hold.v1';
const GOODS = [{ id: 'ice', name: 'Water ice', tons: 1 }, { id: 'ore', name: 'Ore', tons: 3 }, { id: 'parts', name: 'Spare parts', tons: 0.5 }];
const load = (): Hold => { try { const h = JSON.parse(localStorage.getItem(KEY) ?? 'null'); if (h && Array.isArray(h.items) && Number.isFinite(h.capacity)) return h; } catch { /* none */ } return { capacity: 20, items: [] }; };
/** Band app: the ship's hold. Capacity, stacks, add and remove through the pure rules. */
export default function CargoApp() {
	const [h, setH] = useState<Hold>({ capacity: 20, items: [] }), [sort, setSort] = useState<'name' | 'tons'>('name');
	useEffect(() => { setH(load()); }, []);
	const save = (n: Hold) => { setH(n); try { localStorage.setItem(KEY, JSON.stringify(n)); } catch { /* skip */ } };
	return (<Box fontSize="xs" data-testid="cargo-app">
		<Text fontWeight={700}>Hold {used(h).toFixed(1)} / {h.capacity} t · free {free(h).toFixed(1)} t</Text>
		<Box h="6px" bg="whiteAlpha.200" borderRadius={3} my={1}><Box h="100%" borderRadius={3} bg="cyan.300" w={`${Math.min(100, (used(h) / h.capacity) * 100)}%`} /></Box>
		<Flex gap={1} wrap="wrap" mb={2}>{GOODS.map((g) => <Button key={g.id} size="xs" className="holo-btn" onClick={() => save(add(h, { ...g, qty: 1 }).hold)}>+ {g.name}</Button>)}<Button size="xs" className="holo-btn" onClick={() => setSort(sort === 'name' ? 'tons' : 'name')}>Sort: {sort}</Button></Flex>
		{sortBy(h, sort).map((i) => <Flex key={i.id} justify="space-between" align="center"><Text>{i.name} ×{i.qty} · {(i.tons * i.qty).toFixed(1)} t</Text><Button size="xs" className="holo-btn" aria-label={`Remove one ${i.name}`} onClick={() => save(remove(h, i.id, 1).hold)}>−</Button></Flex>)}
		{!h.items.length && <Text opacity={0.6}>Hold is empty.</Text>}
	</Box>);
}
