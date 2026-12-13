# 19 · Satellites, stations and tech across the solar system (plan)

Status: the **catalogue exists** (`src/lib/fly/worlds/satellites.ts`, 30+ entries, 40,000+ objects counting constellations and debris); **only the Aegis Ring station (one per body) is placed in 3D**. Real entries are 2020s missions (verify details before the HUD quotes them); future entries are our 2185 additions.

## Layers
1. **Earth neighbourhood**: ISS and Tiangong (stations), Hubble-class observatory, GPS-style navigation shells (free position fix, jammable), geostationary belt, low-orbit broadband shells and debris fields (collision risk, salvage), weather sats. Drydock in low orbit.
2. **Lagrange points**: L1 solar observatory, L2 infrared observatory, fuel depots (2185).
3. **Moon**: reconnaissance orbiter (scan target), gateway station on a near-rectilinear halo orbit, mass driver on the surface.
4. **Mars, Jupiter, Saturn, outer system**: science orbiters, rovers (protected heritage sites), Europa lab, gas-giant scoop platforms (ties to fuel scooping), Titan skyport, Tombaugh Station at Pluto.
5. **Heliocentric probes**: Parker (corona, lethal heat), Voyager 1/2, Pioneer 10/11, New Horizons: findable heritage objects, protected by the heritage-zone rules (`law/zones.ts`).
6. **Networks**: deep-space relay chain (lose comms range past the last relay, restore by placing relays), navy picket line (transponder checks).

## What the player does with them
Dock and trade (stations), scan from orbit (survey sats as targets), find heritage objects for Codex entries and science, jam/spoof navigation (stealth play), salvage debris, sell He-3 from scoops, deliver and install relays (contract type), repair or tow dead satellites (rescue and industry play-styles).

## Build order
1. Place catalogue entries as selectable nav targets at the right orbits (reuse `stnAt` style co-orbits and the Kepler propagator).
2. Render by kind (primitives first), instanced for constellations and debris.
3. Contracts: deliver relay, repair satellite, retrieve debris, heritage fly-by.
4. Comms-range model and relay placement.
