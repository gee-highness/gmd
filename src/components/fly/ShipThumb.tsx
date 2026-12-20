// src/components/fly/ShipThumb.tsx - the picture of a ship on the selector screens (drawn from its real model, once; see lib/fly/ship/thumbs.ts).
'use client';
import React, { useEffect, useState } from 'react';
import { Box } from '@chakra-ui/react';
import { shipThumb } from '@/lib/fly/ship/thumbs';

export default function ShipThumb({ id, w = 150, h = 92, name }: { id: string; w?: number; h?: number; name?: string }) {
	const [url, setUrl] = useState<string | null>(null);
	useEffect(() => { let on = true; void shipThumb(id).then((u) => { if (on) setUrl(u); }); return () => { on = false; }; }, [id]);
	return (
		<Box w={`${w}px`} h={`${h}px`} flexShrink={0} borderRadius="md" bg="rgba(8,18,34,.7)" border="1px solid rgba(110,220,255,.25)" overflow="hidden" data-testid={`ship-thumb-${id}`} display="flex" alignItems="center" justifyContent="center">
			{url ? <img src={url} alt={name ? `${name}` : `Ship ${id}`} width={w} height={h} style={{ width: '100%', height: '100%', objectFit: 'contain' }} /> : <Box className="holo-text" fontSize="10px" opacity={0.5}>drawing…</Box>}
		</Box>
	);
}
