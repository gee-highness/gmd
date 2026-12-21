# 2185 (/fly) to-do list

Status: **done** · **in progress** · **not started** · **needs user check** (built, but not seen in the running game).
Ordered by priority inside each section. Update this file as items are finished.

## 0. Open bugs

| # | Item | Status |
|---|------|--------|
| B1 | Docking: the station's solid hull may block the 80 m capture range (Rapier colliders) | needs user check |
| B2 | `sim/spaceflight.test.ts` "lands each ship on Pluto from Earth orbit" times out | not started |
| B3 | Moon and Mars have no procedural ground detail (only the Earth layer has it) | not started |
| B4 | Descent readout sign: checked, UP is shown when climbing and DOWN when sinking, which is correct | done |
| B5 | Top messages overlap the speed dial | not started |
| B6 | Ground tiles that never get a picture ("no picture" tiles) | needs user check |
| B7 | Hair/collider speed-up (`npc/meshCollider.ts`, `npc/hair.ts`) is uncommitted: other session's files | not started (other session) |

## 1. Performance (MX330 laptop, target 60 fps)

| # | Item | Status |
|---|------|--------|
| P1 | Pad: 60 fps on weak GPUs (stage 2 auto), galaxy canvas off in-game, lighter panels | done |
| P2 | Measure fps in flight (see the table below); station scene not yet measured | done |
| P3 | Remove invisible costs found in P2 (keep the look) | not started |
| P4 | Graphics options: quality tier already existed; Auto / Full / Balanced / Lite frame-rate mode added to the menu | needs user check |
| P5 | Per-world low-cost settings (stations, orbit, cities) | not started |
| P6 | Built-in benchmark run | not started |

## 2. Flight feel and realism

| # | Item | Status |
|---|------|--------|
| F1 | Jump lead-in and arrival: rate-limited turns, coasting, spool glow, swing to heading | needs user check |
| F2 | Jump effects: tinted streaks, flash, FOV kick, shake, arrival thump | needs user check |
| F3 | Landing and takeoff: early gear, smooth pitch-over, sprung hull | needs user check |
| F4 | Cabin motion: g-lean, buffeting, engine hum | needs user check |
| F5 | Orbit insertion at the apsis, centred burn; ignition and cut-off sounds | needs user check |
| F6 | Docking: guided approach, soft capture, undock, Juno order, beacon, clamp sounds | needs user check |
| F7 | Atmospheric entry visuals: plasma sheath and tail, windscreen flicker, roar, blackout message (shock cone and creak still to do) | needs user check |
| F8 | Downwash: dust on land existed; white spray now over water (rest: ripples, grass blow, nozzle tilt) | needs user check |
| F9 | Wing and control-surface motion: hinged flaps and rudders already exist in the ship kit; buffet added earlier | needs user check |
| F10 | Ship handling: turn rate already scaled by size; settling time now also grows with size | needs user check |
| F11 | Formation behaviour exists for NPCs; player wingman not added | partly exists |
| F12 | Gravity-assist maths added (sim/assist.ts); not yet shown in the planner | partly done |
| F13 | Fuel scooping exists (scoop.ts); visible intake and venting not added | partly exists |
| F14 | Damage effects: uneven engine burn, dropouts, sparks, cabin lamp flicker | needs user check |
| F15 | Transfer planning exists: route planner (sim/route.ts), Hohmann and launch-window quality (game/transfers.ts), map nodes (sim/maneuver.ts) | exists, not re-checked |

## 3. World and environment

| # | Item | Status |
|---|------|--------|
| W1 | Station traffic: four ships fly in, wait and leave around each station (stationTraffic.ts) | needs user check |
| W2 | Radio calls: station docking calls done (cleared, lane, final, capture); tower and jump clearance not started | needs user check |
| W3 | Lightning exists in weather; sunrise line and night-side lights not checked | partly exists |
| W4 | Day-night life: city lights, traffic thinning, auroras, valley mist | not started |
| W5 | Wind pushes ships flying low (gusty in storms, rain, snow and fog) | needs user check |
| W6 | Eclipses, meteor showers and Mars dust storms added | needs user check |
| W7 | Living ground: animals, boats, trains, flying traffic | not started |
| W8 | Per-world plants, ground detail, caves, craters, geysers | not started |
| W9 | Points of interest: wrecks, bases, beacons | not started |

## 4. On foot, characters, Juno

| # | Item | Status |
|---|------|--------|
| C1 | Hand weapons, drones, return fire, wheel | done |
| C2 | Interaction and stealth: doors, terminals, hacking, cover | not started |
| C3 | Grenades exist in the arsenal; shield, grapple, jetpack, scanner tool not added | partly exists |
| C4 | Vehicles: rovers, bikes, hover cars | not started |
| C5 | Juno memory (landings, crashes, docks) and unprompted warnings (fuel, hull, sink rate, gear, drift, overheating) | needs user check |
| C6 | Juno complex plans ("survey the moon, then dock and refuel") | not started |
| C7 | Cyborg implants with visible effects; visible damage | not started |

## 5. Economy, missions, progression

| # | Item | Status |
|---|------|--------|
| E1 | Missions, jobs, bounty, escort, smuggling, salvage exist (missions.ts, jobs.ts, missionkit.ts, career.ts) | exists, not re-checked |
| E2 | Economy and trade exist (economy.ts) in the terminal; dynamic events not added | exists, not re-checked |
| E3 | Factions, reputation and law zones exist (factions.ts, law/zones.ts) | exists, not re-checked |
| E4 | Own station / base building exists (ownstation.ts) | exists, not re-checked |
| E5 | Tutorials and tours exist (career.ts, progress.ts, tours.ts); dock and orbit tutorial missions not added | partly exists |
| E6 | Daily and weekly challenges | not started |

## 6. Combat

| # | Item | Status |
|---|------|--------|
| K1 | Enemy tactics (approach, flank, retreat, call backup) written in tactics.ts; not yet driving the patrol ships | partly done |
| K2 | Capital-ship subsystem model added (tactics.ts); not placed in the game yet | partly done |
| K3 | Debris fields exist (salvage); solar flares and radiation belts not added | partly exists |
| K4 | Damage model: fires, breaches, power rerouting, hand repair | not started |
| K5 | Ship force-field shield: a visible bubble that flares where hit, drains and recharges, with Kenney forceField clip | not started (owner ask, 21 Dec) |
| K6 | Enemy bullets and missiles seen in flight (glowing tracers, missile bodies with exhaust trails) and seen to explode (burst plus shockwave, real sound); player missiles likewise | partly done: enemy bolts and shot sounds exist, missiles and bursts not drawn |

## 7. Interface, audio, systems

| # | Item | Status |
|---|------|--------|
| U1 | HUD themes, text size, high contrast already existed; colour-vision modes added (protan, deutan, tritan) | needs user check |
| U2 | Photo mode: exists in the game (photo.ts, camera controls); depth of field not added | exists, not re-checked |
| U3 | Cockpit instruments that behave (settling gauges, lamp test) | not started |
| A1 | Dynamic soundtrack and radio channels | not started |
| A2 | Doppler exists in audio-ui.ts; cabin muffling not added | partly exists |
| S1 | Save slots, autosave, import and export exist in the menu (saveslots.ts) | exists, not re-checked |
| S2 | Scripted flight tests (landing, docking, jump) in the test suite | not started |
| S3 | Personal records and ghost-run model added (records shown in the Saves tab); network leaderboards, co-op and mod folders not added (need online services) | partly done |
| S4 | Co-op: network-only by owner decision (21 Dec) - no local/split-screen co-op; needs online services | not started (needs network) |
| S4 | Co-op: network-only by owner decision (21 Dec) - no local/split-screen co-op; needs online services | not started (needs network) |

## Frame rates measured in flight (MX330, 950-wide render, lite stage, test window on AC power)

Target (set by the owner): anything above 30 fps is fine on this machine. Every scene below meets it.

| Scene | fps | worst 5% frame |
|---|---|---|
| Launch pad | 57 | 32 ms |
| City, 300 m up | 44 | 34 ms |
| Clouds, 5 km | 46 | 56 ms |
| High atmosphere, 60 km | 51 | 37 ms |
| Entry speed, 90 km | 42 | 33 ms |
| Orbit, 400 km | 54 | 30 ms |
| Orbit, 2000 km | 57 | 27 ms |

Hiding parts of the Earth layer (one run, noisy by about ±8 fps): at 5 km the buildings group, vegetation and the hub kit each cost about 10 fps, clouds and ground tiles about 5; at 300 m the whole Earth layer costs about 19 fps, the ground mesh about 10, the buildings about 7. No invisible cost was clear enough to cut without a repeat run.
