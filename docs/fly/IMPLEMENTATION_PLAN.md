# `/fly` implementation plan and status (2026-12-11)

Source of truth for scope is `TODO.md` (P0–P20) and `13-world-game-plan.md`. This file says **what is built, what is next, and what cannot be built in a code-only sandbox**, so nothing is lost. Decision: **evolve the existing `/fly` game**, do not rewrite it.

## Design rules for every screen (UI/UX + holograms)
1. **Everything is a hologram.** Every 2D panel uses `components/fly/HoloStyles.tsx` (`.holo`, `.holo-corners`, `.holo-text`, `.holo-btn`): translucent cyan projection, glowing edge, corner brackets, scanlines, slow sweep, faint flicker. Effects sit behind text so contrast stays high; motion stops under `prefers-reduced-motion`.
2. **In the world too.** Hologram screens (surface code 3 in `earth/future/facade.ts`): billboards on ~1 in 6 towers and a large screen on every Launch Dock; real thin prisms, so their hitboxes match what is drawn.
3. **UX bar:** one primary action per screen; keyboard + touch (44 px targets); readable at a glance in flight; plain-language errors; nothing modal in flight except crash recall; every setting reachable; credits always one tap away; reduced-motion and contrast respected; first launch asks only callsign + home.
4. **Honest scale and honest data:** procedural cities are labelled by the year (2185); data credits live behind the Credits button.

## Status by phase
| Phase | Built (tested) | Next (buildable here) | Needs outside the sandbox |
|---|---|---|---|
| P0–P1 engine | existing three.js engine, floating origin | package split, perf budgets | Electron/NVIDIA packaging, real-GPU profiling |
| P2 packs | — | pack format + loader for vector city packs | downloading real OSM/elevation (network) |
| P3 rendering | facade shader, instanced cars, holo shader, LOD by cells | impostors for far skyline, night quality tier | GPU measurements on devices |
| P4 physics | ECEF sim, camera fix, hull/roof/car collision | ship-vs-ship, debris | — |
| P5 Earth | 160 cities, procedural 2185 skylines, docks, regional styles, tether anchors, arcologies, holo screens | maglev/farms kits, ocean platforms, airships, street traffic, cars-on-ground | real vector data |
| P6 Moon | transfer pricing (Hohmann, windows) | Moon terrain from analytic craters, base kit | LOLA elevation data |
| P7 Vault | **Vault terminal (fleet select/buy/sell, jobs, market, status, console)**, welcome/start hub, saves | 3D underground hangar scene, elevator, rail sled, launch pad cinematic | — |
| P8–P9 stations/on-foot | — | docking logic, gravity-shoe movement | station models |
| P10 systems | ship catalogue + classes + fuel types | per-class flight tuning | — |
| P11 ships | Kestrel | Blender pipeline docs, parametric loft for 2–3 more | Blender modelling (PS4 hauler etc.) |
| P12 AI | — | scripted policies (traffic, patrol, pirates) | ML training (PyTorch/NVIDIA) |
| P13 economy/missions | 60-commodity markets, missions, factions, progression, cheats, real-orbit transfers, career loop wired to landings | mission-in-flight objectives (markers), tutorial | — |
| P14 law | crime/evidence/heat/fines, customs scan | police AI chase | — |
| P15 UI | holo theme, welcome, terminal, credits | HUD rework, localisation | — |
| P16 audio | existing audio | docks/city ambience | sound assets |
| P17 saves | versioned save + migration + offline catch-up | cloud export/import | — |
| P18–P19 QA/release | 400 unit tests | e2e flows | APK signing, store listing |

## Order of work from here
1. 3D Vault scene (underground bays, elevator, pad) using the holo language. 2. Mission objectives in flight (waypoint marker, fuel use from the save). 3. Moon world (analytic). 4. Scripted AI + police. 5. Station kit + docking. 6. Parametric extra ships. 7. Everything needing data/assets as it becomes available.
