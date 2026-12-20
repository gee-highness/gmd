# 29 · The whole flying experience: co-pilot, holographic map, climbs and real orbits

Plan of 14 Dec 2026. Extends [28](28-ascent-and-jump-plan.md) (hand-flown ascent) and [27](27-space-sim-integration-plan.md)
(later features). Where they differ, this one wins.

## 1. The promise

You should be able to do what you mean, on every ship, without reading a manual. Rules every screen and ship must pass:

1. **You fly.** The co-pilot advises and catches mistakes; it takes control only when you say yes, or to stop a crash.
2. **One obvious next step** is always on screen, and one key (**Enter**) accepts it.
3. **Nothing is a trap.** Esc goes back, any manual input takes control back, every assist can be cancelled.
4. **No punishment for not knowing.** No burn-ups, no running dry, no landing you could not have seen coming.
5. **Same keys on every ship.** Big ships feel heavy; they never need different controls.
6. **Quiet by default.** Show what matters now; hide the rest.

## 2. Juno, your co-pilot (the Jarvis role, our own character)

Juno already exists as the wrist assistant. She becomes the ship's mind too. She runs on this computer with rules about
what you are doing: no internet, no data, instant answers. She is not a chat AI: she understands the game's situations
and a set of spoken-style commands typed in ("take me to Mars", "land", "orbit", "slow down", "where am I").

**How she reads intent** (from height, speed, nose direction, keys held, target, fuel, damage, open map):

| She sees | She offers (Enter accepts) |
|---|---|
| On the ground, engines cold | "Lift off?" |
| Climbing, nose up | "Going to orbit. 2 min 10 s." and keeps the ship safe |
| Nose pointed at a world in space | "Mars, 0.6 AU. Jump?" |
| Coming down fast | "I can slow us." then does it on Enter; does it anyway before impact |
| Hovering low and slow | "Land here?" with the spot lit on the ground |
| Flying away from the target | "Target is behind you." and an arrow |
| Fuel, hull or heat trouble | the problem, then the nearest place that fixes it |
| Idle in orbit | "Holding orbit. Open the map?" |

Behaviour: one line at a time, never repeats a dismissed offer, goes quiet if ignored, three levels (guide me, only
warnings, silent), voice off by default, captions always.

## 3. The holographic map (Tab)

A real 3D model of the system, drawn as a hologram over the ship, in the manner of a mission planner.

- **Move around it:** drag to rotate, wheel to zoom without steps from your ship to the whole system, right-drag to pan,
  double-click to centre on anything, **Home** returns to you. Opens zoomed on where you are.
- **See:** worlds with real surfaces, moons, stations, cities and sites, your orbit as a line with its high and low points,
  your parked ships moving along theirs, the path you would fly if you jumped, time of day on each world.
- **Act (click anything):** *Jump there*, *Orbit it*, *Land here* (click a spot on a world), *Set as marker*, *Call a ship*,
  *About*. A surface click shows day or night and how steep the ground is.
- **Plan:** drag handles on your orbit to raise, lower or tilt it and see the result before burning; Juno flies it on Enter.
- **Find:** type a name; the camera flies to it. Filters: worlds, stations, cities, my things, jobs.
- **Stays live:** the flight continues safely while open; Esc or Tab closes at once.

## 4. Climb times: the ship and the world decide

Time to orbit comes from **the speed that world needs** (its size and mass), **its air** (thick air caps speed longer) and
**the ship's loaded mass** (heavier ships accelerate less), plus how steeply you fly. Targets, light-up to orbit:

| World | Orbit speed | Light ship (8 t) | Medium (140 t) | Heaviest (1,370 t) |
|---|---|---|---|---|
| Earth | 7.8 km/s | 2:00 | 3:40 | 5:00 |
| Venus (thick air) | 7.3 km/s | 3:00 | 4:15 | 5:00 |
| Mars | 3.4 km/s | 1:10 | 2:05 | 2:50 |
| Moon | 1.7 km/s | 0:45 | 1:20 | 1:55 |
| Pluto | 1.1 km/s | 0:40 | 1:00 | 1:25 |

Small worlds are quicker than two minutes on purpose: padding them would be waiting, not flying. Cargo and damage add
time. Gas giants have no ground; you fly in their upper air.

## 5. Real orbits

- In orbit you are moving: the world turns below, sunrise and sunset come round, your height breathes if the orbit is not round.
- **Leave it and come back** (get out, close the game, fly another ship): the ship has gone on round its orbit for the
  real time that passed. It is where physics puts it, shown on the map.
- An orbit that dips into air decays; Juno warns before you leave and offers to raise it.
- A parked ship on the ground turns with the world, as now.

## 6. Screens

- **Flying:** speed and height (left, right), heading and marker (top), Juno's one line (bottom centre), ship state only
  when something needs attention.
- **Climb:** a strip with height, speed against the heat limit, "space in 0:40".
- **Orbit:** high point, low point, time round, next sunrise.
- **Approach:** height, sink rate, a ring on the touchdown spot (green safe, amber fast).
- **Map:** full screen hologram, search top left, filters bottom, chosen object's card on the right.
- **Everywhere:** readable at 1366×768, text size setting, colour is never the only signal, reduce-motion honoured,
  keyboard, mouse, gamepad and touch, keys remappable.

## 7. Every ship

All 55 ships use one flight computer. Each ship supplies only mass, thrust class, size and hit shape. Automated test per
ship: lift off, reach orbit inside its time window with the hull untouched, come back, land. A ship that fails is not shipped.

## 8. Build order

| Step | What you get | Proof |
|---|---|---|
| A | Ascent drive per ship and world, hold, orbit assist, orbits that carry on while away | Tests across the fleet |
| B | Mouse aim, climb strip, destination marker | Play-through without instructions |
| C | Juno's intent offers and typed commands | Every row of the table tried |
| D | Holographic map: view, then click-to-act, then orbit handles | Play-through |
| E | Seamless Earth-to-space view | No jump in height or picture |
| F | Looks and sound | Screenshots and your judgement |

## 9. Honest limits

- A 2 GB laptop GPU: the map and space views can look sharp; dense cities at close range will stay modest.
- "Never a bad experience" is the goal the tests and play-throughs serve; faults found in play get fixed before moving on.

## 10. More of what you want (added 14 Dec 2026, in order of value)

| # | Addition | Why it matters to you |
|---|---|---|
| 1 | **Get up from your seat while flying.** Walk your own ship in flight or orbit, look out of the windows, sit back down | The feeling of being there, not steering a camera |
| 2 | **Rewind.** After any crash or mistake, go back 10 seconds (or to your last safe spot) | A bad moment never costs you anything |
| 3 | **"Take me there."** Say or pick a place and Juno flies it while you watch or walk about; any key takes over | Effort only when you want it |
| 4 | **Juno teaches by flying with you.** The first ten minutes are a trip to orbit and the Moon; no tutorial pages | No friction on day one |
| 5 | **"That felt wrong" key (F8).** Saves the last 30 seconds and your note on this computer so the fault can be replayed and fixed | Turns every annoyance into a fix |
| 6 | **Relaxed or realistic.** One switch: gentle assists and no damage, or full heat, fuel and hard landings | The same game on your good and tired days |
| 7 | **Moments.** Sunrise from orbit, a quiet-engine drift, music that follows what you are doing, a photo key | The reason to come back |
| 8 | **A reason to go.** A few short jobs from Juno that lead to beautiful places, and a log of what you have seen | Freedom without feeling lost |
| 9 | **Smoothness budget.** Frame rate, load and key response are measured in every test; a step that makes them worse is not finished | No stutter creeping in |

### Never

- Never a loading screen, a frozen frame or a window that blocks flying without a way out.
- Never lose progress, a ship or cargo to a bug, a closed tab or a flat battery.
- Never more than two menus deep; never a paragraph to read before you can act.
- Never an assist that fights your hands, and never one you cannot switch off.
- Never a wait with nothing to do longer than half a minute.

## 11. Moments borrowed from films and games (14 Dec 2026)

We borrow the feeling, never the names, ships, art, music or scenes. Every item is rebuilt as our own 2185 version.

| Inspiration | The feeling | In our game | Step |
|---|---|---|---|
| The Expanse | Space travel has weight | Halfway flip before braking on long burns, seats that brace you, a drive plume you can see from far off | looks |
| Interstellar | Silence, scale, docking under pressure | Sound drops away in vacuum; a world filling the window; hand docking with a spinning station, or Juno matches the spin | looks, stations |
| Gravity | Being alone outside | Spacewalk with tether, thrusters and a low-air warning; a way back is always offered | on foot |
| The Martian | A place you can live on | Walk a red plain, find old landers, leave your own marker that stays there | worlds |
| Iron Man | Hands on the hologram | Grab, spin and pull apart the map; point at your ship's model to see and fix damage | map |
| Star Wars | A ship with a voice and a crowd around it | Radio chatter near cities, traffic crossing your path, a hangar that feels busy | world life |
| Top Gun: Maverick | Low, fast, skilful flying | Canyon and crater-rim runs with gentle terrain guard, timed if you like | challenges |
| 2001: A Space Odyssey | Calm approach | Optional slow "docking approach" music and a clean line to the station | moments |
| Star Citizen | Your ship is a home | Seats, ramp, beds, cargo floor; get up mid-flight | 1 above |
| Kerbal Space Program | Understanding your own orbit | Draggable orbit handles, predicted path, encounter markers | map |
| Elite Dangerous | Discovery pays | Scan worlds, be the first to log a feature, drive a small rover | exploring |
| No Man's Sky | Land anywhere, keep a picture | Any landable spot, photo mode, a small outpost you can return to | worlds |
| Mass Effect | A crew who know you | Named crew who move about the ship and comment on where you are | crew |
| Outer Wilds | Curiosity pulls you on | A log of rumours that point to real places, no quest arrows needed | exploring |
| Microsoft Flight Simulator | The real world from above | Real coastlines, real day and night, weather you can see and avoid | worlds |
| GTA | A living world with choices | Calls and messages on the wrist computer, radio stations, a wanted level | world life |
| FTL | A tense five minutes | Rare onboard emergencies: fire, breach, power loss, solved by walking there | ship |

**First picks** (most feeling for the least work, on top of the build order): vacuum silence and drive plume, radio chatter
and traffic, photo mode with sunrise, a marker you leave on a world, and the flip-and-brake on long burns.

## 12. Inspiration from anywhere else (14 Dec 2026)

| Source | The idea | In our game |
|---|---|---|
| Apollo missions | Callouts that make a landing tense and clear | Juno counts height and sink rate down on final approach |
| Astronauts on the space station | The "overview effect"; sixteen sunrises a day | A window seat mode in orbit, with city lights and aurora |
| Airliner cockpits | Calm warnings, checklists that tick themselves | Three warning levels; the ship preps itself and shows it did |
| Car head-up displays | Read it without looking away | Speed, height and marker on the glass, nothing else |
| Parking sensors | Sound tells you how close you are | Soft beeps that quicken near the ground, pad or station |
| Phones | Undo, search, "did you mean" | Every command can be undone; typed places forgive spelling |
| Theme park rides | Build up, release, breathe | Each climb has a push, a break into black, then quiet |
| Sailing | Reading the conditions | Winds and dust storms you can see and choose to avoid |
| Science books | Real places are amazing | Short true notes about where you are, only if you ask |
| Science fiction novels | Distance feels like distance | Messages that arrive late from far away; news that follows you |
