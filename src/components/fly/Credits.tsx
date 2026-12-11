// src/components/fly/Credits.tsx
'use client';

import React, { useState } from 'react';
import { Box, Button, Text } from '@chakra-ui/react';
import { CREDITS } from '@/lib/fly/credits';

/** Always-reachable data credits (ODbL and other licences require attribution to stay visible somewhere in the app). */
export default function Credits({ awake }: { awake: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button className="holo-btn" size="xs" position="fixed" zIndex={30} bottom="10px" left="10px" onClick={() => setOpen((o) => !o)} aria-expanded={open} data-testid="credits-button"
        opacity={awake || open ? 0.75 : 0} pointerEvents={awake || open ? 'auto' : 'none'} transition="opacity 0.4s" _hover={{ opacity: 1 }} _focusVisible={{ opacity: 1, pointerEvents: 'auto' }}>Credits</Button>
      {open && (
        <Box className="holo" position="fixed" zIndex={31} bottom="44px" left="10px" maxW="min(520px, calc(100vw - 20px))" p={3} borderRadius="md" data-testid="credits-panel">
          <Box className="holo-corners" aria-hidden="true" />
          {CREDITS.map((c) => <Text key={c.what} fontSize="xs" mb={1}><b>{c.what}:</b> {c.who}</Text>)}
        </Box>
      )}
    </>
  );
}
