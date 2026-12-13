# Remaining work: honest plan (after the Band, Juno, base, PBR and menu phases)

Status: see `TODO.md` (counts at the bottom of each session note). This plan sorts every open item by what can actually be done where.

## A. Can be built and verified in the sandbox (do next, in this order)
1. **Earth hub lighting at night**: night auto-exposure (up to x14) blew lit windows out to white; glow is now scaled against exposure in `earth/future/facade.ts`. Remaining: ground at night should show city-light spill; verify at day and night with `?mode=earth` (time offset).
2. **Wire flight assists** (`sim/assists.ts`) into `spaceflight.ts`: speed limiter, hold heading, match velocity, auto-level, auto-land; add a HUD toggle row. Tests exist for the controllers; add integration tests against `spaceflight.test.ts` helpers.
3. **HUD orbit/landing readout** from `orbitElements`/`touchdown`: periapsis/apoapsis tape, circularise-burn countdown, touchdown verdict banner.
4. **Pause menu and Home screen** using `menu/screens.ts`: Esc in flight opens Pause (resume, settings, save, quit to hub), Home with Continue / New game / Load.
5. **Graphics tier from settings** feeds the renderers (render scale, shadows, bloom flags) so the Settings screen is not cosmetic.
6. **Called ship appears in 3D**: when a Band call finishes at the base, the ship is placed on the base elevator (`baseScene` ship slot); at a station, a docked-ship marker.
7. **Hologram HUD restyle** (arc gauges, glow, dust streaks) from the reference images, as CSS/SVG components behind the existing HUD editor.
8. **Mail app and camera capture** on the Band (camera = canvas snapshot into the Gallery).
9. **Accessibility pass**: axe checks on menus and Band, focus rings, reduced-motion honoured by the holo CSS.
10. **Code health**: stale HUD golden, full test run, lint.

## B. Needs content-scale authoring (possible, but weeks of work; do after A)
Ship models (Wayhaul PAD-1, Wayfarer, Meridian, 15 more classes), stations and docking, city kits for 12 hubs, Moon sites and surface kit, Mars/belt/outer planets, mission givers and crew NPC routines, economy newsfeed, block-based ship builder.

## C. Impossible in this sandbox (needs you, hardware, network or accounts)
Real Earth/Moon data packs (downloads), licensed imagery, Electron/Capacitor/APK builds and signing, GitHub release workflow, real-device and soak testing, store decisions, native-speaker review, VR, training ML policies on a GPU, approvals and decisions only you can make.

## Definition of done
Items are ticked only when the rule is in code with tests and, for anything visible, a browser run has been looked at. Items that are rules without UI say so in `TODO.md`.
