# 33 · One performance system for the whole game (15 Dec 2026)

Why: `lag.log` from the installed game (1,632 events, ~40 min of Earth flight) shows frames of 133–230 ms (5–7 fps) with the resolution governor already at its floor, ~90% of slow frames with no long script task (so the cost is drawing, not game logic), 37 freezes of 1–26 s, 3–5 s stalls at every page load, steady ~700 MB heap (no leak), and a laptop with ~2.6 GB of 12 GB free. Only the Earth scene has any governor today. Extends `30-no-lag-plan.md`.

Goal: **every scene keeps ≥ 30 fps on this laptop, no frame over 100 ms outside a loading screen, and the game gets there by itself.**

## 1 · Shared core: `lib/fly/perf/governor.ts` (new, pure + testable)
- `createGovernor({ scene, minPr, maxPr })` → `tick(rawDt, now)` returns actions; one implementation for all renderers instead of Earth's inline code.
- Measures an EMA and a p95 over the last 120 frames; steps resolution down fast (×0.85), up slowly (×1.1 after 20 s calm), floor 0.45.
- **Stages** once at the floor and still > 50 ms for 6 s: 1 shadows + MSAA off · 2 heavy extras off (buildings, clouds, crowd, bloom, reflections/env refresh, de-tile shader → plain) · 3 plain ground / low-poly bodies / no labels · 4 30 fps cap (render every second frame, physics unchanged).
- Per-scene `PerfHooks` table says what each stage switches off (see §2). Stage persisted in `localStorage fly.perf` as `{stage, pr, at}`; decays one stage after 3 calm sessions; reset by Menu > Quality, `?perf=0`, and a "Performance" row in Menu > Settings showing the live stage and fps.
- One on-screen note per change; one line appended to `lag.log` (`PERF stage 2 …`) so the next log shows which stage fixed what.
- Unit tests with a fake clock: steps down on slow, never oscillates, honours the 20 s hold, persists and decays.

## 2 · Apply to every scene (each has its own `new WebGLRenderer`)
| Scene | Renderer today | Stage 1 | Stage 2 | Stage 3 |
|---|---|---|---|---|
| Earth (`EarthFlight`) | governor inline (done: stages 1–3) | shadows/MSAA | buildings | plain ground → move onto the shared governor |
| Space (`SpaceFlight`) | none; log+depth, MSAA, bloom | MSAA off, shadows off | bloom off, ring/asteroid detail down, backdrop planet textures 1k→512 | cap 30 fps, no atmosphere shells |
| Hall / Vault (`BaseView`) | none; fixed DPR | MSAA off | PBR maps 512→256, fewer lights | – |
| Yard / lift (`ShipYard`) | none | MSAA off | shadows off, lower env intensity update | – |
| Arena (`FlightArena`) | none | MSAA off | particles/fx halved | 30 fps cap |
| Hangar (`Hangar`) | none | MSAA off | – | – |
| Map (`HoloMap`) | log depth, MSAA | MSAA off | starfield thinned | – |
| Character (`CharacterView`) | DPR 2 | DPR 1.25 | – | – |
Each scene: replace its renderer set-up with `createGovernor(...)`, keep a `perfHooks` object of closures (`shadows(on)`, `extras(on)`, `detail(level)`), call `gov.tick` once per frame. Acceptance per scene: stage ≥ 1 reached only when the machine really cannot hold 30 fps.

## 3 · The freezes (1–26 s): spread loading across frames
Root cause class: one long main-thread task (tile decode, geometry/BVH build, texture generation, shader compile, ship build, JSON save). The plan:
1. **One frame-budget scheduler** `lib/fly/perf/budget.ts`: `schedule(job, priority)` runs jobs in ≤ 4 ms slices (≤ 12 ms on loading screens / hidden tab), generator-style (`function*` yields). All streaming work goes through it: Earth tiles + building cells (`manager.ts`, `buildingsLayer.ts`), procedural world tiles (`procWorld.ts`), PBR canvases (`gfx/pbr.ts`), ship/cockpit builds, station geometry, vault build.
2. **Limit concurrency**: ≤ 2 imagery decodes in flight, ≤ 1 texture upload per frame (`texSubImage` via `ImageBitmap`), cap building cells created per frame (1).
3. **Shaders**: `renderer.compileAsync` for every scene's materials during its loading screen and, for the next scene, in idle time during play (Earth→space, space→Earth, hall→lift). Warm the de-tile and backdrop-globe materials once.
4. **Page-load stall (3–5 s)**: split `FlyApp` start (audio reverb buffers, voice manifest, procedural tables) into idle-time tasks after first paint; lazy-import scenes (already `import()`); preload the title screen assets only.
5. **Saves**: debounce `saveGame`/`setItem` to idle (≤ 1 per 5 s), never in the frame loop; `lagLog` stays on `sendBeacon`.
6. **Workers**: move `procWorld` height/colour tile generation and tile decode to a Web Worker with transferable buffers (largest single win for the 1–26 s class); keep the budget scheduler as the main-thread fallback.
7. **GC**: hoist per-frame `new Vector3/Quaternion` and array spreads in `SpaceFlight`/`EarthFlight` hot loops; verify heap sawtooth < 30 ms with the profiler.
8. **React**: HUD state to ≤ 10 Hz, `React.memo` panels, refs for canvas-drawn values.

## 4 · Measure what actually costs (so fixes are targeted)
- Extend `lagLog` with a **cause tag**: name of the scheduler job / loader running when a long task fires, scene, perf stage, `renderer.info` (draw calls, triangles, textures) at each FRAME > 120 ms, and GPU name once per session. That turns "something is slow" into "building cells at 18 ms/slice".
- F3 profiler panel lists the last 10 long tasks with that tag.
- `scripts/fly-smooth.mjs` per scene and per transition (Earth↔space, hall↔lift, jump) records p50/p95/worst; CI (`ci.yml`) fails if worst > 100 ms or p95 > 33 ms on the reference preset. Results table → `docs/fly/perf-baseline.md` (before) and `perf-after.md`.

## 5 · Memory pressure (this laptop is short)
- Builds and the game both run out of commit memory: cap tile/texture caches by bytes (target ≤ 600 MB JS heap + ≤ 512 MB GPU textures on medium), evict least-recently-used, free the Earth manager's tile cache when entering space and the space textures when landing.
- Drop the hall's meshes when outside (already partly) and dispose scenes fully on change (assert in a test via `renderer.info.memory`).
- `fly-game-install` / build docs: close Blender and the game before building (≈ 3 GB needed); use `NODE_OPTIONS=--max-old-space-size=2048`.

## 6 · Order of work (each step ships + is re-measured)
1. Shared governor + stages, wire Earth, Space, Hall (the three scenes in the log or most played). Tests.
2. `lagLog` cause tags + renderer.info + GPU name; play one session; read the log (this decides step 3's order).
3. Frame-budget scheduler; move tile/building/procedural/PBR/ship/vault builds onto it.
4. Shader precompile + page-load split + save debounce.
5. Worker for tile generation/decoding.
6. Remaining scenes (yard, arena, hangar, map, character) on the governor.
7. GC + HUD clean-ups, memory caps.
8. `perf-baseline.md` → `perf-after.md`, CI guard.

## 7 · Status
Done: Earth staged performance mode (shadows → buildings → plain ground, remembered, resettable), `lagLog`. Not done: everything else here. Not measured: which content costs most (the log has no cause tags yet), the space scene, and any fix's effect on the user's laptop. The current build with these changes is not installed (the compile runs out of memory while the game and Blender are open).
