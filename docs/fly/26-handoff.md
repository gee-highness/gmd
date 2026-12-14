# 2185 (/fly): what is left (handoff)

Branch `ccr-2c10e6aa-ox0kax`. Progress: see `docs/fly/TODO.md` (about 261 of 401 ticked). Tests: `npx vitest run src/lib/fly` (all green at last full run), `npx tsc --noEmit` clean.
Dev server: `env -u NEXT_PUBLIC_SANITY_PROJECT_ID -u SANITY_API_READ_TOKEN npx next dev -p 3217` (start it with `setsid nohup ... &`; it dies when its shell exits). Playwright with software GL is slow: Earth/Space pages take 1-5 minutes.

## Status of section A (updated)
Done and browser-verified: 1 tutorial overlay, 2 Home screen (?screen=home), Log app (contracts + reputation), Cargo app, Route app, Arrival panel, new-game flow, Help tab, gamepad menu nav, land assist (L key; the other assists in `sim/assists.ts` are still unwired).
Written but not seen in a browser: CrashPanel, called-ship-on-elevator (`fly:shipChanged`). HUD golden refresh was started (`scripts/fly-hud-golden.cjs --update`); check `git status` for `docs/fly/hud-golden.json`.
Still open from A: 3 (full-page Map screen), 4 (trade + loadout screens; mission log/reputation exist as the Log app), 5 (speed limiter, match velocity, hold heading, auto-level), 7 (Mail), 9 (axe on more screens, E2E per screen), 10, 11, 12, 13.

## A. Can still be done in a cloud session (code only)
1. **Tutorial overlay**: on-screen prompts driven by `menu/help.ts` (`TUTORIAL`, `nextStep`, `progress`); tick each step on the real action. Model + tests exist, no UI.
2. **Home/title screen** using `menu/screens.ts` (Continue, New game, Load, Fly over Earth, Settings, Career, About). Keep first-run flow intact (Welcome is now 2 steps).
3. **Full-page Map screen** with the route planner (`game/routeplan.ts`; the Band Route app already works); star-map, mission markers, `hud/compass.ts` `marker()` for off-screen pins.
4. **Trade, mission-log, reputation, loadout screens** (rules: `game/cargoui.ts` fit/add/remove; Cargo app on the Band works). Reputation/missions logic already exists in `game/factions.ts`, `missions.ts`.
5. **Wire flight assists** (`sim/assists.ts`: speedLimiter, matchVelocity, holdHeading, autoLevel, autoLand, orbitElements, circulariseDv) into `sim/spaceflight.ts`/SpaceFlight with a HUD toggle row. Tested, not connected. Touches core controls: review carefully.
6. **Crash panel visual check** in a browser (`CrashPanel.tsx`, wired in SpaceFlight); **called ship on base elevator** browser check (`fly:shipChanged`).
7. **Mail app** on the Band; Messages already covers most of it.
8. Refresh stale HUD golden: `node scripts/fly-hud-golden.cjs --update`.
9. Axe pass on more screens (hangar + Menu were 0 violations); manual a11y checks; E2E flow tests and golden screenshots per screen.
10. Orbit globe widget, diegetic cockpit screens, dust streaks (HUD reference look); self-host Sora/JetBrains Mono (needs font files: a download, may be blocked); Chakra theme tokens; restyle Welcome/Terminal/Yard/Map/Pause/Arrival; icon set; UI sound pack (synth in WebAudio is possible).
11. Traffic textures (unlit vertex colours by design); more PBR on remaining props.
12. Procedural content that needs no data: more hub kit pieces, lunar surface base kit (procedural), crater synthesis, regolith material, boulders, dust; Moon sites as procedural scenes; Reality-vs-fiction entries.
13. Pure-logic items from later phases (physics rules, shields/armour, fuel mass-flow, time-warp catch-up, economy newsfeed, mission givers, etc.): each as rules + tests, UI open.

## B. Needs your machine, data, accounts or decisions (leave for another session type)
- **Decisions/approvals**: separate repo vs subfolder, plan approval, open questions in `CONTINUE.md`, store-readiness choice, Siswati/Nguni native-speaker review, "Local Mind" LLM yes/no.
- **Data packs (network/licences)**: Earth DEM/imagery/misc/OSM vector packs, Moon LOLA/LROC packs, real building heights, landcover, offline tile path, offline-only audit.
- **Builds and signing**: Electron shell, Capacitor Android APK, signing key, GitHub release workflow, installers, CI (bundle budget, pack validation), store submission.
- **Devices**: real-device matrix, battery/thermal, soak tests (8 h), 100-ship stress on hardware, touch/gamepad hardware tests, VR/HOTAS.
- **GPU training**: `tools/ai-train` (PyTorch to ONNX), ONNX worker with trained policies.
- **Large content/engine work (weeks, better in a dedicated session with assets)**: monorepo move to `packages/umoya`, ECS, WebGPU backend, Rapier integration, physics grids, KTX2/meshopt pipeline, ship models (Wayhaul PAD-1 and the whole roster, Blender tooling), 12 launch-city kits, stations and docking, Moon/Mars/belt/outer-system worlds, multi-crew, modding, second game on UMOYA.

## C. Notes for the next session
- Honest ticks: items marked "(rules + tests; UI open)" have logic only.
- Never `pkill -f "next dev"`; stop only processes you started. Do not run vitest and Playwright captures at the same time.
- Dev overlay blocks pointer clicks in Playwright: use `page.$eval(sel, e => e.click())`.
- Save keys: `fly.save.v2`, `fly.settings.v1`, `fly.wrist.v1`, `fly.hold.v1`, `fly.slot.<id>[.bak]`.
