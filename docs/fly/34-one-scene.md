# 34 — One scene: ground to deep space with no hand-over

Status: plan, nothing built. Written 15 Dec 2026 after the orbit report (freeze of about 20 s at 130 km, a different view, spinning, no atmosphere, a visible texture swap).

## 1. Why there are two scenes today, and what that costs

| | Earth scene | Space scene |
|---|---|---|
| Files | `EarthFlight.tsx` (1078 lines), `sim/earthflight.ts`, `earth/*` | `SpaceFlight.tsx` (804 lines), `sim/spaceflight.ts`, `worlds/*` |
| State | `state.pos` / `state.vel` in ECEF doubles, rotating Earth | `SpaceState` in the inertial frame of the ruling body (`ref`, `pos`, `vel`, `jd`) |
| Render frame | `LocalFrame`: east/up/south at an anchor, re-based every 4 km | Camera-relative, `placeFar()` compresses far bodies, logarithmic depth |
| Ground | Real tiles (terrain + imagery), OSM buildings, vault, on-foot | Sphere with a baked texture, a procedural patch near any surface |
| Sky | Scattering shader on a camera sphere | Clear colour fade plus an additive shell |
| Renderer / canvas | Its own `WebGLRenderer` | Its own `WebGLRenderer` |
| Switch | `setHandoff()` then `FlyApp` mounts the other and cross-fades | Same, the other way |

Every complaint is a consequence of that split:

1. **Freeze.** The space scene's whole set-up (three.js import, 55 ship models, stations, 9 planet meshes, shaders, audio) runs in one synchronous task at the moment of the switch, and the Earth scene on top is frozen with it.
2. **Different view and spinning.** Camera, seat/chase mode, FOV, attitude and any held stick do not travel through `Handoff`, which carries only position, velocity and time.
3. **Texture swap.** Real imagery is replaced by a baked planet texture in one frame.
4. **No atmosphere.** The space shell is a thin additive ring; the Earth sky shader is not part of the space scene.
5. **Every body is the same problem.** Landing on the Moon or Mars goes through a third path (procedural patch + `walkOut`), so each transition is its own special case.

Kerbal-style seamlessness means: one renderer, one scene graph, one clock, one ship, one camera; only the level of detail of the world around it changes.

## 2. Target architecture

```
World  (single, owns the clock and the ship)
├─ Ship            one rigid body: mass, attitude, thrust, RCS, systems, cabin, on-foot
├─ Frame manager   floating origin + body-fixed frames (see §3)
├─ Bodies[]        one BodyRenderer per body, each with LOD stages
│    ├─ far:   textured sphere + atmosphere shell
│    ├─ mid:   quadtree of coarse tiles (the Earth manager generalised)
│    └─ near:  fine tiles, imagery, buildings, scatter, on-foot ground
├─ Sky             one atmosphere model driven by the nearest body with air
├─ Rendering       one WebGLRenderer, one governor (docs/fly/33), one tone map
└─ Input / HUD     one set of controls; HUD reads the world, not a scene
```

Scenes in `FlyApp` become *modes of the same world*: `earth` and `space` merge into `fly`. The vault, hangar, base and yard stay separate screens (they are rooms, not worlds).

## 3. The hard parts, and how to solve each

### 3.1 Numerical range (the deciding technical problem)
Float32 cannot hold both a rooftop at millimetres and Pluto at 5.9e12 m.
- Keep **all simulation state in float64** (already true in both sims).
- **Floating origin**: the render origin is the ship. Every object is positioned as `(objectPos − shipPos)` computed in float64, then cast. This is what `placeFar` and `LocalFrame` each do in part; unify them into one `Frame` service with two rules: objects within ~20 km are placed exactly, farther ones are scaled to a shell at a fixed render distance (the existing `placeFar` trick) so depth precision survives.
- **Depth**: keep `logarithmicDepthBuffer` (the space scene has it, Earth does not); verify cost on the target GPU; fall back to two-pass (near/far camera split) if it hurts tiles.
- **Rotation**: Earth tiles are authored in ECEF (rotating with the planet); the ship state is inertial in space. Define one convention: the ship is integrated in the ruling body's **inertial** frame, and body objects are rotated by `bodyFrame(id, jd)` each frame. The Earth scene's ground contact then runs in body-fixed coordinates via `toEarthFixed` (already exists) only when below the contact altitude.

### 3.2 Physics hand-over without a scene change
- Two integrators today: `stepEarth` (aerodynamics, gear, landing, hover, drive assists) and `spaceflight` (Kepler/propagation, torch ship, SAS). Make them **modes of one `ShipSim`**, chosen by altitude and ruling body: `atmosphere` below ~100 km (Earth physics), `orbital` above, with an overlap band (80–140 km) where aerodynamic drag is still applied by the orbital integrator, so there is no jump in forces.
- One ship definition: today Earth uses `KESTREL` specs and space uses `TORCH_SHIP` / `deepSpaceShip(id)`. Unify on the roster ship with a thrust and Isp model that scales: the ascent drive (`sim/ascent.ts`) keeps working because it is already part of the Earth mode.
- Attitude, angular velocity, throttle and stick state belong to the ship, so they persist across the altitude band by construction (this removes the spin/different-view bug class entirely).

### 3.3 One renderer, one sky
- Merge to a single `WebGLRenderer`; the canvas never remounts. `FlyApp` stops cross-fading Earth ↔ space.
- **Sky**: generalise `skyShader.ts` into `AtmosphereShader(body)` with uniforms (planet radius, atmosphere height, Rayleigh/Mie coefficients, sun direction). It renders as (a) a camera sphere when inside the atmosphere and (b) a limb shell when outside, from the same shader, so the glow thickens continuously as you climb. Parameters per body come from `bodies.ts` (`pressurePa`, `scaleHeightKm`, `sky`): Earth, Venus, Mars, Titan get real scattering; airless bodies get none.
- **Stars, sun, other bodies** come from the existing space scene objects, now always present; the sky shader just fades them out under thick air (the current `starMat.opacity` logic).

### 3.4 Planet LOD (replaces the texture swap)
Generalise `earth/manager.ts` (the tile quadtree, imagery, worker, budgets) into `BodyTiles(body)`:
- Level 0–5: global cube/mercator coarse tiles with the baked texture as the base (cheap, always loaded for every body).
- Levels 6–13: terrain tiles (Earth: real elevation + imagery, offline pack; other bodies: procedural from `worlds/terrain.ts` with the same tile interface).
- The tile selector (screen-space error) already handles distance, so the transition from "textured sphere" to "tiles" is just which levels exist at a given distance. Imagery blends between levels using per-tile opacity (a 1–2 s fade, no frame where a layer pops).
- Buildings (`buildingsLayer.ts`) only attach to Earth tiles at level ≥ 13.
- The procedural near patch (`patch`, `walkOut.ground`) is replaced by the same fine tiles for non-Earth bodies; `walkOut` then walks on tile geometry, as `onFoot.ts` does on Earth.

### 3.5 Loading without freezes
Everything in docs/fly/33 applies, plus:
- **Boot once**: the single scene is built behind the loading screen (or the first seconds of the hangar), never at a transition. Ship models, stations, planet spheres, stars, shaders (`compileAsync`) are created in time-sliced chunks (`requestIdleCallback` / a frame budget) and the app shows progress.
- **Streaming budgets**: one `Scheduler` with per-frame ms budgets for tile mesh adoption, image upload, building builds and station/ship model swaps (the current `timed()` tags show which jobs need it).
- Worker offload (tile geometry already; add procedural-terrain and building extrusion).

### 3.6 Cameras, cockpit, cabin, on-foot
- One `CameraRig` with seat / chase / free states; the seat view carries across altitude by construction.
- Cabin (`ship/cabin.ts`) and cockpit are children of the ship group in both modes; stand-up works in orbit and on the ground with the same code.
- On foot: `onFoot.ts` (Earth) and `walkOut` (space bodies) merge into one `OnFoot` controller over `BodyTiles` ground queries.

### 3.7 HUD, audio, save, input
- HUD readouts (`hud/telemetry.ts`) take a `WorldSnapshot` instead of a scene's state; both HUD flavours collapse into one with mode-dependent panels.
- Audio already has one engine; atmosphere density drives wind/engine mix continuously (`audio.ts` uses altitude; extend to the ruling body).
- Save (`saveSpot`/`takeResume`): one record with `ref`, inertial `pos/vel`, attitude, jd. Old saves load through a converter.
- Input: unchanged (the pad/keyboard layers are scene-agnostic); the Earth-only and Space-only key maps merge into one table by flight regime (atmosphere vs vacuum), the pad mapping from docs/fly/32 already shares the sticks.

## 4. Phased delivery (each phase ships and is playable)

**Phase 0 — Instrument and bank the quick wins (1–2 days).** Use the `lag.log` tags and `renderer.info` to measure the current transition; time-slice the space scene's boot; start the space scene hidden at ~60 km so its set-up happens during the climb; carry attitude/view/FOV through `Handoff`. Gate: transition freeze < 100 ms, no view change. *(Part of this is already in the 15 Dec build.)*

**Phase 1 — One renderer and canvas (3–4 days).** Create `World` with a single `WebGLRenderer`; both existing scenes render into it as two `THREE.Scene`s drawn in sequence (far scene then near scene, depth cleared between): the classic two-pass solution. The hand-over becomes instant because nothing is mounted or unmounted; only which scene is *active* for physics changes. Gate: cross-over at 130 km has no hitch and no canvas flash.

**Phase 2 — One ship, one integrator (5–7 days).** `ShipSim` with atmosphere/orbital modes and an overlap band; attitude and inputs owned by the ship. Retire `Handoff` for space↔Earth (keep it for `start`, jump and resume). Gate: fly ground → orbit → back down repeatedly, unchanged fuel and energy accounting, existing sim tests (`earthflight`, `spaceflight`, `ascent`, `quantum`) pass.

**Phase 3 — One sky and atmosphere (3–4 days).** `AtmosphereShader(body)` replaces the Earth sky sphere and the space shell. Parameters per body; day/night, sunsets, twilight limb. Gate: climb from the ground to orbit shows one continuous gradient from blue sky to black with a lit limb; Mars sky is butterscotch, Titan orange.

**Phase 4 — One planet pipeline (7–10 days).** Generalise `earth/manager.ts` to `BodyTiles(body)`; Earth keeps real data, other bodies use procedural terrain through the same tile interface; imagery cross-fades per tile; delete the procedural `patch`. Gate: descend to the Moon and Mars with tiles all the way, no pop, landing and walking work.

**Phase 5 — Merge scenes into one graph (4–5 days).** Fold the near and far scenes into one with the floating-origin service and logarithmic depth (or the two-camera depth split if profiling demands it). Remove the cross-fade machinery from `FlyApp`. Gate: a single scene graph and one `render()` call per frame.

**Phase 6 — Polish and budgets (3–5 days).** Governor stages for the unified scene, memory caps per body, save converter, HUD merge, golden screenshots, soak test (an hour flight with several orbit/landing cycles; no heap growth, no long tasks above 50 ms).

Total about 5–7 weeks of focused work for one engineer; Phases 0–2 alone remove the freeze, spin and view change, and can ship in about a week.

## 5. Risks

| Risk | Mitigation |
|---|---|
| Float precision artefacts at the seams | Floating origin from day one; property tests that place the same point from two origins and compare to 1 mm |
| Depth buffer fighting between tiles and distant bodies | Log depth, or near/far two-pass; decide by profiling in Phase 1 |
| Physics regressions at the altitude band | Keep both integrators under test; overlap-band continuity test (force, energy, heading vs altitude) |
| Performance on the owner's laptop | Governor stages from docs/fly/33 apply to the single scene; profile after every phase; the tile worker and budget scheduler are prerequisites |
| Old saves | Converter plus a version field; keep reading the old format for one release |
| Scope creep | Each phase has a gate and ships alone; do not start Phase 4 before Phase 2 is verified in play |

## 6. Test and verification plan

- Unit: frame service (round-trip, origin shifts), `ShipSim` mode continuity, atmosphere shader CPU twin (as `skyRadiance` already has), tile LOD selection.
- Integration (headless, existing harness): scripted climb to orbit and back; assert no task over 100 ms across the band, ship attitude/velocity continuous across it, canvas element identity unchanged.
- Visual: golden frames at 10, 60, 100, 130, 400 km on the climb; Moon and Mars descent frames.
- Soak: 1 h with cycles; heap, texture and geometry counts flat (`renderer.info`).
- Manual on the real laptop: the report that started this plan ("freeze at 130 km, spinning, no atmosphere") is the acceptance test.

## 7. Decision needed before Phase 2

Whether non-Earth bodies keep today's procedural look or move to real elevation/imagery packs (offline data is a download, so it needs the owner's approval for data use). The plan works either way; the tile interface is the same.
