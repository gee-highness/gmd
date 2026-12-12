// src/components/fly/WorldsPanel.tsx
'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Box, Button, Flex, Text } from '@chakra-ui/react';
import { BODIES, type BodyId, airDensity, ascentDv, bodyById, solarDayH, surfaceGravity, yearDaysOf } from '@/lib/fly/worlds/bodies';
import { heightAt, shade } from '@/lib/fly/worlds/terrain';
import { sitesOn } from '@/lib/fly/worlds/sites';
import { planTrip } from '@/lib/fly/worlds/travel';
import { dust, sunElevation } from '@/lib/fly/worlds/sky';
import { gameJd } from '@/lib/fly/game/transfers';

const W = 288, H = 144;
const hex = (c: string) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];

/** Worlds tab: every body of the solar system with its real physical data, a shaded relief map of the procedural terrain, landing sites and the trip planner. */
export default function WorldsPanel({ day, onFlyTo }: { day: number; onFlyTo?: (siteId: string) => void }) {
  const [id, setId] = useState<BodyId>('Mars');
  const [from, setFrom] = useState<BodyId>('Earth');
  const b = bodyById(id), cv = useRef<HTMLCanvasElement>(null);
  const trip = useMemo(() => planTrip(from, id, day), [from, id, day]);
  useEffect(() => {
    const c = cv.current; if (!c) return; const ctx = c.getContext('2d'); if (!ctx) return;
    const img = ctx.createImageData(W, H), base = hex(b.colour), lod = (360 / W) * (Math.PI / 180) * b.radiusKm * 1.5; // km per map pixel ×1.5: craters smaller than this would alias
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const lat = 90 - ((y + 0.5) / H) * 180, lon = -180 + ((x + 0.5) / W) * 360, h = b.landable && id !== 'Earth' ? heightAt(id, lat, lon, lod) : 0;
      const s = b.landable && id !== 'Earth' ? shade(id, lat, lon, 1.25, lod) : 0.7 + 0.15 * Math.sin(lat * 0.35), k = 0.45 + 0.9 * s, el = Math.max(-1, Math.min(1, h / 6000)), o = (y * W + x) * 4;
      img.data[o] = Math.min(255, base[0] * k * (1 + 0.25 * el)); img.data[o + 1] = Math.min(255, base[1] * k * (1 + 0.1 * el)); img.data[o + 2] = Math.min(255, base[2] * k * (1 - 0.15 * el)); img.data[o + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    ctx.fillStyle = '#6ff0ff'; for (const s of sitesOn(id)) { const x = ((s.lon > 180 ? s.lon - 360 : s.lon) + 180) / 360 * W, y = (90 - s.lat) / 180 * H; ctx.fillRect(x - 2, y - 2, 4, 4); }
  }, [id, b.colour, b.landable]);
  const sun = sunElevation(id, 0, 0, gameJd(day));
  return (
    <Box>
      <Flex gap={1} wrap="wrap" mb={2}>{BODIES.map((x) => <Button key={x.id} className="holo-btn" size="xs" aria-pressed={x.id === id} fontWeight={x.id === id ? 800 : 400} onClick={() => setId(x.id)}>{x.name}</Button>)}</Flex>
      <Flex gap={4} wrap="wrap">
        <Box>
          <canvas ref={cv} width={W} height={H} style={{ width: 'min(576px, 100%)', imageRendering: 'pixelated', border: '1px solid rgba(110,235,255,.5)' }} role="img" aria-label={`Relief map of ${b.name}; cyan squares are landing sites`} />
          <Text fontSize="xs" color="content.muted">{b.landable ? (id === 'Earth' ? 'Earth uses the real elevation pipeline in flight.' : 'Procedural relief from the real large features; cyan = landing sites.') : 'No solid surface: the stripe is the cloud-top tint.'}</Text>
        </Box>
        <Box fontSize="sm" minW="240px" flex="1">
          <Text fontWeight="bold" className="holo-text">{b.name} <Text as="span" fontSize="xs">· {b.kind}{b.parent ? ` · moon of ${b.parent}` : ''}</Text></Text>
          <Text>Gravity {surfaceGravity(b).toFixed(2)} m/s² · radius {Math.round(b.radiusKm).toLocaleString()} km</Text>
          <Text>Day {Math.round(solarDayH(b, yearDaysOf(b)) * 10) / 10} h · year {Math.round(yearDaysOf(b)).toLocaleString()} d (parent planet) · tilt {b.tiltDeg.toFixed(1)}°</Text>
          <Text>Air {b.pressurePa < 1 ? 'none' : `${(b.pressurePa / 1000).toLocaleString(undefined, { maximumFractionDigits: 1 })} kPa, ${airDensity(b, 0).toFixed(2)} kg/m³`} · {Math.round(b.tempK)} K</Text>
          <Text>Ascent to orbit {(ascentDv(b) / 1000).toFixed(1)} km/s · sun now {Math.round(sun)}° at 0°N 0°E{id === 'Mars' ? ` · dust ${Math.round(dust('Mars', gameJd(day)) * 100)}%` : ''}</Text>
          {sitesOn(id).map((s) => <Text key={s.id} fontSize="xs" color="content.muted">▸ <b>{s.name}</b> ({s.lat.toFixed(1)}°, {s.lon.toFixed(1)}°){s.pop ? ` · pop. ${s.pop.toLocaleString()}` : ''} — {s.blurb} {onFlyTo && <Button size="xs" className="holo-btn" ml={1} onClick={() => onFlyTo(s.id)} data-testid={`flyto-${s.id}`}>Fly there</Button>}</Text>)}
        </Box>
      </Flex>
      <Box mt={3} p={2} borderWidth="1px" borderColor="rgba(110,235,255,.35)" borderRadius="md">
        <Flex gap={2} align="center" wrap="wrap" mb={1}><Text fontSize="sm" fontWeight="bold">Trip planner</Text>
          {(['Earth', 'Moon', 'Mars'] as BodyId[]).map((x) => <Button key={x} className="holo-btn" size="xs" aria-pressed={from === x} fontWeight={from === x ? 800 : 400} onClick={() => setFrom(x)}>From {bodyById(x).name}</Button>)}</Flex>
        {trip.error ? <Text fontSize="sm" color="orange.200">{trip.error}</Text> : <>
          <Text fontSize="sm">{bodyById(from).name} → {b.name}: {trip.dvKmS.toFixed(1)} km/s · {trip.days} days (warped to {trip.playMinutes} min) · fuel {trip.fuelUnits} · pays {trip.payout.toLocaleString()} cr{trip.windowQuality < 1 ? ` · launch window ${Math.round(trip.windowQuality * 100)}%` : ''}</Text>
          {trip.legs.map((l, i) => <Text key={i} fontSize="xs" color="content.muted">{i + 1}. {l}</Text>)}</>}
      </Box>
    </Box>
  );
}
