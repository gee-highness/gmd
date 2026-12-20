'use client';
// The quantum map: press J, pick a place, go. Type to filter; Enter takes the first match.
import React, { useState } from 'react';
import { Box, Button, Flex, Input, Text } from '@chakra-ui/react';
import { DESTINATIONS, bodyName } from '@/lib/fly/sim/quantum';

export default function QuantumMenu({ onJump, onClose }: { onJump: (id: string) => void; onClose: () => void }) {
  const [q, setQ] = useState('');
  const found = DESTINATIONS.filter((d) => `${d.name} ${d.body}`.toLowerCase().includes(q.trim().toLowerCase()));
  const bodies = Array.from(new Set(found.map((d) => d.body)));
  return (
    <Box position="fixed" top="50%" left="50%" zIndex={20} style={{ transform: 'translate(-50%,-50%)' }} w="min(92vw, 560px)" maxH="76vh" overflowY="auto" bg="rgba(5,12,24,0.94)" border="1px solid rgba(110,235,255,0.45)" borderRadius="10px" p={3} color="white" data-testid="quantum-menu">
      <Flex justify="space-between" align="center" mb={2}><Text fontWeight={800} letterSpacing="0.12em">QUANTUM JUMP</Text><Button size="xs" variant="ghost" color="whiteAlpha.800" onClick={onClose}>Close (Esc)</Button></Flex>
      <Input size="sm" autoFocus placeholder="Where to? Mars, Tycho, Canaveral…" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') onClose(); if (e.key === 'Enter' && found[0]) onJump(found[0].id); }} data-testid="quantum-search" />
      {bodies.map((b) => (
        <Box key={b} mt={2}>
          <Text fontSize="xs" opacity={0.6}>{bodyName(b)}</Text>
          <Flex wrap="wrap" gap={1}>{found.filter((d) => d.body === b).map((d) => <Button key={d.id} size="xs" variant="outline" color="white" borderColor="rgba(110,235,255,0.35)" _hover={{ bg: 'rgba(110,235,255,0.18)' }} onClick={() => onJump(d.id)} data-testid={`jump-${d.id}`}>{d.kind === 'orbit' ? 'Orbit' : d.name}</Button>)}</Flex>
        </Box>
      ))}
      {!found.length && <Text mt={3} fontSize="sm">Nowhere by that name.</Text>}
    </Box>
  );
}
