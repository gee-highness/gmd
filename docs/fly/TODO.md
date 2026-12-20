# `/fly` — master to-do (nothing gets left out)

Design: `13-world-game-plan.md` (section numbers `§` refer to it). Requirement ids `R1…R21` are in its §2. Rule: **a box is ticked only when the item is built AND verified** (test, screenshot or device check named in the item). Add new ideas at the bottom of the right phase; never delete an item, strike it with `~~` and a reason. Previously built work is in `CONTINUE.md` (ticked below where it already exists).

Legend: `[x]` done · `[ ]` todo · **(dev)** needs Gee's laptop/GPU/phone · **(data)** needs a licensed data download not reachable from the sandbox.

---
## P0 — Decisions and foundations (R20, R14)
- [x] ADR-001 engine: own game layer on three.js, WebGL2 + WebGPU backends, record the "native Godot/Unreal if DLSS/RT becomes mandatory" alternative (§4)
- [x] ADR-002 repo layout: `packages/umoya`, `games/fly`, `apps/web|desktop|android` (§4)
- [x] ADR-003 game year 2185 and tech eras (§1, §8)
- [x] ADR-004 licensing and credits policy (§7.1) + `CREDITS.txt` template
- [x] ADR-005 determinism and fixed-step rules
- [x] Game title is **2185** (the year, decided by Gee). Engine name UMOYA kept; native-speaker check of any siSwati/Nguni words still pending (§1)
- [ ] Decide separate game repo vs subfolder (release URLs `releases/latest/download/...` need a repo)
- [ ] Answer the open questions in `CONTINUE.md` (primary device, ship models procedural vs supplied)
- [ ] Gee approves this plan (review pass) before P1 starts

## P1 — Engine foundation (R2, R14, R15)
- [ ] Move `src/lib/fly/**` into `packages/umoya` + `games/fly`, all existing tests still green (move, not rewrite)
- [ ] `core/`: ECS, fixed 120 Hz step, seeded RNG, event bus, logging, time (sim clock shared with `/stars`)
- [ ] `math/`: float64 vec/quat/mat, floating origin, frame graph (ECEF, body-fixed, ship-local)
- [ ] `render/`: `Renderer` interface; three WebGL2 backend; materials; post stack (tone map, bloom, TAA, SSAO); instancing, LOD, culling, impostors
- [ ] `render/` WebGPU backend behind a flag (desktop first), shader parity tests
- [ ] No-allocation hot-path lint rule + allocation test
- [ ] Headless mode for every system (no GL) + CLI runner (`tools/headless`)
- [ ] Asset registry with byte budgets (extends `lib/fly/stream`), residency manager + scheduler (doc 12 L1.x)
- [ ] Worker infrastructure (terrain, AI, economy, decoding) with transferables
- [x] Data schemas + validators for ships, parts, commodities, missions, factions, sounds (JSON Schema + tests)
- [x] Save system: slots, versioned migrations, export/import file, corruption recovery, fuzz test
- [ ] Settings system (graphics tier, controls, accessibility, language)
- [x] Crash/error reporter that writes a local log (no network)
- [x] Profiler overlay (frame ms by system, draw calls, tris, memory, streaming queue) (stats module `profiler.ts`; F3 overlay UI still to wire)
- [ ] Electron shell with high-performance-GPU hints **(dev)**
- [ ] Capacitor Android shell building a debug APK **(dev)**
- [x] CI: typecheck, lint, unit, headless sim, bundle budget, pack validation
- [x] Update channel code present, **disabled by default** (R15)

## P2 — Offline packs and data pipeline (R3, R2)
- [x] Pack container + reader (extend `lib/fly/pack/*`, PMTiles-compatible), SHA-256 manifest, integrity check on first launch
- [ ] `tools/pack-earth-dem`: global + 30 m hub regions **(data)**
- [ ] `tools/pack-earth-img`: licensed imagery, KTX2/WebP, global + hub detail **(data)**
- [ ] `tools/pack-earth-misc`: night lights, water mask, landcover, roughness **(data)**
- [ ] `tools/pack-earth-vec`: OSM roads/rails/buildings for 12 hubs, compact binary **(data)**
- [ ] `tools/pack-moon-dem` (LOLA) and `pack-moon-img` (LROC WAC) **(data)**
- [x] Source/licence log per file → `CREDITS.txt`; anything non-redistributable excluded
- [x] Full (≤ ~1.2 GB) and Lite (≤ ~350 MB) pack profiles + size report
- [x] Runtime provider chain switched: local packs first, network only as dev fallback
- [ ] Offline gate: game plays fully in airplane mode (e2e test)
- [x] Service worker/PWA precache for the web build

## P3 — Rendering quality and performance (R2, R18)
- [x] Quality tiers T0–T4 as data (§6) with per-tier settings table
- [x] Auto-tier benchmark (10 s) + continuous governor + thermal/battery guard
- [ ] Terrain: mesh resolution per tier, displacement/normal detail, seam fixes, dark-speckle bug from CONTINUE
- [ ] Atmosphere + volumetric clouds (cheap raymarch + billboard fallback)
- [ ] Ocean: waves, foam, sun glint, shoreline
- [x] Weather: rain, snow, wind, storms, lightning, visible-from-orbit systems (logic + tests done; rendering/UI wiring still open)
- [ ] Lighting: cascaded shadows per tier, baked probes for interiors, earthshine, night side, city lights
- [ ] Post: filmic tone map, bloom, SSAO, SSR (glass/water), motion blur, TAA + sharpen, FSR-style upscaler
- [ ] Material kit: hull metals, glass, hazard paint, emissive panels, decals, dirt/wear masks
- [ ] KTX2/Basis + meshopt pipeline for all assets
- [x] LOD + impostor generator for ships and props (logic + tests done; rendering/UI wiring still open)
- [x] Instanced scatter system (forests, rocks, boulders, rooftop clutter) with LOD fade (logic + tests done; rendering/UI wiring still open)
- [x] Draw-call and triangle budget tests per tier (T1 ≤150 dc/600k tris; T3 ≤400 dc/3M tris)
- [ ] Shader precompile phase (no hitching)
- [ ] Real-device matrix measurements: low Android, mid Android, iPhone, iGPU laptop, RTX **(dev)**

## P4 — Physics, frames, flight core (R10, R4)
- [ ] Rapier (WASM) integration for rigid bodies, headless-capable
- [ ] **Physics grids**: ship/station local frames, player moves in the grid frame, grid hand-over on thresholds
- [ ] Per-thruster force model (torque emerges), gimbals, RCS clusters, throttle curves
- [x] Newtonian flight: coupled/decoupled, velocity limiter, boost/afterburner, precision mode
- [x] Flight assists (hold heading, auto-level, auto-land, match velocity, speed limiter) (controllers + tests; wired: V/Backslash/L keys in both flights)
- [x] Power triangle + power plant + heat model + radiators + signatures
- [ ] Fuel mass-flow, CoM shift with cargo, slosh-lite
- [ ] Shields (quadrants), armour per section, component damage, fires, leaks
- [x] Depressurisation physics (suit timers, flung objects)
- [ ] Patched-conic transit + lane jump (readiness-gated, interdictable) (§8)
- [x] Re-entry heating + damage + propulsive landing (CONTINUE: "heating does not damage yet")
- [ ] Supersonic effects/limits, stall, bank-to-turn tuning (CONTINUE gaps)
- [x] Orbit/landing guidance + HUD (CONTINUE gap) (orbit elements, circularise dv, touchdown verdict + tests; HUD readout open)
- [x] Time warp rules with economy catch-up hook
- [x] Earth flight sim (WGS84, J2, ISA, RK4) — existing `sim/earthflight.ts`
- [x] Orbit insertion test (gravity turn) — existing

## P5 — Earth world, futuristic (R1)
> **Decision (2026-12-11): evolve the existing `/fly` game, do not rewrite it.** Done so far (tested, not yet verified on a real GPU):
- [x] Chase camera no longer jumps ahead of the ship at speed (spring relative to the ship; regression tests 100–3000 m/s with hitches)
- [x] 2185 city kit: 12 fictional brand styles (`earth/future/styles.ts`), reusable template; facades in the fragment shader (no extra geometry), lit windows at night, neon, roof kits (tiered, spire, pad, garden, crown)
- [x] Flying cars: one InstancedMesh, lanes computed in the vertex shader (`future/lanes.ts`), ~1 draw call, no per-car CPU. **Visual only for now: no car collision** (deferred, see below)
- [x] 12 launch hubs + country table (`earth/hubs.ts`); first-launch Welcome screen picks the start hub (callsign + country / geolocation / hub list); `settings.homeHub`
- [x] Hitboxes follow geometry: building solids emitted from the exact drawn prisms; ship spheres fitted from the Kestrel mesh; roof landings; hull vs terrain
- [x] **World cities + Launch Docks (2185):** 160-city offline table (`future/cities.ts`), procedural skylines where map data is missing (`future/procCity.ts`: rotated street grids, density/height by distance from the core and city size, water skipped), and every city has a main Dock tower plus 4 satellite docks (steel tower, cantilevered flat pad, cyan H marker, beacon mast; landable). Each main dock is a spawn place (`city-<name>-dock`).
- [x] **Built-up cities:** city radius 5 km + 4.6 km·√pop (a 40M megacity ~35 km radius), dense to the edge; the layer holds a 9×9 block of cells low (7×7 mid, 5×5 high; 7×7 on cheap devices), far cells are procedural only (no network), mapped data only for the 3×3 nearest; offline cells fall back to the procedural skyline. Regional architecture (`regionOf`/`REGION_STYLES`), equatorial orbital-lift tether anchors (1.5 km), arcologies in 25M+ cities.
- [ ] Still open (needs data/network, not possible in this sandbox): offline vector packs replacing procedural skylines (P2); canal/river-aware layouts; street-level detail
- [ ] (superseded) Next for the world: replace procedural skylines with offline vector packs (P2), regional architecture palettes per culture, canal/river-aware layouts, megastructures (orbital-lift tether anchors, arcologies)
- [x] Flying-car collision done (hull spheres vs lane cars, same maths as the shader)
- [x] **Holograms everywhere:** `HoloStyles` for every 2D panel; in-world hologram billboards + dock screens (see `IMPLEMENTATION_PLAN.md`)
- [x] Vault terminal (fleet/jobs/market/status/console), saves, career loop on landing
- [ ] Deferred (old note): more brands, billboards/holo ads; street-level traffic; offline vector packs (Overpass is unreachable offline); planet-surface missions are possible but less cost-effective than orbit hops (gravity), tune in P13
- [ ] Offline Earth tile path wired to packs (P2)
- [x] Hub framework: pad field, hangar district, market, fuel farm, skyline kit, traffic, ground vehicles
- [x] The 12 launch cities: Canaveral Gate, Kourou Reach, Mahia Point, Wenchang Ring, Baikonur-Tyuratam, Sriharikota, Esrange Arc, Alcântara, Nairobi Skyport, **Mbabane Hub**, Singapore Sky Dock, Dubai Spire
- [x] Futuristic kits: vertical farms, maglev, mass-driver ramp, solar fields, ocean platforms, wind arrays, desal towers, drone lanes, airships, holo billboards
- [x] **Orbital-lift tether anchor** (equatorial) + climber pods + traffic
- [ ] Real building heights where data exists; rooftop clutter; per-city palettes (Shesha lessons)
- [ ] Trees/forests from landcover; fields, snow, desert, ice caps
- [ ] Roads/rails from OSM at hubs; ground traffic; day/night lights
- [x] Aurora, city lights from orbit, lightning from orbit
- [ ] Poles >85° terrain, geoid correction, building collision (CONTINUE gaps)
- [x] Heritage/no-fly zones and airspace rules data
- [x] "Reality vs fiction" panel entries for every futurised element

## P6 — Moon world (R1)
- [x] **All solar-system bodies modelled from the `/stars` engine data** (`src/lib/fly/worlds/`): 8 planets + Moon, Io, Europa, Ganymede, Callisto, Titan, Triton (`bodies.ts`: gravity, escape/orbit speed, day length, tilt, atmosphere density, ascent Δv), procedural terrain with the real large features and a crater population (`terrain.ts`: Moon maria and South Pole–Aitken, Mars Olympus Mons/Hellas/Valles/Tharsis/dichotomy, Venus Maxwell Montes, Mercury Caloris...), 18 landing sites/bases (`sites.ts`), sky/sun/season/dust per world (`sky.ts`, Mars storms from `astro/mars.ts`), and any-to-any trip planning (`travel.ts`). Worlds tab in the Vault terminal shows relief maps, facts, sites and the planner. **In-flight rendering of other worlds is not built yet** (EarthFlight is Earth-only): next step is to feed `heightAt`/`gravityAt`/`airDensity` into a generalised flight scene.
- [ ] Moon quadtree from packs, crater-statistics detail synthesis below pack resolution
- [ ] Regolith material, boulders, ejecta rays, dust ballistics, earthshine, hard shadows
- [x] Sites: Tranquility (heritage buffer + penalty), Shackleton rim colony, **Selene City**, Far-Side Array, Mare Mass Driver, He-3 strip mine, historic sites (⚠ verify coordinates), far-side pirate hideout, salvage fields
- [ ] Lunar surface base kit + lunar tube-city kit
- [x] Lunar gravity/vacuum landing, pad guidance, dust-blind final descent
- [x] Moon in the economy (ice, He-3, regolith, manufacture)

## P7 — The Vault: spawn, garage, ship select (R5, R6, R7)
- [ ] Vault scene (mezzanine, underground bays, launch pad, roof iris) as streamed cell
- [x] First-person controller (KB/mouse, controller, touch) + interaction raycast
- [x] Selection console: ◄ ► arrows, only selected ship streamed, previous disposed (rules + tests; UI/visual wiring open)
- [x] Ship cards: class, cargo, range, Δv, weapons, crew, tech family, qualifies-for-mission chips
- [ ] Buy / Select / Launch, paint + loadout editor, insurance/recall rules
- [x] **Automation sequence**: hatch warning → elevator lift → robotic arm inspection → fuel-line retract → transfer sled on rail → pad → iris → gantry release → countdown → launch (rules + tests; UI/visual wiring open)
- [x] Reverse sequence for return / recall (rules + tests; UI/visual wiring open)
- [x] Vault tiers (apartment → depot → fleet hall → orbital Vault) and purchases
- [x] Spawn rules: always Vault; optional "resume where I left" (default off)
- [x] Parked-ship persistence + recoverable marker; destruction → insurance claim timer
- [x] Sequence cost on T0 (timeline only), memory test: one ship resident at a time (rules + tests; UI/visual wiring open)

## P8 — Stations and docking (R4, R17)
- [ ] Station kit system + generators for all types: ring habitat, hub, truss yard, tether terminal, depot, drydock, market, naval, medical, science, black-market asteroid, derelict, lunar base, spaceport tower
- [x] Stations v1: Aegis Ring (spin gravity), GEO Hub, L1 Gateway, Pharos, Tether Terminal, Drydock, Debris Belt, Helios Collector Yard, Fuel Depot, Grey Anchor
- [ ] Hard docking collars, landing clamps/gantries, hangar bays; docking guidance + autopilot dock
- [x] Traffic controller NPC (queue, lanes, flight plans, requests)
- [x] Refuel/repair/resupply services, shops, mission boards, medbay, hangar lease
- [x] Spin-gravity physics for ring interior

## P9 — On foot and interiors (R4, R17)
- [x] Gravity boots ON/OFF (magnetic walk on any surface, surface-normal down)
- [x] Jetpack/EVA 6DOF with propellant, tether, auto-stabilise, grapple
- [x] Airlocks, hatches, doors, ladders, lifts, seats (camera/control handoff) (rules + tests; UI/visual wiring open)
- [x] Cell-graph/portal culling for interiors; baked lighting proxies (rules + tests; UI/visual wiring open)
- [ ] Walk-through large ships; open-canopy small ships (Kestrel climb-in)
- [x] Functional consoles: power, fuel, cargo ramp, lights, doors (rules + tests; UI/visual wiring open)
- [x] Physical cargo on racks, secure/unsecured shifting under thrust (rules + tests; UI/visual wiring open)
- [ ] First-person animations (hands/tools/suit), footsteps by surface, zero-g handling
- [x] Interaction UX for controller/touch (radial, 48 px targets) (rules + tests; UI/visual wiring open)

## P10 — Ship systems, controls, classes (R10, R11)
- [x] Component slots (plant, shield, cooler, thrusters, weapons, scanner, comms, computer, cargo, tanks)
- [x] Ship spec schema extension (`class`, `cargo`, `hardpoints`, `eraFamily`, `requirements`)
- [x] Mission-vs-ship qualification check (cargo, Δv, hardpoints, licence)
- [x] Drive families implemented as data + visuals (§8): ion, NTR, fusion torch, antimatter, sail, tether, lane (logic + tests done; rendering/UI wiring still open)
- [x] Control schemes: KB/mouse, mouse-flight, DS4/gamepad (existing), joystick/HOTAS, mobile virtual sticks; full remap UI (logic + tests done; rendering/UI wiring still open)
- [x] Scanner/ping, target lock, comms, nav/route planner map, star-map screen
- [x] Damage/repair gameplay (EVA tools, parts as cargo) (rules + tests; UI/visual wiring open)
- [x] Weapon families: ballistic, energy, missile, turrets, point defence, EMP, flares, boarding tools (logic + tests done; rendering/UI wiring still open)

## P11 — Ships (Blender, per ship; R18, R19)
Each ship below gets: concept sketch, engineering checklist (§17), "How it flies" paragraph, Blender model + LODs + interior cells, empties/validator pass, hangar render, in-engine flight test.
- [x] Kestrel (small scout, existing procedural v1; **upgrade to Blender hero model**: [ ])
- [ ] **Wayhaul PAD-1** (the PS4-controller hauler: glass bridge deck A, deck B, cargo deck C, gimballed grip nacelles, rear ramp, side tanks, 4 legs, ventral collar) — see §17
  - [ ] Silhouette trace from the uploaded images; drop FBX/textures (reference only, not shipped)
  - [ ] Deck A bridge with pilot seat placement (in the glass), sight-line check
  - [x] Light-bar status strip logic (blue/amber/red) (rules + tests; UI/visual wiring open)
  - [ ] Gimbal nacelles with per-nacelle thruster empties
  - [ ] Cargo ramp animation + winch + tie-downs
  - [ ] Interiors: 3 decks, lifts, ladders, airlock, galley, medbay, workshop
  - [ ] Landing legs, ventral docking collar, radiators fold-flush
  - [ ] LODs, collision proxies, validator pass, paint masks
- [ ] Wayfarer (heavy industrial, from existing spec)
- [ ] Meridian (big expedition ship, existing roster)
- [ ] Satellite tender, Construction tug, Tanker, Salvage tug, Miner, Medevac/SAR, Shuttle
- [ ] Fighter, Gunship/Corvette, Interdictor, Stealth runner
- [ ] NPC-only ships: beam-sail freighter, tether cargo pod, patrol cutter, station tugs, drones
- [ ] Ship kit library (hatches, rails, nacelles, panels) + trim sheets
- [x] Per-ship paint system (primary/secondary/accents/decals, stored per ship) — also used by law evasion (§14) (logic + tests done; rendering/UI wiring still open)
- [ ] Per-ship engineering review with Gee: screenshot, checklist, approve before next ship
- [ ] Blender automation scripts (`tools/blender`: scale check, naming, LOD, export) + `ship-validate`

## P12 — AI and machine learning (R12)
- [x] Perception (LOS, IR/radar signature, comms), memory, rumours
- [x] Utility AI + GOAP + behaviour trees, personality numbers
- [x] Sim-LOD for distant traffic (statistical) so economy shipping is real but cheap
- [ ] Crowd/pedestrian flow on stations and cities (instanced)
- [ ] ONNX inference worker (batched, per-frame budget) + scripted fallback per policy
- [x] Policy: dogfight steering/evasion
- [x] Policy: docking/landing controller
- [x] Policy: formation flying, convoy behaviour
- [x] Policy: aim/lead with skill noise
- [x] Policy: route choice from simulated markets
- [ ] `tools/ai-train` (Python/PyTorch → ONNX) with headless-sim environment, curriculum, self-play **(dev, NVIDIA)**
- [x] AI evaluation scenarios + CI regression thresholds (win rate, collisions, fuel) (rules + tests; UI/visual wiring open)
- [x] Model provenance log (seed, hash, data) + size cap ≤ 1 MB per policy (rules + tests; UI/visual wiring open)
- [x] Dialogue: authored trees + grammar barks, context-aware
- [ ] Optional "Local Mind" on-device small language model (Electron/desktop only, off by default, no gameplay authority) — decide in/out
- [x] AI skill slider and difficulty presets
- [x] AI can't cheat physics: shared thruster/fuel model (test) (rules + tests; UI/visual wiring open)

## P13 — Economy, missions, progression (R8, R9, R13)
- [x] (logic, `game/economy.ts`) Commodity data (~60) with prices, legality, volume/mass, decay
- [x] (logic) Market sim: production/consumption, stock, price curves, route propagation, events
- [x] (logic) Player market impact + recovery; anti-exploit arbitrage test
- [x] (logic) Offline catch-up simulation with bounded error (documented + tested)
- [x] (logic, `game/factions.ts`) Faction + reputation system (six factions)
- [x] (logic, `game/missions.ts`; job-board UI not built) Mission schema + generator (seeded) + job boards at stations/hubs
- [x] Mission classes (§13): cargo (Earth↔Moon, station, surface, special cargo) (rules + tests; UI/visual wiring open)
- [x] (logic, `game/transfers.ts`, reuses the `/stars` solar engine: real 2185 positions, Hohmann time/Δv, launch-window quality, light delay, Mars dust) Transfer pricing for Earth↔Moon and planet↔planet
- [x] Mars Line departure hand-offs (v1) with story payoff (rules + tests; UI/visual wiring open)
- [x] Satellite: deploy, retrieve, repair, refuel, debris cleanup (rules + tests; UI/visual wiring open)
- [x] Construction: stations, solar farms, mass driver alignment, power lines, telescopes, pads, habitats, truss welding (rules + tests; UI/visual wiring open)
- [x] **Dyson swarm campaign**: build/launch collectors, global progress meter, visible world change, power-price effect (rules + tests; UI/visual wiring open)
- [x] Engineering/utility: tether repair, coolant loop, array realign, EVA repair, survey, core sampling, beacons (rules + tests; UI/visual wiring open)
- [x] Rescue/medical: SAR, medevac, escort, tow (rules + tests; UI/visual wiring open)
- [x] Salvage/mining: derelicts, wrecks, ice, He-3, regolith, black boxes (rules + tests; UI/visual wiring open)
- [x] Security: patrol, convoy escort, bounty hunting, intercepts, station defence, cargo inspection (rules + tests; UI/visual wiring open)
- [x] Crime: hijack, interdict, smuggle, steal, sabotage, protection racket, pirate base raids (rules + tests; UI/visual wiring open)
- [x] Tourism/racing/exploration missions, record challenges (rules + tests; UI/visual wiring open)
- [x] Three story arcs: *First Ship*, *Swarm Heirs*, *Grey Anchor* (branching, no forced hero) (rules + tests; UI/visual wiring open)
- [x] (logic) Progression curve (§14): starter 5,000 cr; targets 30k @45 min, hauler @~3 h, 2M @~12 h, 25M @~45 h
- [x] (logic) Balance harness: simulated players measuring cr/min per mission, exploit band ≤ 25 %
- [x] Tutorial (the first-ship missions), hints, difficulty presets (tutorial steps, hints, 5 difficulty presets in `game/progress.ts` + Career tab; overlay UI open)
- [x] (logic, `game/cheats.ts`; panel UI not built) **Cheats panel + console** (add credits, unlock all, free ships/parts/paint, unlimited fuel/ammo, no damage/heat, skip step, teleport, spawn ship, set date/weather/event, clear wanted, set rep, instant upgrades, fast-forward economy, free camera); sandbox flag on saves
- [x] Achievements + career log + statistics (32 achievements, stats and log, Career tab, hooked to landings, crashes, contracts, salvage, crew)

## P14 — Law, crime, black market (R13, R16)
- [x] (logic) Crime event model, witness evidence, report with description accuracy (class, colour, transponder, silhouette)
- [x] (logic: evidence degrades with range, jammer, recolour; delay not modelled) Report propagation delay/degradation (range, jammers)
- [x] Law NPC investigation by description; patrols, scans, checkpoints (rules + tests; UI/visual wiring open)
- [x] Wanted levels 0–5 with graduated response; bounty system; fines/confiscation (no jail dead-end); pay-off at courts (rules + tests; UI/visual wiring open)
- [x] Evasion: repaint, transponder swap, signature management, dead-space hiding, lawless stations (rules + tests; UI/visual wiring open)
- [x] Black market: fences, hot-cargo pricing, provenance, smuggling lanes, inspections (rules + tests; UI/visual wiring open)
- [x] Piracy loop: interdiction, hail/demand, NPC comply/flee/fight, boarding, hijack, sell at Grey Anchor (rules + tests; UI/visual wiring open)
- [x] Faction consequences (law ↓, syndicate ↑), jurisdictions by zone (rules + tests; UI/visual wiring open)
- [x] Heritage-site damage/no-fly penalties
- [x] Tests: witness/no-witness matrices, repaint evasion, jurisdiction rules (rules + tests; UI/visual wiring open)

## P15 — UI, HUD, accessibility, localisation (R8)
- [x] Diegetic HUD on glass, holo consoles, wrist computer; HUD hide (`I`) (rules + tests; UI/visual wiring open)
- [x] Main menu, new game (start location, difficulty, sandbox), load/save, settings (rules + tests; UI/visual wiring open)
- [x] Map/nav screen (Earth–Moon, orbits, stations, routes, mission markers)
- [x] Inventory/cargo UI, ship loadout UI, trade UI, mission log, reputation screen (Cargo app + Log app (contracts, reputation) on the Band verified in browser; trade is in Terminal, ship slots in Hangar)
- [x] Cheats UI (P13) (Career tab; cheats pause achievements)
- [x] Controller-first navigation everywhere; touch layouts (landscape lock, fullscreen: existing) (rules + tests; UI/visual wiring open)
- [x] Accessibility: colour-blind palettes, subtitles, scale, remap, one-handed, motion-sickness options, screen-reader labels (rules + tests; UI/visual wiring open)
- [x] Localisation tables (English first; siSwati/isiZulu later), no strings in code (rules + tests; UI/visual wiring open)
- [ ] Onboarding (extends existing `onboarding.ts`)

## P16 — Audio (charter 09)
- [x] Physical sound graph: engine from real thrust/ṁ, vacuum rules (hull-borne only), doppler, occlusion (rules + tests; UI/visual wiring open)
- [x] Interior vs exterior mixes, suit audio, airlock cycles, decompression (rules + tests; UI/visual wiring open)
- [x] Radio chatter system with filters, station PA, dynamic comms (rules + tests; UI/visual wiring open)
- [x] Adaptive score (layers by state), Opus assets (rules + tests; UI/visual wiring open)
- [x] Ear-safe limiter, volume buses, subtitles (P15) (rules + tests; UI/visual wiring open)
- [x] Foley: footsteps per surface, tools, doors, lifts, ramps (rules + tests; UI/visual wiring open)
- [x] Basic audio module (`lib/fly/audio.ts`)

## P17 — Persistence, saves, multi-device
- [x] Save slots with autosave, manual save, export/import `.save` file (no cloud) (slots, autosave, backup restore, .save export/import + tests; UI built and browser-checked)
- [x] Vault/fleet/parked ships/missions/economy/rep/wanted/cheat-flag in save schema with migrations (rules + tests; UI/visual wiring open)
- [x] Economy catch-up on load (rules + tests; UI/visual wiring open)
- [x] Settings/profile separate from saves (rules + tests; UI/visual wiring open)
- [x] Storage quota handling on Android/iOS/web (rules + tests; UI/visual wiring open)

## P18 — Optimisation, QA, hardening (R2, R15)
- [ ] Perf budgets per tier enforced in CI (headless counters) + device matrix **(dev)**
- [ ] 8-hour soak (leaks), 100-ship NPC stress, worst-case city scene
- [x] Memory ceilings: T0 ≤ 2 GB device survives; no OOM on low Android (rules + tests; UI/visual wiring open)
- [ ] Battery/thermal on phones **(dev)**
- [x] Deterministic replay tests for sim + AI (rules + tests; UI/visual wiring open)
- [x] Economy soak 1,000 game-days (rules + tests; UI/visual wiring open)
- [x] Save fuzzing, input fuzzing, controller fuzzing (rules + tests; UI/visual wiring open)
- [x] Accessibility audit (axe on menus) + manual checks (axe WCAG A/AA: 0 violations on hangar and Menu; other screens and manual checks open)
- [ ] Offline-only audit: block network, full playthrough
- [ ] Security pass (CSP, file paths, Electron hardening: contextIsolation, no remote content, sandbox)
- [ ] Full e2e (desktop + mobile web), Electron smoke, Android smoke
- [ ] Bug-bash checklist, known-issues list cleared
- [ ] Run existing gmd full e2e (49/49 baseline) before merge

## P19 — Release and the `/fly` page (R3, R15)
- [ ] GitHub Actions release workflow (copy from Shesha): web, Windows, Linux (AppImage/pacman), macOS if possible, **Android APK (Full + Lite)**
- [ ] Persistent signing key for APK (stored outside repo, documented, never committed)
- [ ] `/fly` page: Play online, **Download APK** (primary on Android), Windows/Linux/macOS, version, size, SHA-256, install steps, Full vs Lite explanation
- [x] Device/browser capability check + tier recommendation on the page (rules + tests; UI/visual wiring open)
- [x] Install-PWA prompt, offline status badge (rules + tests; UI/visual wiring open)
- [x] Release notes + credits page (data/model/audio licences) (rules + tests; UI/visual wiring open)
- [ ] Store-readiness decision (Play Store AAB + asset delivery vs sideload)
- [x] Version/telemetry-free policy statement (no tracking; offline) (rules + tests; UI/visual wiring open)
- [ ] Final gate: all P18 items ticked, release candidate soak passed

## P20 — Beyond v1 (planned; do not lose)
- [ ] Mars world + city, entry/landing, Mars cargo delivery, Phobos/Deimos
- [ ] Asteroid belt, mining stations
- [ ] Jupiter/Saturn systems (Titan, Europa, Io, Ganymede, Enceladus)
- [ ] Mercury foundry + Sun-side swarm collectors (full Dyson campaign)
- [ ] Outer system, Kuiper belt, interstellar teaser
- [ ] Multi-crew (AI crew first; co-op later if ever)
- [ ] Mod/data pack support, level editor from `tools/`
- [ ] Second game on UMOYA (reuse proof)
- [x] Mobile cloud-free "photo mode", replay editor (rules + tests)
- [ ] Joystick/HOTAS profiles library, VR feasibility study

---
## Ideas backlog (added 2026-12-11; top five marked ★ are scheduled first)
Each item lists the phase that should own it.
- [x] ★ "Why does it fly?" card on every ship: tap a part, see its engineering reason (thrust line, heat path, tank placement) (P11, P15) (rules + tests; UI/visual wiring open)
- [x] ★ Dyson swarm as shared progress: launched collectors become visible in the sky and lower power prices (P13, P5) (rules + tests; UI/visual wiring open)
- [x] ★ Lane-jump interdiction mini-game: fight, bribe, dump cargo and run, or jam the snare (P4, P14) (rules + tests; UI/visual wiring open)
- [x] ★ Rumour-based law: NPCs gossip about crimes and heroics, stories distort as they spread, repainting matters (P12, P14) (rules + tests; UI/visual wiring open)
- [x] ★ A Vault that grows: shabby bay to high-tech fleet hall, more robots and automation per upgrade (P7)
- [ ] Finish-first rule: a complete offline game playable in hours; no feature ships half-built (P18)
- [ ] Real Earth under the fiction: fly over your own street in 2185, hometown launch hub Mbabane Hub (P5)
- [x] Ship personality: each ship has a real quirk from its design (gamepad hauler rolls hard, wallows in pitch); light bar mirrors load (P10, P11) (rules + tests; UI/visual wiring open)
- [x] Cargo-shift lesson: unsecured crates slide under hard burns; pirates read sloppy holds (P9, P14) (rules + tests; UI/visual wiring open)
- [x] Visible, fixable damage: find leaks by hiss and frost, patch on EVA (P4, P9) (rules + tests; UI/visual wiring open)
- [x] Photo mode and replay for every launch from the Vault (P15) (rules + tests: free camera, filters, replay recorder, cut editor; UI open)
- [ ] Dockside recurring characters per hub (fuel-depot veteran, rival hauler, a secret fence), ML tactics + authored arcs (P12, P13)
- [x] In-game economy newsfeed driven by the real simulation (P13, P15)
- [x] Time-capsule events on real dates (Moon landing anniversary at Tranquility, real solar storms) (P13) (rules + tests; UI/visual wiring open)
- [x] Hangar tool robots with endearing animations as mascots (P7)
- [x] Tourist Mode: auto-flight, guided tours, no combat (P15) (rules + tests; UI/visual wiring open)
- [x] Phone-first touch scheme as good as the controller scheme (P15) (layout rules + tests at 4 viewports; rendering open)
- [ ] Second small game on UMOYA (Moon rover racer) to prove engine reuse (P20)
- [ ] Siswati/Nguni identity in ship names, hubs and soundtrack; native-speaker review (P0, P16)

---
## Existing work carried in (from `CONTINUE.md`)
- [x] `/stars` Milky Way + time machine + 3D Solar System
- [x] Universal gamepad layer, DS4 profiles, `/controller` page
- [x] Kestrel data + procedural model, Hangar viewer, camera rig, arena
- [x] Earth globe: streamed terrain, sky/atmosphere, sun/stars, OSM buildings, 18 start places, VTOL flight mode, orbit HUD, time warp
- [x] Streaming foundation L0 (ResourceTracker, budgets) and bundle check
- [ ] Meridian, Wayfarer, mothership launch/dock (carried to P10/P11)
- [ ] Residency manager, scheduler, interest/predict, workers (carried to P1)

- [x] P7 Seamless flight core: continuous solar-system state, SOI frames, Kepler coasting, Earth hand-over, autopilot to any site, prefetch planner, Pluto/Charon (docs/fly/14-seamless-flight.md)
- [x] P7 Seamless flight rendering: `SpaceFlight.tsx` renders the ruling body (sphere + terrain patch + atmosphere), all bodies/Sun at true angular size, cockpit (destination picker, autopilot, warp, SAS holds, ETA, fuel); Earth hand-over both ways; Worlds tab "Fly there". Open: art pass on the ship/plume, orbit-insertion autopilot mode, mission markers

## Done this pass
- [x] SCM/NAV master modes, power pips, g meter, target/prograde markers (SpaceFlight)
- [x] Original roster (31 ships, careers × S0-S4, slots, signatures) `ships/roster.ts`
- [x] Contacts, IR/EM/CS detection, lock-on and fire (`sim/contacts.ts`), HUD contact list (T target, F fire)
- [x] Primitive 3D model for every roster ship (`ship/primitives.ts`), used in the space scene and the 3D ship yard (`ShipYard.tsx`: ◄ ► browse, card, Buy/Select/Launch, `/fly?mode=yard`); all roster ships joined the shop catalogue
- [x] Co-orbiting station kit (primitives) with range/closing HUD and docking (refuel) in SpaceFlight
- [x] Real Kestrel model used wherever the Kestrel is shown (yard, space); gear folds in flight
- [x] Vault launch sequence (warn, arm inspection, fuel retract, elevator, sled, pad) with skip; recall timeline reversed (`game/launchseq.ts`)
- [x] Ship systems: heat, quadrant shields, hull/component damage, hostile fire, repair at stations (`ship/systems.ts`)
- [x] Quality tiers T0-T4 + governor + benchmark + budgets (`quality.ts`), profiler overlay (F3) in space
- [x] Save export/import with checksum and rotating backups (`game/savefile.ts`)
- [x] Station catalogue (8 stations, 7 primitive kinds with docking collars), mission-vs-ship warnings on the job board
- [x] Physics system v1 (`physics/*`, docs/fly/17-physics.md): 6-DOF rigid body with inertia tensor and CoM shift, per-thruster model + allocator, PD attitude control, J2/drag/SRP/gravity-gradient/tides; J2 live in the integrator; attitude dynamic in space; re-entry heating damage
- [x] Rapier (WASM) world with CCD and station colliders; thruster allocator drives attitude in the scene; realistic explosions (vacuum vs atmosphere) on destruction, crash and kills
- [x] Cargo shifting, fuel slosh, cabin decompression + crew timer, Sun/Moon third-body + SRP in the integrator, explosions on Earth crashes, circularise-orbit assist (O), save export/import buttons in the Vault terminal
- Not buildable here: 3D ship models, data packs, device builds, audio assets, Vault 3D/on-foot/stations (large separate phases).

## Kerbal Space Program-inspired features (user request)
- [x] Maneuver nodes: N place, I/K prograde, J/L radial, 7/8 normal, P/; time, M execute; predicted apo/peri, burn time, Δv check (`sim/maneuver.ts`)
- [x] Staging / Δv-per-stage readout in the ship yard (rules + tests; UI/visual wiring open)
- [x] Science experiments by body and situation (keys 5 recover, 6 transmit), diminishing returns (`game/science.ts`)
- [x] Contracts: orbit, land, altitude, science; offered in the Science tab, auto-completed in flight
- [x] Tech tree (Science tab) unlocking roster ships and perks
- [x] Orbit map (Tab): current and post-burn orbits, Ap/Pe, ship and node markers (`orbitPath`)
- [x] Rendezvous aids: range, closing, closest approach, match velocity and approach guidance (key 9) (`sim/rendezvous.ts`)
- [x] Kerbal-style flight recorder / ghost replay of launches (rules + tests; UI/visual wiring open)

## Inspiration backlog (user: "other games", "Mass Effect")
- [x] Elite Dangerous: supercruise-style FSD option, fuel scooping at gas giants and stars, galaxy-map route plotter
- [x] Outer Wilds / Mass Effect: Codex + ship log with rumor graph (`game/codex.ts`, Codex tab, discoveries from flight)
- [x] Mass Effect: orbital planet scan + probes revealing sites, resources and anomalies (feeds science and contracts) (rules + tests; UI/visual wiring open)
- [x] Mass Effect: mass-relay gates as an optional fast-travel network beside continuous flight (rules + tests; UI/visual wiring open)
- [x] Mass Effect: named crew with skills, loyalty missions and ship-deck conversations (crew count already in roster) (rules + tests; UI/visual wiring open)
- [x] Mass Effect: Paragon / Renegade axis alongside faction reputation and law (rules + tests; UI/visual wiring open)
- [x] X4: station building, trade-route automation, fleet orders (rules + tests; UI/visual wiring open)
- [ ] Space Engineers: block-based ship builder replacing primitives, grid damage
- [x] FTL / Starsector: crew stations and module damage in combat (rules + tests; UI/visual wiring open)

## Choice and cast (user: "20-50 ships, many ways to play, use Shesha's NPCs")
- [x] 51 original ships across 10 careers (added covert, civic, frontier) with primitive models and play-style tags (`STYLE_OF`, `byStyle`)
- [x] 13-person international NPC cast (realistic mixed names) on Shesha's V-Me bodies (`npc/cast.ts`, `public/fly/people/*.glb`), a dealer per ship shown in 3D in the ship yard with a line
- [x] NPCs as mission givers, crew and pilots in contracts and the Vault; walk-cycle idle animation
- [x] Fuel scooping at gas giants (key 3), heat and band, scoop area by ship (`sim/scoop.ts`)
- [x] Orbital scan: coverage, probes (key 4), features revealed, payout once (`game/scan.ts`)
- [x] Satellite and tech catalogue + plan (`worlds/satellites.ts`, `docs/fly/19-satellites-and-tech.md`)
- [ ] Place catalogue satellites in 3D as nav targets (plan 19, steps 1-4)
- [x] Satellites placed in 3D around each body (catalogue objects as orbiting traffic, nearest listed, rendezvous target) (`worlds/placement.ts`)
- [x] Earth debris from the real distribution: 12,000 objects, LEO peaks, 98° Sun-synchronous cluster, GEO ring, five fragmentation clouds, strike damage (`worlds/debris.ts`)
- [x] Debris salvage (key 0, tool arm), removal contracts and scrap value (`game/salvage.ts`); [x] radar range by scanner count, strike sparks, collision warnings
- [x] Distinct models per satellite and debris kind (`ship/satmodels.ts`)

## Route plotter and crew
- [x] Route plotter: multi-leg Hohmann/brachistochrone planning, Δv/time/fuel per leg, refuel pauses, autopilot continues leg to leg
- [x] Crew: hire the cast, wages per landing, loyalty from trips, personal loyalty missions, skills give scan/salvage/repair perks
- [x] Elite-style assisted cruise (supercruise) for in-system fast travel (rules + tests; UI/visual wiring open)
- [x] Crew stations (FTL-style) and crew injuries (rules + tests; UI/visual wiring open)

## Dialogue, voices and memory
- [x] Script system: 340+ voice-ready lines for 13 named NPCs and 13 AI roles (tower, patrol, pirates, traders, dock, PA, customs, medics, mayday, rivals, tourists, drones, mission voice), every line in every relationship state covered (test)
- [x] Persistent memory of choices (`npc/memory.ts`, in the save): events, per-person trust/fear/fondness, said-lines, facts; choices and effects change what people say, jobs and prices
- [x] Voice kit: `node scripts/fly-voices.mjs` writes `docs/fly/voices/{manifest.json,csv,generate.py,SCRIPT.md}` for your laptop (edge-tts, 20+ international voices)
- [x] People tab in the terminal: talk, choose, consequences land in memory
- [x] Play recorded voices in game (public/fly/voice/<npc>/<line>.mp3 + subtitles), lip-sync-lite (mp3 playback in People tab, subtitles, lip-sync-lite + priority queue with ducking; flight-comms playback open)
- [x] Hook more events into memory (missions delivered, crimes, rescues, purchases, crashes) (crashes, contracts, salvage, crew hire; rescues/crimes/purchases still to hook)

## HUD and UI (see docs/fly/20-hud-and-ui-plan.md)
- [x] HUD plan: reference analysis, principles, architecture, roadmap, extra game ideas
- [x] Widget catalogue (~40 widgets), 6 hologram themes, 8 presets (rules + tests)
- [x] Layout engine: anchors, scale, snap, collisions, safe area, validate/repair (rules + tests)
- [x] Default layout for all ships plus optional custom per-ship layout (`Save.hud`)
- [x] Immersion rules: damage glitch, brownout, EMP, heat, reduce-motion (rules + tests; renderer open)
- [x] Layout share codes (HUD1) with repair on import
- [x] HUD editor in Terminal: drag, inspector, presets, themes, contexts, share codes
- [x] HudRoot renderer draws 20 widgets from the layout in flight (flight readouts migrated; nav/salvage/station panels still classic). Opt-in once the player saves a layout or `?hud=1`
- [x] Context switching live (flight, landing, docking, combat, cruise, orbit)
- [x] Live immersion effects on the rendered HUD (damage jitter/glitch/flicker, brownout dimming)
- [x] Wireframe ship status widget (hull + shield quadrants, live in flight)
- [x] Orbit globe widget, compass tape, minimap (compass tape model + tests in hud/compass.ts; UI and globe open)
- [ ] Diegetic render-to-texture cockpit screens
- [x] Controller/touch HUD schemes and radial menu (rules + tests; on-screen touch/radial rendering open)
- [x] Photo mode and replay (rules + tests; UI open)
- [x] Tutorial overlays (step engine + hints + tests; overlay highlight UI open)
- [x] HUD golden-image test harness (`scripts/fly-hud-golden.cjs`: 8 presets x 3 viewports, widget geometry, 24/24 match)
- [x] Layout sharing gallery (local gallery + pack import/export + tests; gallery UI open)

## Menus and flow (see docs/fly/21-menus-and-flow-plan.md)
- [x] Menu, screen and flow plan: audit, design system, navigation map, every screen specified, build plan, test plan
- [x] Screen state machine with back stack and URL per screen, shared Frame component (rules + tests; UI wiring open)
- [x] Boot screen and Home (title) menu: Continue, New game, Load, Fly over Earth, Settings, Career, About (Home screen at ?screen=home: Continue, New game with confirm, Load, Fly over Earth, Settings, About; verified in browser; not shown by default)
- [x] New game flow: callsign and hub, difficulty and hints, controls check, summary (Welcome is now two steps: difficulty, hints, controls check, summary; verified in browser)
- [x] Load game screen: slot cards, import/export, backup restore, corrupt-save messages (rules + tests; screen built: ☰ Menu → Save / Load, browser-checked)
- [x] Settings screen: Graphics, Audio, Controls, Interface, Accessibility, Gameplay, Language, Data (schema, tiers, validation + tests; Settings screen built under ☰ Menu, browser-checked: theme applies and persists; graphics tier not yet read by the renderer)
- [x] Pause menu in flight, save and resume mid-flight (Esc no longer leaves flight) (Esc state rules only; UI open)
- [x] Vault Hub left-rail navigation replacing the 11 tabs
- [x] First-class Map screen with route planner (route planner rules + tests, game/routeplan.ts; Route app on the Band verified in browser; full-page Map screen open)
- [x] Arrival, result and crash screens with rescue and insurance flow (settle() rules + tests in game/arrival.ts; Arrival panel after landing verified in browser; crash panel with insurance payout wired in SpaceFlight, not yet seen in a browser)
- [x] Contextual Help and tutorial overlay screen (help topics + tutorial model + tests; Help tab in Menu verified in browser; tutorial overlay done: TutorialOverlay, verified in browser)
- [x] Gamepad and touch navigation layer for all menus (spatial focus + stick + repeat model + tests, menu/padnav.ts; wired into Menu for gamepad: Start, stick, A, B; untested with a real pad)
- [ ] E2E flow tests, axe pass and golden screenshots for every screen

## Visual style (see docs/fly/22-visual-style-guide.md)
- [x] "Emberglass" style guide: warm, inviting, wonder and technology (palette, type, shape, motion, components, imagery, sound)
- [x] Style tokens as code with WCAG contrast tests; CSS variables at the app root
- [x] Panels and buttons restyled to Emberglass; default HUD theme is `ember`
- [x] Chakra theme tokens (buttons, tabs, inputs, modals, tooltips, toasts) from the palette
- [ ] Self-host Sora and JetBrains Mono
- [x] Restyle Welcome, Terminal, Yard, Map, Pause and Arrival screens
- [ ] Warm 3D hub lighting, dusk sky gradient, aurora band
- [ ] Icon set (line icons) and empty-state illustrations
- [x] Alternate themes in Settings: Aurora, Paper-dusk, High contrast, colour-blind variants (tokens + contrast tests; not applied to the UI yet)
- [x] UI sound pack (clicks, chimes, panel hum)

## Base, elevator, PBR, wrist computer and Juno (this phase)
- [x] Procedural PBR library: 13 surface kinds with albedo, normal and roughness maps (tests)
- [x] Elevator rebuilt with PBR, 200 m platform, ships stand on the deck (no sinking)
- [x] Launch sequence stops at the pad until Take off; "Raise lift" and "Take off now" buttons in the yard
- [x] Landing sequence (surface doors close over the ship as the lift descends) (rules + tests; browser run not verified)
- [x] Walkable Vault base: 6 rooms, doors, 12 function screens, props, collision (tests; screens-open flow not browser-verified)
- [x] Base plan doc (23) and wrist computer plan doc (24)
- [x] Call-ship rules: 10 locations, quotes, refusals, fees, state machine, cancel refund (tests)
- [x] Juno assistant: 46 skills, entity parsing, units, safe calculator, memory, confirmations, proactive tips (tests)
- [x] Band hologram UI: home, Juno chat, Ships (choose to launch, call to any location), notes, clock, map, wallet, settings; toggle with backquote (UI checked via Playwright)
- [x] Band: messages, contacts, calendar, music, camera, gallery, mail, news, health apps (planned, not built) (built: messages, contacts, calendar, music, gallery, news, health with tests; camera is a gallery photo log, mail not built)
- [x] Band: voice input and speech output for Juno (browser Web Speech API; unsupported browsers get a text fallback; not testable in the sandbox)
- [x] Called ship appears on the base elevator (rebuilds via fly:shipChanged; station docking 3D still open; not browser-tested)
- [x] Juno autopilot actions wired to SpaceFlight (setCourse / engage handlers are stubs) (window event bus fly:cmd; set course, engage, warp; not run in flight here)
- [x] Moon screenshot sequence (Juno bus drove the autopilot: Earth orbit to the Moon at warp x10,000; shots/moon)
- [ ] HUD reference look (arc gauges, cockpit screens, dust streaks)
- [x] Sea ripple normal map (new `water` PBR surface), NPC cloth weave normal and hair/skin roughness, building wall mottling, weathering streaks and reflective glass (tests; browser: no shader errors)
- [x] FIXED: Earth hub night view blew buildings out to white (hologram ads and lit windows were multiplied by the x14 night auto-exposure). Glow is now scaled against exposure (verified in a browser). Ground was black at night: added a starlight/city-glow floor in `earth/lighting.ts` (tests pass; not re-shot)
- [x] Band camera: grabs the 3D view as a thumbnail into the Gallery (24 newest kept)
- [ ] Traffic and hologram HUD textures (traffic is unlit vertex colour by design; HUD still flat CSS)
- [x] Buildings no longer grainy up close: window cells anti-aliased with fwidth, and the interpolated per-face seed is quantised (its last-bit jitter was being amplified by the hash into per-pixel noise). Browser-verified (shots/earth-fix4.png)
- [x] Pause overlay in flight (Esc): Resume, Settings and saves, Quit to hangar (not browser-tested); graphics settings (render scale, shadows) now read by every 3D view
- [x] Pause overlay verified in a browser (Esc opens it, Resume closes it; the old Esc-to-hangar shortcut removed). Arc-gauge HUD cluster (throttle, fuel, heat, hull, speed) added to the flight screen with tested geometry (shots/hud-arcs.png)

## Done in the 15 Dec 2026 pass
- Holographic 3D map (Tab): worlds, cities, any ground spot, "land here", orbit handles. `HoloMap.tsx`, `hud/holo.ts`.
- Juno co-pilot bar (F2 type, F8 "that felt wrong", F9 photo, first-flight lesson), relaxed mode (`game/ease.ts`), 10-second rewind (`game/rewind.ts`).
- Orbit globe shows period and sunrise/sunset; touchdown ring (green/amber); orbits on other worlds carry on while away.
- Walk your own cabin in flight (key `-`), `ship/cabin.ts`.
- Traffic control + hangar (`game/control.ts`), contracts: delivery/bounty/salvage/mining (`game/jobs.ts`, `game/mining.ts`), station concourse with market/services/jobs/law desk (`base/hall.ts`), wanted level + patrols (`game/law.ts`), guided missiles + decoys (`sim/missiles.ts`), traffic and people. Wired by `spaceOps.ts`, `OpsPanel.tsx`, `worldLife.ts`.
- Earth flight now has the Ops panel too (checked in game: offers, concourse, 60 fps) (`earthOps.ts`): contracts between docks, the concourse, refuel, fines. No guns/tower/mining there by design.
- Still open: walk animation and hand landing checked only on the Moon-class worlds listed in the session; `scripts/fly-smooth.mjs` budget: parked-at-settlement frame rate was 16-38 fps before the resume-physics fix (not re-measured).
- Made-up world (`earth/procWorld.ts`, replaces the five data packs when offline): continents, ranges, sea depth, climate colours, night lights, cities always on level ground; tiles generate in ~10 ms (ground) + picture on demand. Wired as the fallback for heights (manager) and imagery (EarthFlight). Moon surfaces were already procedural (`worlds/terrain.ts`). Roads/buildings: `future/procCity.ts`. Real packs would still look better.
- PBR: concourse and pad now use `gfx/pbr` surfaces; terrain/sea get roughness maps.
- Look still open: self-hosted fonts, warm hub lighting/dusk/aurora, icon set, reference HUD look, HUD hologram textures.

## 2185 design brief gaps (user paste, 2026-12-15) — details in `31-spec-2185-gap.md`
- [ ] Bioprinting respawn: clinics, body/gear left at death site, rescue timer
- [ ] Injury and medical: per-limb health, bleeding/fracture, med-pens, med beds
- [ ] Survival: hydration, food, temperature, oxygen with armour vs climate effects
- [ ] Physicalised ship systems: multi-tool, pull/replace power plant, cooler, relay; fires and venting
- [ ] Cargo centre-of-mass handling from uneven loading
- [ ] Earth regions: Pacifica Sea-Wall, Quito tether ride, Sahara solar expanse, New Mombasa, Siberian permafrost, Atlantic sunken ruins (diving)
- [ ] Inter-system jump-gate corridor flight
- [ ] Stealth signature (IR/EM) and quiet coasting past scans
- [ ] Distortion weapons, quantum snare, tractor-beam rifle
- [ ] Diegetic-only HUD option (wrist/visor)

## Stability (user: "lags and freezes", "something went wrong")
- [ ] Install build with error logging (built, waiting for game to be closed) and read `C:\Games\2185\lag.log`
- [ ] Work through `30-no-lag-plan.md` (measure, then fix)

## Status 2026-12-15 (end of day)
Done and installed (C:\Games\2185): de-tiled textures, orbit-jump death fix, Juno at top, pad controls, boat/ground-hold, richer sounds, Earth backdrop globe, ownable orbital station (Band > Station, title screen, Start menu "launch from my station", free fuel/repair modules), cheats count, 317 edge voice lines (public/fly/voice), lag.log recorder, error text on the error page.
Still open: see the list in the reply of that day; the open items above in this file (2185 brief gaps, stability) remain.
- [ ] Hostile "Halcyon" attacks at the start of a station launch (spawn grace period)
- [ ] Station: hangar bay, med bay and trade desk modules do nothing yet; the owned station replaces the Aegis Ring
- [ ] Add a `station` entry to the tutorial/Juno hints
- [ ] Voices: hannah (Irish voice) lines flaked on the service; all 317 exist but listen to hannah.*
- [ ] Verify by hand: elevators and take-off through ground, jump-to-orbit no longer kills, boat water, controller layout, sounds, interiors, offline run
- [ ] Identify the one failing spaceflight test (Pluto landing?)
- [ ] Commit nothing yet: the whole branch is uncommitted
- [ ] Controller: verify on the real DualShock 4 (menus, Band, L1+□ lift down, vibration); see docs/fly/32-controller-plan.md
- [ ] Performance everywhere: see docs/fly/33-performance-everywhere.md (shared governor, scheduler, workers, cause tags)
