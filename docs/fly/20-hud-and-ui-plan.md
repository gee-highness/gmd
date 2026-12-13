# 2185 · HUD and UI plan

Goal: the most immersive, best-planned UI possible. Every element is a **widget** the player can place, scale, restyle, hide or bind to a flight context. One default layout for all ships, optional custom layout per ship. Code: `src/lib/fly/hud/layout.ts` (+ tests), editor `src/components/fly/HudEditor.tsx` (Terminal → HUD tab), profile in `Save.hud`.

## 1. What the five references teach us
| Reference | Take | Where it lands |
|---|---|---|
| Wing-Commander style arcs (curved side gauges, top shield/hull bars, hotbar, corner panels) | Curved arc gauges frame the view and leave the centre clear | `Classic` preset: speed/fuel arcs, shield+hull top bars, ability hotbar |
| Mobile strategy HUD (resource bar, objectives, tabbed bottom panels, holographic orbit globe) | Glanceable economy bar and tabbed panels | Top resource widget, objective tracker, bottom tab dock, orbit globe widget (`Tactical`, `Explorer`) |
| FPS corridor (compass tape, health/stamina, minimap, ammo ring, tabs) | On-foot readability | Walking/EVA context: compass tape, vitals, minimap, ammo ring |
| Everspace cockpit (diegetic screens, speed/fuel dials, wireframe ship status) | Information lives on cockpit surfaces | `Diegetic` preset: render-to-texture screens, wireframe damage model, dials |
| Space Engineers EVA (4 stat bars, toolbar 1-0, inventory bar, gravity/speed) | Builder/EVA density, numbered toolbar | `Builder` preset: stat bars, toolbar, inventory strip, gravity readout |

## 2. Principles
1. **Information follows state**: context (flight, cruise, landing, docking, combat, orbit, EVA, walking, map) chooses which widgets show; priority 1-5 decides what fades first.
2. **Immersion is rules, not paint** (`immersion()`): damage glitch/flicker/shake, brownout dims only priority >=3, EMP static, heat warm tint, reduce-motion zeroes all motion. Essentials (speed, fuel, hull, alerts, crosshair, threat) can never be removed or fully dimmed.
3. **Hologram everywhere**: six themes (cyan, amber, green, magenta, ice, contrast), panel styles glass/frame/bare, three modes overlay/diegetic/minimal.
4. **Unlimited customisation, safe by construction**: 9 anchors with grid-unit offsets that scale with viewport, 0.5-2.5x scale, per-widget opacity/variant/contexts/lock, up to 60 widgets, `validate`/`repair` after every edit and import.
5. **Hitboxes follow geometry**: widget rects come from `rectOf`; drag, collision and focus use the same rect.
6. **Shareable**: `HUD1.<checksum>.<base64>` codes, repaired on import.

## 3. Architecture
- Data: `Layout {mode, theme, panelStyle, globalScale, globalOpacity, placements[]}`; `HudProfile {default, perShip, ...}`; `layoutFor(profile, shipId)` returns the ship's own layout or the default.
- Pure logic (done, 23 tests): catalogue (~40 widgets), presets (classic, diegetic, minimal, tactical, explorer, hauler, builder, racer), edit ops, collisions + auto-resolve, safe areas, `suggestPreset(career, role)`, immersion, import/export.
- Editor (done, phase 1): live schematic canvas, drag to move with anchor re-computation, inspector (variant, scale, opacity, hide, lock, duplicate, remove, per-context toggles), add by category, presets, theme/mode/style, default vs per-ship scope, suggest-for-ship, fix overlaps, repair, share codes.
- Renderer (phase 2): a `HudRoot` that reads `layoutFor(...)`, filters `visibleIn(context)`, positions with `rectOf`, and renders widget components fed by one telemetry object. SpaceFlight's hand-coded HUD becomes the `Classic` preset one widget at a time.
- Diegetic (phase 3): render-to-texture cockpit screens use the same widget components on canvas textures.

## 4. Widget catalogue (summary)
Flight: speed, throttle, fuel, delta-v, attitude ball, velocity/prograde markers, G-force, altitude, crosshair, lead indicator.
Ship: hull, shields, power/heat, wireframe damage model, thrusters, landing gear, cargo, crew stations.
Nav: compass tape, orbit globe, minimap/radar, route plotter, waypoint markers, apsis/encounter readouts, nav marker.
Combat: threat, target card, weapons hotbar, ammo ring, missile warning.
Comms/social: comms feed with subtitles, voice line caption, dock/tower prompts, objectives, notifications, newsfeed ticker.
Economy: credits, contracts, market ticker, resource bar.
EVA/builder: vitals bars, toolbar 1-0, inventory strip, gravity readout, interaction prompt.
System: alerts, clock/date, FPS/profiler (F3), photo-mode controls.

## 5. Per-ship vs default
- Default layout applies to every ship.
- "Custom for this ship" copies the current layout; "Use default" deletes it; deleting never touches other ships.
- Presets are suggested from the ship's career/role (hauler -> Hauler, racer -> Racer, explorer -> Explorer).
- Contexts let one layout behave differently when landing vs fighting, so most players never need two.

## 6. Editor UX rules
Drag with pointer, snap to 1u grid, hold to nudge; never lets the layout leave the safe area; essentials can be moved but not deleted; undo is a stored last-layout step (phase 2); a live preview context selector shows what flight, combat, docking and EVA look like; red text lists issues, one button fixes them.

## 7. Accessibility and input
Contrast theme (AA-checked in tests), global scale up to 2.5x, reduce-motion, colour-blind safe palettes (done), subtitles for every voiced line, audio visualiser for deaf/HoH players, full keyboard/controller navigation of the editor, radial menu for gamepad and touch, large-target touch preset.

## 8. Performance budget
HUD < 1.0 ms CPU on mid-tier; DOM widgets update at 20 Hz except crosshair/markers (60 Hz); canvas widgets share one 2D context; no layout reflow per frame (rects computed on change only); F3 profiler overlay reports HUD time.

## 9. Roadmap
1. Layout engine + tests (done). 2. Editor tab + `Save.hud` (done). 3. `HudRoot` renderer + first 12 widgets; migrate SpaceFlight HUD to Classic preset. 4. Context switching and immersion effects live. 5. Remaining widgets, wireframe ship status, orbit globe. 6. Diegetic render-to-texture screens. 7. Controller/touch layouts and radial menu. 8. Photo mode, replay, tutorial overlays. 9. Layout sharing gallery and mod packs. 10. Localisation, VR readiness.

## 10. Other things that would benefit the game
- **Photo mode + replay**: free camera, HUD off, filters, last 60 s replay from the recorder (`play.ts` recorder exists).
- **Tutorial overlays** driven by the same widget system (highlight a widget, explain it once, remember in `Save.memory` flags).
- **Render-to-texture cockpit screens** so the diegetic mode is real, not overlay.
- **Ghost trajectories** and manoeuvre nodes drawn in world space with the same theme.
- **Voice comms UI**: subtitle widget, speaker portrait, line history; hooks to recorded voices in `public/fly/voice/`.
- **Haptics and rumble** cues tied to alerts, docking contact and engine strain.
- **Controller + touch schemes**, remap UI, per-ship control profiles.
- **Layout sharing**: import/export codes now; later a community gallery and mod packs.
- **Localisation**: all HUD strings in one table, units switch (metric, nautical, game units), right-to-left safe anchors.
- **UI test harness**: golden-image screenshots per preset and context at 3 resolutions (720p, 1080p, phone).
- **Ship wireframe status** shared between HUD, repair minigame and crew stations.
- **Telemetry export/logbook**: flight log screen with trajectory, fuel and events.
- **VR readiness**: diegetic mode plus world-anchored widgets.
