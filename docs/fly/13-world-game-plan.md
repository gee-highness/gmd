# `/fly` — the Star Citizen-class game plan (Earth + Moon first)

Status: **design only**, written 2026-12-11 from Gee's brief. The checklist that tracks every item is `docs/fly/TODO.md` (nothing is "done" until ticked there). Binding companions that still apply: `09-physicality-charter.md` (everything physical), `12-streaming-and-loading.md` (only what is near is loaded), `10-controller-support.md`. Where this document and an older one disagree, **this one wins** for the game; the older docs stay the physics and data reference.
Numbers tagged **G** are gameplay values; **⚠** are from memory and unverified.

---

## 1. Name, pitch, honesty

**Working title: DYSON DAWN.** Alternates: Kardashev Run, Long Haul, Orbit Works, Haulstar, Ascendant Line. Pick before the store page; a siSwati/Nguni title needs a native-speaker check.
**Engine working name: UMOYA** (Nguni "wind/spirit"; check spelling with a native speaker).

**Pitch.** It is **2185** (G). Earth is a working, futuristic planet: launch cities, orbital lift lanes, a lunar industrial belt, and a half-built Dyson swarm. You are a freelance ship operator starting with a small ship and a home hangar. Haul, build, salvage, fight, smuggle or pirate your way to a fleet. First person, walk-around ships, real scale, offline.

**Why 2185 (G).** Earth-Moon logistics is routine, a Mars city exists (so Mars cargo contracts are credible), fusion torch drives are mature but not magic, Dyson-swarm construction has started, and humanity is approaching Kardashev Type I. It matches the existing "fictional high-efficiency torch" in `ships/specs.ts`, so current ship data does not need rewriting.

**Honest scope.** This is a multi-year AAA-scale build. The plan is cut into vertical slices (§19) so each slice is playable and shippable. "No updates after release" is respected by (a) all content being data in the package, (b) a long soak-test phase, (c) an update channel that exists in code but is **off by default**.

---

## 2. Requirements traceability (Gee's words → where they land)

| # | Gee asked for | Section | TODO phase |
|---|---|---|---|
| R1 | Star Citizen-like, futuristic Earth, Earth + Moon first, solar system later | §3, §5 | P5, P6, P20 |
| R2 | Realistic as Shesha; as optimised; runs on all devices | §4, §6 | P1, P3, P18 |
| R3 | APK download on `/fly`, or play online; APK preferred; no streaming | §7 | P2, P19 |
| R4 | Walk around ships, enter ships, docking platforms | §9, §10 | P8, P9 |
| R5 | Spawn beside your ship / apartment garage holding all ships | §11 | P7 |
| R6 | Underground storage, elevator lifts the ship, moving pad to launch pad, Iron Man tech | §11 | P7 |
| R7 | Console: arrows cycle ships, buy/select; only the chosen ship is loaded | §11 | P7 |
| R8 | Jobs to earn money; well-planned grind; cheats for everything | §14 | P13, P15 |
| R9 | Mission variety (transport, setup, satellites, Dyson sphere, Mars) | §13 | P13 |
| R10 | Different ship tech by future date; Star Citizen control level | §8, §12 | P4, P10 |
| R11 | Ship classes by job (cargo, satellite, war) with fuel logic | §12 | P10, P11 |
| R12 | Offline first; smart AI/NPCs; machine-learning in their operation | §15 | P12 |
| R13 | Fighter missions; pirates; player may be the pirate; hijack, black market | §13, §16 | P13, P14 |
| R14 | Own engine, Electron, NVIDIA, best it can be; reusable for future games | §4 | P1 |
| R15 | Everything right at release, no updates | §1, §19 | P18, P19 |
| R16 | Dynamic economy; consequences; law enforcement chase; recolour to evade | §14, §16 | P14 |
| R17 | Space stations of many types; dock; gravity shoes on/off; jetpack; walk inside | §9, §10 | P8, P9 |
| R18 | Low-poly-ish but good looking Blender ships that make aerodynamic/engineering sense | §6, §17 | P3, P11 |
| R19 | The PS4-controller ship (glass touchpad, 3 decks, gimbals at grips, cargo ramp) | §17 | P11 |
| R20 | Game name ideas; be creative; beat Star Citizen | §1, §20 | P0 |
| R21 | Everything in a to-do list in the fly folder | `TODO.md` | — |

---

## 3. The world (Earth + Moon v1; Solar System later)

Truth first (existing doc rules stay): 1 unit = 1 m, float64 sim, floating origin, real ephemeris, real date. **Futurisation is an overlay** on real data: the real Earth and Moon underneath, 2185 construction on top, every invented thing labelled "fiction" in the reality panel.

### 3.1 Earth (v1)
- Base: existing streamed globe (`lib/fly/earth/*`), re-sourced from **offline packs** (§7): elevation, imagery, night lights, roughness.
- **Launch Cities (hand-built hubs, 12, G):** Canaveral Gate (USA), Kourou Reach (French Guiana), Mahia Point (NZ), Wenchang Ring (China), Baikonur-Tyuratam (Kazakhstan), Sriharikota (India), Esrange Arc (Sweden), Alcântara (Brazil), Nairobi Skyport (Kenya, equatorial), Mbabane Hub (Eswatini — the Shesha tie-in, hometown easter egg), Singapore Sky Dock, Dubai Spire. Each: runway/pad field, hangar district, market, fuel farm, a skyline of procedural futuristic towers, traffic, ground vehicles.
- **Futuristic features (procedural kits, instanced):** vertical farms, maglev lines, mass-driver ramps (a long mountain-side tube), solar fields, ocean platforms, desalination towers, wind arrays, **orbital-lift tether anchors** (one tether anchor on the equator; Iron Man-style tech showcase), drone-delivery lanes, giant holographic billboards (day/night), airships.
- **Everyday world:** clouds and weather (existing gap), ocean waves and foam, ice caps, forests as instanced canopy, roads and rails from OSM, cities as OSM footprints with real heights where data exists (Shesha lesson: roof colours, instanced rooftop clutter, per-town palette).
- **Night side:** real city lights (night pack), aurora, lightning storms visible from orbit.

### 3.2 Moon (v1)
- Base: NASA LRO LOLA DEM + LROC WAC mosaic (public domain) via offline packs; crater-aware detail synthesis below pack resolution (fractal craters with real statistics), boulders and regolith instanced, dust kicked up in clean ballistic arcs (no air), long hard shadows, earthshine.
- **Sites (G):** Tranquility Base (protected heritage site, no-fly buffer, readable plaques, hard penalty for landing in the buffer), Shackleton rim (ice-mining colony), Selene City (main lunar hub, domes and tube-cities), Far-Side Array (radio telescope field), Mare Mass Driver (launch rail to orbit), Helium-3 strip mine, Apollo/Chang'e/Luna historic sites (real positions, ⚠ verify), a pirate hideout in a far-side crater, crashed-ship salvage fields.
- Lunar gravity, no atmosphere: existing patched-conic/vacuum sim.

### 3.3 Orbit and space (v1)
- **LEO ring station "Aegis Ring"** (rotating habitat, true spin gravity inside), **GEO Hub**, **L1 Gateway** (refuel/transfer), **Lunar Orbit Station "Pharos"**, **Tether Terminal** (top of the orbital lift), **Shipyard Drydock**, **Debris Belt** (Kessler-lite field for cleanup missions), **Helios Collector Yard** (where the Dyson swarm elements are assembled and released), **Fuel Depot**, **Black-market rock "Grey Anchor"** (a hollowed asteroid parked near L4 — pirate base).
- Space stations: see §9.

### 3.4 Later worlds (planned, not v1)
Mars (city, thin atmosphere, Phobos), asteroid belt, Jupiter/Saturn moons, Mercury (Dyson swarm foundry), the Sun (swarm collectors). Data structures in v1 must already take a `BodyCore`/`BodyDetail` (from `04-roadmap-tickets.md` F1) so adding worlds is data work, not engine work. **Mars-bound contracts exist in v1** as "Mars Line" departures: you load cargo onto the Mars-line freighter at Pharos/GEO and it leaves, with a reward and a story hook; the Mars world is v1.5.

---

## 4. Engine: UMOYA (own engine, honest design)

**Decision.** Own the *game layer* (ECS, sim, streaming, physics frames, AI, audio, save, data, tools); **do not write a renderer from scratch**. Build on three.js (already used by Shesha and `/fly`) behind an `Renderer` interface with two backends: **WebGL2 (baseline, runs everywhere)** and **WebGPU (optional, desktop/high-end Android)**. Reason: a from-scratch renderer costs years and buys nothing a player sees; the engine's value is the sim and the pipeline.

**NVIDIA.** In a browser/Electron/WebView there is no DLSS/RTX API. What *can* be exploited: WebGPU compute (GPU culling, particle/cloth/water compute, clustered lights), `ray-query`-free tricks (screen-space GI, baked probes), TAA with sharpening, hardware instancing, and a temporal upscaler (FSR1/CAS-style in-engine). If maximum NVIDIA features (DLSS, ray tracing) become a hard requirement, the realistic path is a native Godot or Unreal build of the same data; record this as an **ADR** in P0 so the decision is deliberate, not accidental.

**Packaging (same as Shesha).** One static web build → web (PWA), **Electron** (Windows/Linux/macOS, NVIDIA GPU preference flags: `--use-angle=d3d11`/`--enable-unsafe-webgpu`, high-performance GPU hint), **Capacitor Android APK**. Release via GitHub Actions on tag (copy `shesha/.github/workflows/release.yml`).

**Repo layout (decision).**
```
packages/umoya/        framework-free TS engine (no React, no Next)
  core/    ecs, scheduler, time, events, rng(seeded), fixed-step loop, logging
  math/    float64 vec/quat/mat, floating origin, frames (ECEF, body-fixed, ship-local)
  sim/     orbital, flight, thrusters, power/heat, damage, aerodynamics
  physics/ rigid-body (Rapier WASM) + physics grids for moving interiors
  render/  Renderer iface, three backend, materials, post stack, LOD, instancing, culling
  world/   quadtree terrain, packs reader (PMTiles/own), streaming/residency (doc 12)
  ai/      behaviour trees, utility AI, GOAP, ONNX policies, perception, squads
  econ/    commodities, markets, production chains, price propagation
  audio/   WebAudio graph, physical sound sources, spatial mixing
  input/   gamepad layer (existing lib/input), KB/mouse, touch, remapping
  save/    slots, migrations, cloud-free export/import
  ui/      HUD/holo toolkit (canvas/DOM), console-in-world UI
  tools/   pack builders, Blender exporters, validators, profilers, headless runner
games/fly/              the game: data (JSON/TS), missions, ships, worlds, scenes
apps/web/               Next.js /fly = launcher, downloads, play online (dynamic import)
apps/desktop/           Electron shell     apps/android/   Capacitor shell
```
Existing `src/lib/fly/*` moves into `packages/umoya` and `games/fly` in P1 with the tests preserved (move, don't rewrite). `apps/web` is the current Next site.

**Engine rules (binding).**
1. Fixed 120 Hz physics/sim step, variable render; deterministic given seed + inputs (enables replays, tests, AI training).
2. Float64 for world state; render in camera-relative float32 (floating origin, existing).
3. **No per-frame allocation** in hot paths (lint rule + allocation test).
4. Everything streamed obeys doc 12 residency; every asset has a byte cost in a budget.
5. Every system has a headless mode (no GL) so tests and AI training run on a laptop/CI.
6. Data-driven: ships, parts, commodities, missions, factions, sounds are data files with schemas + validators; no content hard-coded in systems.
7. Tiered quality is a runtime setting AND a build artifact (§6).

---

## 5. Realism and optimisation (the Shesha lessons, applied)

What Shesha does that carries over: a **world-prep pipeline in scripts** (OSM + elevation → Blender → compact binary chunks), **procedural materials/markings** instead of photo textures, **CC0 assets** with a `CREDITS.txt`, **instanced clutter**, a **frame-time governor**, PWA precache (~110 MB), Electron/Capacitor releases, a `REALISM_IDEAS.md` impact/effort table, and a fidelity-tier scheme (T0 hand landmarks, T1 brand templates, T2 archetypes, T3 generic). We reuse all of it:

- **Fidelity tiers for hubs:** T0 hand-modelled landmarks per launch city (≤ 1.5k tris each, instanced parts), T1 corporate hangars/towers (parametric templates), T2 archetypes, T3 generic towers.
- **Look:** PBR with a restrained palette, filmic tone map, soft shadows (cascaded), SSAO, bloom, light shafts, atmospheric scattering (existing sky shader), volumetric clouds (cheap raymarch, low tier = billboards), screen-space reflections on glass/water (low tier = cube probe), heat shimmer, motion blur (physical shutter), lens effects only from real bright sources.
- **Ships:** "low-poly-ish but premium": hard-surface modelling with bevels, baked AO/curvature, trim sheets + decals, emissive panels, 3 LODs + impostor, interior as separate cell streamed on proximity.

---

## 6. Run on every device (the tier system)

| Tier | Target | Renderer | Resolution | Shadows | Clouds | Terrain tile mesh | Crowd/traffic |
|---|---|---|---|---|---|---|---|
| T0 Potato | 2019 low-end Android, 2 GB RAM | WebGL2 | 0.5–0.7× | none (blob) | billboard | 16×16 | tiny |
| T1 Phone | mid Android/iPhone | WebGL2 | 0.7–1× adaptive | 1 cascade, 1k | billboard + 1 layer | 32×32 | low |
| T2 Laptop iGPU | thin laptops | WebGL2/WebGPU | 1× | 2 cascades | raymarch low | 64×64 | med |
| T3 Desktop | GTX/RTX mid | WebGPU | 1× + TAA | 3–4 cascades | raymarch high | 96×96 + displacement | high |
| T4 Enthusiast | RTX 40/50 | WebGPU | up to 1.5× + TAA | 4 cascades + contact | full volumetric | adaptive | max |

- **Auto-tier** by a 10-second benchmark scene on first run + continuous governor (existing: 0.45×…device ratio) + thermal/battery guard on phones.
- **Budgets (G, enforced by tests in P18):** T1 ≤ 150 draw calls, ≤ 600k tris on screen, ≤ 400 MB GPU+JS memory, 30 fps floor; T3 ≤ 400 draw calls, ≤ 3M tris, 60 fps.
- **Techniques:** meshopt + KTX2/Basis textures (≈4–8× smaller VRAM), GPU instancing for everything repeated, hierarchical LOD + impostors, occlusion by portals for interiors, static batching, texture atlases, shader permutations compiled in a loading phase (no hitching), workers for terrain/AI/economy, OffscreenCanvas where available, object pooling, `requestVideoFrameCallback`-free pacing.
- **Frame pacing:** never let a stream stall the render thread; upload ≤ N KB of textures/frame (existing budget code).

---

## 7. Offline-first packaging and the APK page

**Rule: after install the game never needs the network.** The existing network tile streaming becomes "pack reading from local files"; the network providers remain only as a dev fallback.

### 7.1 Packs (built offline by scripts, not at runtime)
| Pack | Content | Resolution target (G) | Size estimate ⚠ |
|---|---|---|---|
| `earth-dem` | global elevation | 90–250 m global, 30 m around 12 hubs + 10 landmark regions | 150–350 MB |
| `earth-img` | satellite imagery (licence-checked source: Sentinel-2 cloudless (CC BY 4.0) or NASA Blue Marble + hub-area pass), compressed KTX2/WebP | ~250 m global, ~10 m around hubs | 250–500 MB |
| `earth-night/roughness/landcover` | night lights, water mask, ESA WorldCover classes (drives forests/fields) | coarse | 40–80 MB |
| `earth-vec` | OSM roads/rails/buildings for hubs only (compact binary) | hub-area | 40–100 MB |
| `moon-dem` | LOLA DEM | ~118 m global, 20–30 m polar + sites | 60–150 MB |
| `moon-img` | LROC WAC mosaic | ~100–200 m | 60–120 MB |
| `ships/models/audio/ui` | glTF (meshopt), KTX2, Opus audio | — | 150–300 MB |
- **APK variants:** **Full** (≤ ~1.2 GB ⚠ so it stays under GitHub's 2 GiB release-asset limit and Android install headroom) and **Lite** (≤ ~350 MB: global coarse + 3 hubs + Moon coarse). Both play the same game. Play Store would need AAB + Play Asset Delivery (not needed for sideloading; decide at P19).
- **Licence gate:** every source recorded in `CREDITS.txt` with licence and date; anything not clearly redistributable (e.g. Google/Bing imagery) is **not** packed. NASA/USGS/ESA/Copernicus data fine with attribution.
- **Build tool:** `packages/umoya/tools/pack-*` (PMTiles-compatible container; existing `public/packs/*.pmtiles` and `lib/fly/pack/*` are the starting point). Pack integrity: manifest + SHA-256 per file, verified on first launch.

### 7.2 The `/fly` page (user-facing)
- Hero: Play online (primary on desktop) / **Download for Android (APK)** (primary on Android UA) / Windows / Linux / macOS, each with version, size, SHA-256, install steps, "what's the difference" (Full vs Lite, online = streams packs once then caches via service worker).
- Links go to `https://github.com/gee-highness/<game-repo>/releases/latest/download/…` (same pattern as Shesha).
- "Install the PWA" prompt; offline status indicator; system-requirements check (WebGL2/WebGPU test, RAM hint) and tier recommendation.
- APK safety notes: unknown-sources instructions, signed with a persistent release key (key stored outside the repo; **never commit the keystore**).

---

## 8. Technology era (2185) — ship drive families (G)

| Family | Use | Why it exists | Notes |
|---|---|---|---|
| Ion/Hall + solar-electric | satellites tugs, slow cargo | extreme efficiency, tiny thrust | long transfers, cheap |
| Nuclear thermal | mid cargo, Earth–Moon shuttles | good thrust and Isp | radiator panels visible |
| **Fusion torch** (existing) | all player ships | high thrust and Isp | the baseline in `specs.ts` |
| Antimatter-catalysed fusion | big haulers, warships | highest thrust power | glowing magnetic nozzles, hot |
| Beamed sail / mag-sail | automated freight | zero propellant | NPC traffic only, visible sails |
| Orbital-lift tether | Earth→orbit cargo | no propellant | **Iron-Man showcase**; NPC cargo pods; player can ride/hook |
| Lane jump ("fold lane") | inter-body transit compression | gameplay stand-in for time warp; interdictable by piracy | existing speed tiers, gated by readiness (doc 12) |
Everything else (shields, railguns, lasers, missiles, point-defence, drones) is chosen so each has an engineering reason and a trade-off (§12).

---

## 9. Stations, docking, walking, jetpack (R4, R17)

**Station types (G):** ring habitat (spin gravity), spoke-and-hub hub, industrial truss yard, tether terminal, refuel depot (tank farm), shipyard drydock, orbital market, naval outpost, medical station, scientific lab, hollow-asteroid black market, derelict (salvage), lunar surface base, lunar tube-city, Earth ground spaceports with towers.

**Docking (three ways, per ship size):**
1. **Hard dock** (docking ring/collar, magnetic latch) for station ports.
2. **Landing pad** with clamps/gantry for surfaces and platforms (landing, gear, pad lights, **pad autopilot** option).
3. **Hangar bay** (fly into a bay, pressurise, magnetic floor).
Dock requests go through a traffic controller NPC (queue, lane lights, flight-plan). Autopilot dock is a toggle; manual dock gives bonus rep/time and is the "good pilot" path.

**On foot (first person):**
- **Gravity boots** toggle: ON = magnetic grip, walk on any station/ship surface, local "down" = surface normal; OFF = float.
- **Jetpack/EVA pack:** 6DOF RCS, small propellant, thermal limit, tether line, auto-stabilise, hand-hold grapple.
- **Physics grids** (Star Citizen term, our own implementation): each ship/station has its own local frame; the player simulated in that frame, so walking in a moving ship is rock-steady; crossing a threshold changes the grid (airlock/door/ramp). Large ships (our PS4-style ship, Meridian) = walkable; small ships (Kestrel) = canopy open/close and climb in.
- Pressure model: airlocks cycle, depressurisation is physical (suit timer, hull breach whistles, decompression flings loose objects).
- Interaction: first-person raycast "use" (hold/tap), contextual prompts, controller-friendly radial menus, mobile touch targets ≥ 48 px.

---

## 10. Ship interiors (the walk-around contract)

- Each interior is a **cell graph**: rooms/portals; only the occupied cell + neighbours render (portal culling); the rest are baked lighting proxies.
- Interiors are modelled in Blender with **modular kits** (corridor, hatch, ladder, lift, console, bunk, locker, cargo rack, galley), baked AO, trim sheets, emissive strips — so size stays small and consistent.
- Functional props: doors, hatches, lifts, ladders, seats (sit → camera/controls handoff), consoles that really operate systems (power, fuel, cargo bay doors, lights), cargo that physically sits on racks/ramp and can shift under thrust (secured vs unsecured).
- Hero ship interior budget (G): ≤ 250k tris, ≤ 64 MB textures at T3, ≤ 24 MB at T1.

---

## 11. Home hangar, garage, ship selection (R5–R7)

**The Vault (home hangar) — spawn point.** On a new game and on every load (unless the player enabled "resume where I left", G default OFF) you spawn standing on a mezzanine in your **apartment-hangar complex** at the nearest launch city (start: Mbabane Hub or the Earth place chosen at new game).
- **Underground bays** hold every owned ship as *data only* (name, paint, damage, loadout, fuel). **No ship mesh is loaded until chosen** (budget + R7).
- **Selection console** in first person: holo-console with ◄ ► arrows (click/press, controller D-pad, touch), shows the *one* currently selected ship's hologram (LOD0 streamed on demand, previous disposed), stats cards (class, cargo, range, Δv, weapons, crew, tech family), paint/loadout editor, **Buy** (if not owned) or **Select/Launch**.
- **Automation sequence (Iron Man tech, G):** select → console lights → floor hatch warns → **elevator lift** raises the ship from underground bay, hatch plates retract, robotic arms (original designs) check hull, fuel lines retract, **transfer sled/magnetic pad** carries the ship along a rail to the **launch pad**, roof iris opens, gantry arms release, countdown, launch. Ship return: reverse (auto-park request from orbit/anywhere, "recall to Vault" costs credits + time; free if stored at a Vault).
- **Vault tiers (progression):** apartment hangar (1–3 bays) → depot (more bays) → fleet hall → orbital Vault at a station. Each upgrade is a purchase/mission reward.
- Streaming: Vault cell + one ship at a time; sequence animations are timeline data (no physics), cheap on T0.
- Where do parked ships persist? At the **Vault**, or wherever you left them (with a recoverable marker). Death/destruction: insurance claim returns the hull at the Vault after a timer (G); cheats can shorten it.

---

## 12. Flight model and ship systems (Star Citizen-level control, R10–R11)

**Flight (6DOF Newtonian + assists):** coupled/decoupled toggle, velocity-limiter ("cruise"), boost/afterburner (heat + fuel cost), strafe/vertical thrusters, precision mode, **IFCS-style assists** (hold heading, auto-level, auto-land, matched velocity, speed limiter), mouse-flight (virtual joystick), full gamepad (DS4 existing), joystick/HOTAS later, mobile virtual-stick with assist ON by default. Thrusters are individual (per-thruster position/direction/force) so torque is emergent (existing pods work becomes real torques).

**Ship systems (all physical, per charter 09):** power plant ↔ power distribution ("power triangle": weapons/shields/engines), heat & radiators (heat is the limiter in vacuum), signatures (IR/EM/cross-section — stealth is a choice), fuel & mass flow (existing Tsiolkovsky), cargo mass shifts CoM, RCS, landing gear, shields (directional quadrants), armour per section, **component damage** (engines, tanks, coolers, thrusters degrade; fires; leaks; depressurisation), repair (EVA + tools), ship computer (target tracking, nav, docking guidance), scanner/ping (active/passive), comms.

**Ship classes and why (a ship must make sense for its job):**
| Class | Job | Design reason | Example |
|---|---|---|---|
| Scout / courier | light parcels, survey | low mass, high TWR | **Kestrel** (existing) |
| Shuttle | people Earth↔Moon | moderate cargo, shielded passengers | Wayfarer light |
| **Freighter (light/medium/heavy)** | cargo | big tanks, big cargo bay, rear ramp, tow-hooks, low TWR, long burn | **PS4-pad hauler** (§17), Wayfarer |
| Tanker | refuel | huge propellant, boom/drogue | Pump-class |
| Satellite tender | deploy/repair sats | dispenser rails, robotic arm, precise RCS, long loiter | Tender-class |
| Construction tug | build stations, swarm | arms, welders, heavy RCS, truss rails | Foundry-class |
| Salvage / tug | salvage, towing | grapples, cutting arms, cargo scoop | Scrapper |
| Miner | ice/He-3 | drills, ore bays, crushers | Delver |
| Medevac/SAR | rescue | med bay, fast burn, docking collars | Lifeline |
| Fighter | combat | small, agile, weapons, light armour | Hornet-class |
| Gunship/Corvette | escort, boarding | turrets, medium armour | Warden |
| Interdictor | piracy/law | catches ships mid-lane | Snare |
| Expedition ship | long range | big range, labs | Meridian (existing) |
| Stealth runner | smuggling | low signature, small bay | Ghost |
All names are placeholders; **all designs original**. Each class carries a spec block in `games/fly/ships/*.json` (extends `ShipSpec`), with fuel/range/cargo checks so a mission can say "needs cargo ≥ 40 t and Δv ≥ 3 km/s" and the UI shows which owned ships qualify.

**Combat:** ballistic + energy + missile weapons with projectile travel time, lead indicator, turret arcs, point defence, EMP, boarding (hijack: breach, take helm, take cargo), flares/decoys, damage model, heat-limited energy weapons, ammo as cargo.

---

## 13. Missions (R9, R13) — a future engineer's job board

Mission = data: `{id, giver, region, class, requirements(ship, rep, license), steps[], payout, risk, time, fail/abort, consequences, unlocks}`; generated from templates with seeded parameters + hand-authored story arcs. **Mission categories (all v1 unless marked):**
1. **Cargo transport:** Earth→Moon, Moon→Earth, Earth↔station, Moon surface routes, bulk/liquid/hazmat/fragile/perishable/classified; **Mars Line** loads (hand-off at departure, story payoff) (v1), full Mars delivery (v1.5).
2. **Satellite work:** deploy constellations to exact orbits, retrieve dead sats, repair/refuel on orbit, debris-cleanup (capture, de-orbit).
3. **Construction & setup:** assemble stations, install solar farms, aim/align the mass driver, lay lunar power lines, set up telescopes, build lunar landing pads, deploy habitat modules, weld truss, **Dyson swarm: build/launch collector elements (global progress meter that changes the world: Sun-side Dyson arcs become visible, power-price drops in the economy)**.
4. **Engineering/utility:** repair a damaged tether, change a coolant loop, realign a solar array, EVA repairs, survey and map, drill-core sampling, beacon placement.
5. **Rescue & medical:** SAR, medevac, escort passengers, tow a disabled ship.
6. **Salvage & mining:** derelicts, wrecks, ice, helium-3, regolith, black-box recovery.
7. **Security (legal):** patrol, escort convoys, bounty hunting, intercept smugglers, defend stations from pirates, inspect cargo.
8. **Crime (player may choose):** hijack cargo, interdict freighters, smuggle contraband, steal, sabotage, run a protection racket, **pirate base** raids; sell loot to the black market/fences (§14).
9. **Tourism/racing/exploration:** sightseeing tours, orbital races (ring gates), lunar rim races, record-time challenges, exploration discoveries.
10. **Story arcs (3 for v1):** (a) *First Ship* (tutorial → first fleet), (b) *Swarm Heirs* (Dyson swarm, corporate intrigue), (c) *Grey Anchor* (crime syndicate, faction choice). Branching: legal path, criminal path, or mixed; no forced good guy.

---

## 14. Economy, progression, cheats (R8, R16)

**Dynamic economy (offline sim, deterministic):**
- ~60 commodities (food, water, H₂O ice, He-3, metals, alloys, electronics, fuel types, medicine, luxury, weapons, contraband, scrap, ship parts, swarm components...).
- Each station/city has **production/consumption, stock, price curve, demand modifiers**; prices propagate along routes with latency; events (strike, launch accident, solar storm, war, swarm milestone) shift supply/demand; **player trades move prices** (sell 500 t → price falls locally, recovers over time); markets stay solvent (no infinite money loops — automated "arbitrage exploit" test in P13).
- **Offline catch-up:** when the player was away (or time-warped), the economy sim fast-forwards in chunks with bounded error (documented, tested).
- Factions (G): Terran Authority (law), Lunar Combine, Helios Collective (swarm builders), Orbital Freight Guild, Grey Anchor Syndicate (crime), Independent Free Pilots. Reputation per faction with consequences: prices, access, hostile/friendly NPC fleets, mission offers.

**Grind curve (G, target numbers for test rigs):** start with Kestrel and 5,000 cr. First 5 missions ≈ 45 min → 30k cr. First hauler (~250k cr) reachable in ≈ 2.5–3 h of mixed play. Mid tier (~2M) ≈ 12 h. Top tier (~25M) ≈ 40–50 h. No grind walls: each tier has 3+ mission types that pay well; "payout ÷ real minutes" is tuned by a simulation harness (P13) so no single exploit outperforms the intended band by > 25 %.

**Cheats & sandbox (R8):** an in-game **Cheats panel** (Settings → Sandbox) with: add credits, unlock all ships/parts/paints, free ship purchase, unlimited fuel/ammo, no damage, no heat, skip mission step, teleport anywhere/to any station, spawn any ship at any pad, set time/date, set weather, set economy event, clear wanted level, set faction rep, instant Vault upgrades, fast-forward economy, spectator/free camera. Using cheats flags the save "sandbox" (achievements stay but marked) — never blocks play. Also a console (`~`) with the same commands and a documented command list.

**Law & consequences (R16):**
- Crime events (assault, theft, piracy, illegal cargo, trespass, no-fly zone, heritage-site damage, killing) create **crime reports** with: location, time, **witness evidence** (who saw it: NPC ships, stations, cameras, satellites), **description accuracy** (ship class, paint colour, transponder ID, silhouette).
- Description spreads with delay and degrades (comms range, jammers). Law NPCs **investigate**: they hunt for the *described* ship (class + colour + transponder); the player can **repaint, swap transponder (illegal, black-market), change signature, hide in dead space, dock at lawless stations** to break identification. Witness-less crime = no report (still scanned cargo risk).
- Wanted levels (0–5) with graduated response: warning scan → fine → chase → interdiction → armed pursuit → bounty hunters. **Bounties** persist per faction/jurisdiction; pay-off at courts/ fences; jail replaced by a fine + confiscation (no dead-end).
- **Black market:** fences buy stolen cargo at discount, ask for provenance (hot cargo lowers price/raises heat), smuggling lanes, inspection checkpoints with scan chance depending on signature and shielded-hold components.
- **Player as pirate:** interdict (target in lane jump), demand cargo (hail), NPC freighters choose to comply/flee/fight based on personality + armament; boarding and hijack; sell at Grey Anchor; reputation with Syndicate rises as law faction falls.

---

## 15. AI and machine learning (offline, R12)

**Principles:** AI must be convincing, cheap, deterministic, inspectable. Layers:
1. **Ambient life (all NPCs):** schedules, needs, routes, crowd flow on stations/cities (instanced crowd, level-of-detail AI: full only within interest radius, abstract "sim LOD" elsewhere with statistical traffic so the economy still has ships moving).
2. **Decision layer:** utility AI chooses goals (trade, patrol, escort, flee, pirate), **GOAP** plans (get fuel → load → fly → dock → sell), **behaviour trees** run tactics.
3. **Learned policies (ML):** small neural nets (≤ 1 MB each, ONNX/WebGL/WASM inference, run in a worker, batched) for: **dogfight steering and evasive manoeuvres** (trained with RL/imitation in the headless sim against scripted adversaries then self-play), **docking/landing controller**, **formation flying**, **projectile-lead/aim noise by skill**, **traffic route choice** (learned from simulated markets). Each ML policy has a scripted fallback so determinism/failure never breaks the game; an "AI skill" slider scales noise and reaction delay.
4. **Perception:** limited sensors (line of sight, IR/radar signature, comms), memory, rumours (feeds law system §14), personality traits (greed, courage, loyalty) as numbers influencing decisions.
5. **Conversation (offline):** authored dialogue trees + grammar-based barks, context-aware (faction, rep, weather, events). **Optional "Local Mind" tier** (T3+/Electron only, user-enabled): a small quantised on-device language model for flavour chatter, strictly sandboxed (no gameplay authority), off by default; APK does not include it.
6. **Training pipeline (laptop with NVIDIA, Python/PyTorch → ONNX):** `tools/ai-train/` with the headless sim as the environment, seeds, curriculum, evaluation scenarios, regression thresholds (win-rate, collision-rate, fuel use) checked in CI; model files versioned with hashes and a provenance log. No online services at runtime.
7. **Safety:** AI cannot cheat on physics (same thrusters, same fuel), budgets per frame (max inferences/frame), graceful degradation on T0.

---

## 16. Audio, UI, accessibility, localisation

- **Audio:** physical sources per charter 09: engine sound from real thrust/ṁ, vacuum = hull-borne sound only (inside the ship you hear vibration, outside silence), radio chatter with comms filters, station PA, Opus streams, dynamic score (adaptive layers), ear-safe limiter.
- **UI:** diegetic-first: HUD on the glass, holo consoles, wrist computer; settings reachable everywhere; full-screen, hide-HUD (existing `I`).
- **Accessibility:** colour-blind-safe palettes, subtitles + speaker names, size scaling, remap everything, one-handed mode, motion-sickness options (FOV, horizon lock, reduced shake/blur), screen-reader labels on menus, hold-to-toggle options.
- **Localisation:** string tables from day one (English first; siSwati/isiZulu later), no strings in code.

---

## 17. The PS4-controller ship (R19) — design brief

Working name **"Wayhaul PAD-1"** (placeholder; there is already a Wayfarer in the roster). Inspired by the *silhouette* of a gamepad; **no Sony branding, no PlayStation symbols, no sticks/buttons** (Gee: remove them). The uploaded FBX/PNG textures are **reference only**: licence unknown, not shipped; trace the silhouette in Blender and model an original hull.

**Scale (G).** Real controller 161 × 100 × 57 mm; at ×300 → **span 48 m × length 30 m × height 17 m**. Gee's "front lip hanging over ≈ 2 m" is the glass canopy's overhang (consistent with this scale). Mass ~600 t dry (G), ~900 t fuelled; crew 4–6, cargo 180 t (G).

**Mapping the parts (what the controller shape becomes):**
| Controller part | Ship part | Reason it flies |
|---|---|---|
| Touchpad (black slab) | **Glass bridge canopy** (curved transparent aluminium, 3 m clear), everyone on the top deck sees out | structural ribs between panes; sun/shade electrochromic tint |
| Light bar (blue) | **Navigation/status strip**: blue = docked/ok, amber = alert, red = hostile; also a real nav light and **docking/collision strobe** | not a seat; it's a legally-required running light and a communications beacon |
| Front lip overhanging the glass | **Sensor/armour visor** over the canopy (~2 m drop): radar, optical, comms antennas, glare shield, micrometeoroid shield | protects the glass |
| Body shell | Main hull, three decks, radiators folded flush into the shoulders | |
| Left/right grips (black ends) | **Two gimballed main thruster nacelles** (the black grips); seen from above they are the gimbal housings; each swivels ±25° pitch/yaw (like TVC) giving thrust vectoring + roll | engines at the widest points = best torque lever arm |
| Rear edge / expansion port | **Cargo ramp** — the whole rear panel lowers like a loading ramp (Gee's "opens going down"), with winch and tie-down rails | |
| Sides near the back | **Fuel/propellant tanks** (long cylindrical tanks in the shoulders near the grips, close to CoM near the engines) | mass near the thrust line reduces slosh-torque, protects the crew from the engines |
| Underside | landing legs (4, long-stroke, wide stance), belly cargo hardpoints, docking collar (ventral), service hatches | |

**Decks (3):**
1. **Deck A (top, glass):** bridge. **Pilot and co-pilot sit forward-centre in the glass**, seats on a shallow dais so pilots see both the nose and the horizon over the visor lip; navigator/engineer stations left/right, captain's station behind; holo-table; panoramic view for everyone. *(Gee's question: captain on the blue part or in the glass? → **in the glass**: the light bar is a lamp, not a seat; sitting at the front of the glass gives the best sight-lines and the physical risk is covered by blast shutters that drop over the glass on re-entry/combat.)*
2. **Deck B (middle):** crew quarters, galley, medbay, airlock, workshop, ladder/lift to A and C, EVA suit lockers.
3. **Deck C (bottom):** cargo bay (ramp), two cargo lifts to B, engine-room access, tanks plumbing, ventral docking airlock.

**Engineering sanity checklist (use for EVERY ship, P11):**
- thrust axis passes close to the centre of mass; gimbals give pitch/yaw authority; roll via differential/gimbal + RCS
- RCS clusters at the extremities; radiators placed edge-on to the thrust; heat has a path out
- tanks shield crew from the engines, CoM stays stable while propellant burns (tank layout symmetric)
- landing legs sized for max landing mass at lunar and Earth gravity (existing `maxVz`)
- re-entry: heatshield belly or rely on the torch for propulsive landing (G: Earth ops use propulsive/aero VTOL, not ballistic re-entry — document per ship)
- aero: Earth ascent behaves as a lifting body; vacuum-only features (wide radiators) fold flush in atmosphere
- cargo ramp clears engines; vent paths away from windows
- pilot sight-lines checked with an eye-point cone render
- Written "How it flies" paragraph per ship in the spec (Gee: "I need it well thought of").

**Blender pipeline (runs on Gee's laptop; each session):**
1. Collect references (3 images + silhouette), set scale grid in metres (1 BU = 1 m).
2. Block-out in primitives, **review with a side-by-side screenshot and the checklist**.
3. Hard-surface model with bevels, modular kits (panels, hatches, rails), glass as separate material.
4. Interior kits (corridor/room modules) per deck, collision proxy meshes, nav-mesh hint nodes.
5. UV + trim sheets, bake AO/curvature, KTX2 export, LODs (LOD0 ≈ 60–90k tris exterior, LOD1 20k, LOD2 5k, impostor), interior cells as separate glTF.
6. Export glTF with named empties for: engines (+ gimbal pivot), RCS, hardpoints, seats, doors, lights, cargo ramp hinge, camera eye-points, docking ports, landing pad contact points. A validator (`tools/ship-validate`) checks names, scales, polycount, material count, collision proxy presence, and "empty exists for every spec thruster".
7. Review in the in-engine hangar viewer, adjust.
Blender scripts (`tools/blender/*.py`) automate: scale checks, naming, LOD generation, export; they live in the repo so each session is reproducible.

---

## 18. Quality, test and verification

Extends `07-test-matrix.md`.
- **Unit:** every pure module (economy, law, flight, pack reader, mission generator) with property tests; existing test discipline stays.
- **Sim regression:** headless scenario suite (orbit insertion, Moon landing, dock, ascent, combat, pursuit) with golden numbers.
- **AI evaluation:** scenario win-rates, collision rate, fuel use thresholds in CI.
- **Economy soak:** 1,000 simulated game-days, assert no runaway inflation/exploit > 25 % band.
- **Performance gates:** frame-time and memory per tier measured on real devices (low-end Android, mid phone, iGPU laptop, RTX desktop) — the sandbox cannot do this; checklist in P18.
- **E2E:** Playwright for the web build; Electron smoke; Android smoke on a real device/emulator; APK install test; offline test (airplane mode) is a **release gate**.
- **Soak/fuzz:** 8-hour idle/fly-around soak (leaks), save-file fuzzing, input fuzzing.
- **Release gate:** since there are no updates, nothing ships until P18 + P19 checklists are all ticked.

---

## 19. Delivery slices (each playable)

| Slice | Playable result |
|---|---|
| S1 "Vault + Kestrel" | spawn in the Vault, elevator sequence, launch pad, fly Kestrel on offline Earth |
| S2 "To the Moon" | orbit, lane jump, Moon landing, first cargo mission, economy v0 |
| S3 "Walk the ship" | PS4-style hauler, walkable interior, stations, docking, gravity boots, jetpack |
| S4 "Careers" | mission board (cargo/satellite/construction), progression, cheats, save |
| S5 "Outlaws" | combat, pirates, law, black market, recolour/transponder |
| S6 "Alive" | ML AI, dynamic economy v1, factions, full audio |
| S7 "Ship-shape" | tier optimisation, all devices, APK/Electron/PWA release candidates |
| S8 "Gold" | soak, polish, accessibility, localisation, release |
| S9+ | Mars, asteroid belt, outer system, Mercury/Dyson foundry |

---

## 20. Risks and honest notes

- Scope is enormous; slices and the "data over code" rule are the mitigation.
- Browser-class engine caps peak visuals vs native; the tier table says exactly what is lost on T0–T2.
- Pack sizes drive APK size; Lite exists for that.
- Licensing of data and models must be logged (CREDITS) before pack build.
- A solo/Claude pipeline for Blender is slower than modelling by hand; ships are reviewed visually every step.
- Everything numeric about real places remains ⚠ until verified (existing rule).
