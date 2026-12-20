# 30 · The no-lag plan (written 15 Dec 2026)

Goal: **no frame over 50 ms in normal play, and none over 100 ms ever, including while a section loads.** A "freeze for seconds" is one long task on the main thread; the plan is to find every one, measure it, and then move it off the thread or cut it into slices of at most 4 ms.

Nothing here is guesswork to be taken on trust: step 1 produces the numbers, and each later step is accepted only when its number is under budget.

## 1 · Measure first (before changing anything)

| What | How | Budget |
|---|---|---|
| Long tasks | `PerformanceObserver({type:'longtask'})` plus the existing `profiler.ts` (F3). Log task start, length and which loader was running to a ring buffer; dump it with a key. | none over 100 ms |
| Frame times per scene | `scripts/fly-smooth.mjs 9334 3186` (already exists): drive each scene (hall, Earth zurich-dock, space orbit, space landed, quantum jump, section change) and record p50 / p95 / worst frame. | p95 < 22 ms, worst < 100 ms |
| Section-change cost | Same script, but trigger each transition: Earth→space, space→Earth, hall in/out, ship swap, jump arrive. Record the longest task per transition. | worst < 100 ms |
| Memory / GC | `performance.memory` and a 10-minute soak; look for sawtooth pauses. | no pause > 30 ms |

Output: a table in `docs/fly/perf-baseline.md` that every later step is compared with. The test game (offline build, headless Chrome) is the harness; run it on the same machine each time.

## 2 · Suspected causes, in the order I expect them to matter

1. **Building ships synchronously.** `buildShip` (kit/families, rig, hull tiles) plus the new embedded cockpit (`buildCockpit`, canvas readouts) run in one task when a ship loads or is swapped. *Fix:* build in slices with `await scheduler.yield()` / `requestIdleCallback` between parts; build the cockpit lazily after the hull is on screen; cache the finished model per ship id and clone it instead of rebuilding.
2. **Shader compilation on first sight.** Every new material combination compiles on the first frame it is drawn (typically 50–500 ms each, several in one frame). *Fix:* `renderer.compileAsync(scene, camera)` for every ship/scene as it loads (added for the space ship; add it for Earth, the hall, the concourse and station), use `KHR_parallel_shader_compile`, and keep the number of distinct materials low by sharing them.
3. **Procedural terrain and textures.** `procWorld` height/picture tiles (~10 ms each) and PBR texture canvases (512 px, several at once) are generated on the main thread as tiles stream in. *Fix:* move tile generation to a Web Worker (`procHeightTile`/`procTile` are pure), return typed arrays as transferables, limit to 1–2 tiles per frame, and generate PBR maps once at start-up behind the loading screen rather than on first use.
4. **Texture uploads.** Big `texImage2D` calls stall the GPU thread. *Fix:* upload at most one texture per frame, use `ImageBitmap` where possible, drop texture sizes by tier (256 on low, 512 medium, 1024 high), and mip-map once.
5. **Geometry creation and merging.** Large `BufferGeometry` builds (ships, stations, city meshes, hall) in one go. *Fix:* slice the loops, use instancing for repeated parts, reuse geometries between ships of the same family.
6. **Physics (Rapier) start-up and stepping.** `PhysicsWorld.create` and station colliders are created when a section opens. *Fix:* initialise the WASM module during the title screen; add colliders lazily and per-chunk; never step more than 2 sub-steps per frame.
7. **Saving.** `saveGame` / `localStorage` writes are synchronous and block while the JSON is built. *Fix:* debounce saves, write only changed sections, and use `requestIdleCallback`; never save inside the frame loop.
8. **Garbage collection.** Per-frame `new THREE.Vector3/Quaternion` and array spreads in the flight loop create garbage and cause GC pauses. *Fix:* scratch objects hoisted out of the frame loop in the hottest paths (SpaceFlight frame, EarthFlight frame, rig, life/NPCs); verify with the soak.
9. **Audio set-up.** Generating the reverb impulse (1.8 s × 2 channels) and noise buffers is a loop over ~200k samples. *Fix:* generate once, share across sections, and do it in idle time after the first frame.
10. **React re-renders of the HUD.** The HUD updates state at high rate. *Fix:* throttle HUD state to ~10 Hz, split big components, use refs for values drawn to canvas, and `React.memo` panels.
11. **Network/streaming jank.** Tile and pack fetches decode on the main thread. *Fix:* decode in workers, cap concurrent decodes, and prefer already-cached data when offline.
12. **Resolution and effects.** Fill-rate spikes (full-res AA, shadows, bloom) when a big planet fills the screen. *Fix:* the dynamic resolution governor already exists in both scenes; make it react within 3 frames, lower the floor, and disable shadows/AA first on a bad frame run.

## 3 · Loading without a hitch (how sections change)

* **Preload the next section while you play.** From Earth, start loading space assets (planet textures, the ship's space materials) in idle time; from space near Earth, start the Earth manager's first tiles. Transitions then only swap what is already built.
* **Never block a transition on loading.** Show the destination at a coarse level first (low-res ground, simple sky) and refine over the next seconds. The quantum jump already hides a few seconds: use that time to build the arrival, in slices.
* **One loader queue with a frame budget.** All streaming work (tiles, models, textures, colliders) goes through a single scheduler that spends at most **4 ms per frame** (more when the tab is idle or on a loading screen), ordered by priority (what is on screen now first).
* **Tier-aware.** Low/medium/high presets set tile counts, texture sizes, crowd size and draw distance. Pick the tier from the first seconds of measured frame time, not from guesses.

## 4 · Guard rails so it never regresses

* A test in `scripts/fly-smooth.mjs` that fails the build when worst frame > 100 ms or p95 > 22 ms in any scene or transition.
* A unit-level budget helper (`budget.ts`): a function that runs a loader in slices and a test that asserts no single slice exceeds 4 ms on a fixed workload.
* The F3 profiler shows the last 10 long tasks with their names, so any freeze you see can be reported with a cause.
* Every new feature must state its start-up cost and per-frame cost in its commit, against the budgets above.

## 5 · Order of work

1. Baseline numbers (section 1).
2. The three biggest offenders by those numbers (expected: ship build, shader compile, terrain/texture generation).
3. The loader queue with a frame budget (section 3) and preloading.
4. GC and HUD clean-ups, then audio and save debouncing.
5. Worker for terrain/texture generation.
6. Guard rails, then re-measure everything and publish the second table next to the baseline.

## 6 · What is already in place

* Dynamic resolution governor in both scenes.
* `compileAsync` when a ship model loads in space (added 15 Dec).
* Cached procedural tiles (height 200, picture 48).
* The smooth-budget script and the F3 profiler.

## 7 · Honest status

None of the steps above has been done yet except the items in section 6. The game has not been profiled for this plan, so the order in section 2 is my best reading of the code and may change once the baseline is in.
