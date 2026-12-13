# 14 · Seamless flight: from any Earth dock to a landing on Pluto

Requirement: take off from the base, fly straight to wherever you want to land (Moon, Mars, Pluto…), **no loading screens, no scene switches**.

## Design
1. **One continuous state** (`sim/spaceflight.ts`): position/velocity in doubles, ecliptic J2000 axes, relative to the body whose sphere of influence (SOI) the ship is in (Sun frame between worlds). SOI crossings re-express the state in the new frame (continuity exact; `soi` event for the HUD). Nothing is ever reloaded.
2. **Frames** (`worlds/frames.ts`): every body's position/velocity from the /stars engine (astronomy-engine for planets + Pluto, GeoMoon for the Moon, circular orbit table for other moons and Charon), SOI radii (Laplace), dominant body, body-fixed frames (Earth by sidereal time so it matches the detailed Earth sim exactly; locked moons keep lon 0 facing their partner), exact ground velocity from the frame derivative.
3. **Physics**: gravity of the ruling body; thrust with a rocket-equation fuel burn; drag in any atmosphere (`airDensity`); terrain contact on every body from `heightAt`; resting on the rotating ground and lift-off; crash above 12 m/s or inside a gas giant. Free coasting uses universal-variable Kepler (exact), so time warp over 40 AU is accurate; burns use RK4.
4. **Hand-over with the detailed Earth sim** (`fromEarthFixed` / `toEarthFixed`): the ECEF flight sim (tiles, cities, buildings) flies the ascent; above `EARTH_HANDOVER_UP` (120 km) the state converts to the continuous one, below `EARTH_HANDOVER_DOWN` (100 km) it converts back. Exact round trip, hysteresis, no flicker.
5. **Autopilot** (`sim/autopilot.ts`): "take me to <site or body>": braking-curve rendezvous with gravity support first, bend around the limb of any world in the way, descent funnel above the site, soft-landing speed profile. One controller for every frame.
6. **No loading** (`sim/prefetch.ts`): every non-Earth world is procedural (terrain, sky, sites are pure functions), so there is nothing to load; for Earth the planner lists what to warm and by when (ephemeris, body model, sky, terrain LOD, site detail, Earth tiles), most urgent first. Late data never blocks: the renderer shows the procedural stand-in and swaps when ready.

## Verified (tests in `sim/spaceflight.test.ts`)
Kepler propagation conserves energy and closes orbits; Earth↔continuous round trip < 1 mm; **LEO → Sputnik Landing (Pluto) lands within 1.5° lat/2° lon of the site, no crash, Earth→Sun→Pluto SOI chain, 3–60 days**; same machinery lands on Tranquility Base (Moon) and Jezero (Mars).

## Pluto system
Pluto and Charon added to bodies, terrain (Sputnik Planitia basin, Tombaugh Regio, craters on Charon), sites (Sputnik Landing, Tombaugh Heights, Mordor Watch) and `planTrip`.

## Rendering and cockpit (done: `components/fly/SpaceFlight.tsx`, `worlds/render.ts`)
See TODO P7. Next-phase notes below are now partly done (scene + cockpit); remaining: orbit-insertion mode, ship art, mission markers.

## Original plan notes
- Generalise `EarthFlight.tsx` into a scene that renders the ruling body (sphere + procedural terrain LOD from `heightAt`, `sky.ts` colours, other bodies/Sun as distant discs, floating origin per frame) and calls `stepSpace` above the hand-over altitude.
- Cockpit: autopilot target picker (Worlds tab), warp controls, ETA/Δv HUD, SOI notices, landing funnel guide.
- Ship classes: torch-drive ships for deep space (test ship: 1.7 g, Isp 4 Ms); chemical ships use `planTrip` costs.

## Every ship goes anywhere
`deepSpaceShip(id)` (sim/handoff.ts) gives each fleet ship a deep-space cruise drive: its own mass and thrust (capped at 2 g so it can lift off Earth), with exhaust speed raised so full tanks always give Δv ≥ 50,000 km/s. The fiction: the game's torch is fictional (roster doc), so no ship is locked out of any world. Tested: every fleet ship lands on Pluto from Earth orbit.
