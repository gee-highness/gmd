# 2185 · Menus, screens and flow plan

Goal: every screen in the game follows one grammar, every task is reachable in at most two steps, nothing is a dead end, and the player always knows where they are, how to go back and what will happen next. Works with mouse, keyboard, gamepad and touch (phone landscape) with identical results.

## 1. Where we are today (audit)
| Screen | Today | Problem |
|---|---|---|
| Entry (`/fly`) | Drops straight into the ship hangar (3D) or the Welcome modal on first visit | No title, no Continue/New/Load, no settings, no way to see saves before playing |
| Welcome | Modal: callsign, country, hub chips | Fine as a step, but it is the whole onboarding; no difficulty, controls or tutorial choice |
| Ship yard / hangar | 3D view, buttons "Take it flying / Vault terminal / Fly over Earth" | Three different primary actions with equal weight; "Back" returns to a different place than you came from |
| Vault terminal | 11 tabs (Fleet, Jobs, Market, Worlds, Science, Codex, Crew, People, HUD, Career, Status, Console) | Too many peers; no grouping; Console and Status are developer-ish |
| Flight | HUD only; Esc = Back (leaves the flight at once) | No pause, no settings, no save, no resume; leaving loses the trip |
| Map | Tab toggles an orbit map inside flight | Not a first-class screen; no route planning there |
| Crash / destroyed | Text in the HUD; restart is a small button | No result screen, no insurance/rescue choice, no log of what happened |
| Settings | None (quality, controls, audio, language live in code) | Players cannot change anything |
| Help | `H` overlay in flight | Keys only; no tutorial, no per-screen help |

## 2. Design system for all screens (one grammar)
1. **Frame**: every full screen has a header (title, breadcrumb, currency/status chips), a body, and a footer bar with the *primary action* on the right and *Back* on the left. Hologram panels, theme from the player's HUD theme.
2. **One primary action per screen**: filled button, right of the footer; secondary actions are outlined; destructive actions are red and always confirm.
3. **Back is universal**: Esc / B / right-click / on-screen Back all do the same thing: go to the previous screen, never quit the game. In flight it opens Pause.
4. **No dead ends**: every screen has a visible way forward and a way back; every empty state says what to do next (for example "No contracts here. Try Market or fly to another hub.").
5. **Two-step rule**: any feature is at most two selections from Home or from the Hub.
6. **Consistent controls**: lists (up/down, Enter), tabs (Q/E or bumpers), sliders (left/right), toggles (Enter/Space); focus ring always visible; mouse hover equals focus; touch targets >= 44 px; same order of focus top-left to bottom-right.
7. **Feedback within 100 ms**: hover, press, success and error states; long actions show progress; toasts for results (bottom centre, 4 s, never block).
8. **Confirm only what hurts**: delete save, overwrite save, sell ship, abandon contract, quit to menu with unsaved progress. Everything else is undoable or instant.
9. **Autosave and resume**: autosave on landing, docking, contract change and every 2 minutes in flight; Continue always resumes exactly where you left off.
10. **Copy**: short, concrete, verb-first buttons ("Launch", "Hire", "Save layout"); no jargon without a tooltip; units always shown; numbers formatted consistently (km, m/s, cr).
11. **Same words everywhere**: Vault (home base), Hub (spaceport), Contract (job), Crew, Fleet, Codex, Career. One word per concept.
12. **Accessibility baseline**: keyboard-only complete, screen-reader labels, contrast AA, text scale 80-200 %, reduce motion, colour-blind safe themes, subtitles on every voice line.

## 3. Navigation map
```
Boot (logo, asset check, 2-4 s, skippable)
 └─ HOME
     ├─ Continue  ───────────────► last save → Vault Hub (or resume flight)
     ├─ New game ─► Callsign & hub ─► Difficulty & hints ─► Controls check ─► Tutorial flight (skippable) ─► Vault Hub
     ├─ Load game ─► Slots (3 + autosave + backup) ─► preview ─► Load / Rename / Export / Delete
     ├─ Fly over Earth (free-fly, no save needed)
     ├─ Settings ─► Graphics | Audio | Controls | Interface & HUD | Accessibility | Gameplay | Language | Data
     ├─ Career & Codex (read-only when no save)
     └─ About: Credits, Version, Licences, Reality vs Fiction

VAULT HUB (home base, 3D room with ship; the left rail is the menu)
 ├─ Fly         ─► Ship yard (inspect/paint/loadout) ─► Launch sequence ─► FLIGHT
 ├─ Jobs        ─► Contract board ─► Contract detail ─► Accept ─► (route pre-filled in Map)
 ├─ Fleet       ─► Ship cards ─► Buy / Select / Paint / Loadout / Insure
 ├─ Market      ─► Buy | Sell | Prices by hub
 ├─ Crew & People ─► Crew (hire, wages, loyalty) | People (talk, memory)
 ├─ Worlds & Codex ─► Worlds | Codex | Science tree
 ├─ Career      ─► Stats | Achievements | Log | Difficulty
 ├─ HUD & Controls ─► HUD editor | Controls
 └─ Menu (Esc)  ─► Save | Settings | Quit to Home

FLIGHT
 ├─ HUD (layout from the player's profile)
 ├─ Esc ─► PAUSE ─► Resume | Map | Save | Settings | Controls | Help | Photo mode | Quit to Hub | Quit to Home
 ├─ Tab ─► MAP (orbits, stations, routes, contracts) ─► set target / add to route / maneuver node
 ├─ Radial (R / hold Y / long press) ─► Autopilot, Dock, Cargo, Scan, Hail, Gear, Lights, Map
 ├─ Dock/Land ─► ARRIVAL panel (summary, pay, fines, refuel, repair, next contract) ─► Hub or continue
 └─ Crash/Destroyed ─► RESULT screen ─► Retry from last save | Rescue & insurance | Hub | Home
```

## 4. Screen specs

### 4.1 Boot
Logo "2185", progress bar (assets, save check, shader warm-up), tips line. Errors shown with a Retry and "Continue offline". Skippable after 1 s. Target < 4 s warm, < 15 s cold.

### 4.2 Home (title) menu
Full-bleed live scene (the hub at dusk or your last position, slow camera), title, version, big vertical menu left, news ticker bottom (changelog, "what's new"). Items in order: **Continue** (shows callsign, ship, location, play time, last saved), **New game**, **Load game**, **Fly over Earth**, **Settings**, **Career & Codex**, **About**. Continue is focused by default when a save exists; otherwise New game. First-run: only New game, Fly over Earth, Settings visible. Esc does nothing at Home (no accidental exit); on desktop a small Quit item appears only in the Electron build. A "Resume flight" chip appears if the last session ended mid-flight.

### 4.3 New game flow (4 short steps, one screen each, progress dots, Back always works)
1. **Callsign and home hub**: callsign (random suggestion button), country/location search or "Use my location", hub chips; shows the hub photo/skyline.
2. **Difficulty and help**: five presets with one-line effects (Story, Standard, Veteran, Realist, Ironman), hints on/off, tutorial on/off. Changing later is allowed except Ironman.
3. **Controls check**: detects keyboard, gamepad or touch, shows the layout, lets the player press each key (green tick), choose HUD preset (suggested from device).
4. **Summary and Start**: everything on one card, Start button; creates the save in the first free slot and goes to the Hub with the tutorial offered.

### 4.4 Load game
Three manual slots, Autosave, Backup. Each card: screenshot, callsign, ship, location, day, credits, play time, version, compatibility badge. Actions: Load (primary), Rename, Duplicate, Export `.save`, Delete (confirm). Import `.save` button at the top. Corrupt or newer-version saves show a clear reason and a Restore-from-backup action; never silently ignored.

### 4.5 Settings (tabs, same layout everywhere, Apply/Revert bar, changes preview live)
- **Graphics**: quality tier (Auto, Low, Mid, High, Ultra) with benchmark button, resolution scale, shadows, clouds, effects, FPS cap, V-sync, field of view.
- **Audio**: master, music, effects, engine, voices, comms, UI; ducking; subtitles on/off, size, background; voice language.
- **Controls**: scheme (Keyboard+Mouse, Gamepad, Touch), per-action rebind with conflict warning, sensitivity, deadzone, invert Y, vibration, hold vs toggle options, reset to defaults, profile import/export.
- **Interface and HUD**: HUD editor shortcut, theme, scale, opacity, units, language of numbers, tooltips, tutorial hints.
- **Accessibility**: text size, contrast theme, colour-blind palettes, reduce motion, screen-shake, flashing, audio visualiser, one-handed presets, auto-assist options.
- **Gameplay**: difficulty (not Ironman), autopilot assists, autosave interval, confirmations, photo-mode defaults.
- **Language**: UI language, units (metric, game), date format.
- **Data**: export/import saves, clear cache, offline pack status, privacy (nothing leaves the device), diagnostics (copy error log).
Settings are available from Home, Hub and Pause with the same layout and remembered last tab.

### 4.6 Vault Hub (replaces the 11-tab terminal)
Left rail with icons and labels (Fly, Jobs, Fleet, Market, Crew, Worlds, Career, HUD & Controls, Menu), right pane shows the selected section; top bar shows callsign, credits, day/time, hub, wanted level. The 3D ship stays visible behind translucent panes (the hub is the place, not a menu on black). The primary **Fly** action is always in the footer with the selected ship and contract summarised ("Kestrel · Zurich → Moon · Contract: Lunar parts"). Tabs from the current terminal map: Fleet→Fleet, Jobs→Jobs, Market→Market, Worlds+Science+Codex→Worlds, Crew+People→Crew, HUD+Career→their own entries, Status+Console→inside Menu > Data (Console hidden unless cheats on).

### 4.7 Ship yard
3D inspection with turntable, camera presets, paint, loadout (slots), specs, insurance. One primary action: **Launch** (disabled with reason if no contract is needed? no: launching is always allowed; the contract is optional). Back returns to Fleet.

### 4.8 Launch sequence
Checklist overlay (fuel, cargo secured, crew, route set) with green ticks, "Skip sequence" for repeat launches, countdown, then flight. Any red item shows what to do and a one-click fix where possible.

### 4.9 Pause menu (Esc in flight, `Menu` on gamepad, button on touch)
Time stops (single player). Dim the scene, hologram card centre: **Resume**, **Map**, **Save**, **Settings**, **Controls**, **Help**, **Photo mode**, **Quit to Hub** (autosaves, confirms if mid-contract), **Quit to Home**. Shows trip summary (location, speed, fuel, contract, ETA) and the last save time. Pressing Esc again resumes.

### 4.10 Map screen
Full-screen; left list (bodies, stations, contracts, route), centre map (orbits, Earth-Moon, system), right inspector for the selected object. Actions on selection: Set target, Add to route, Plot transfer, Create maneuver node. Route bar at the bottom with legs, Δv, days, feasibility, "Fly route". Time warp control. Same screen reachable from Hub (planning) and Flight (Tab).

### 4.11 Arrival, result and crash screens
- **Arrival**: landed or docked; summary of the trip (distance, time, fuel used), contract pay, fines, wages, new achievements, refuel/repair buttons, next suggestion. Primary: Continue.
- **Destroyed**: cause, what survived, insurance outcome, cost, three buttons: Retry from last save, Rescue & rebuild, Quit to Hub. Ironman shows a final career summary instead.
- **Rescue** screens for out-of-fuel and stranded cases: tow/credits options, never a hard softlock.

### 4.12 Dialogue and People
Speaker portrait, subtitle line, up to 4 choices with consequences hinted ("+ trust", "- credits") when the player has the relevant skill, history drawer (what they remember). Esc closes with a goodbye line.

### 4.13 Career, Codex, Journal
Career: stats, achievements, log. Codex: discoveries with search. Journal: active contracts, loyalty missions, notes, pinned routes. All read-only lists with filters, same list pattern as Market and Fleet.

### 4.14 Photo mode and replay
Pause menu entry or key P. Free camera, filters, field of view, grid, HUD toggle, Save image; replay editor from the last 60 s with cuts, camera choice and speed.

### 4.15 Help and tutorial
Help is contextual: opens on the current screen's topic. Tutorial is a checklist overlay of seven steps pointing at the real widget; skippable; reopenable from Help.

### 4.16 System states
Loading (progress, tips), Offline (game works fully; shows "offline pack" status only if relevant), Error (plain explanation, Copy details, Retry, Restore backup), Portrait on phones (rotate cover), Low storage, Unsupported GPU (fallback quality offered), Update available (notice only, opt-in).

## 5. Flow rules and edge cases
- **Mid-flight leave**: Quit to Hub autosaves and keeps the ship's state; Continue offers "Resume flight" or "Go to Hub".
- **Back stack**: each screen records where it was opened from; Back returns there, not to a fixed parent (Map opened from Pause returns to Pause).
- **Gamepad**: D-pad/stick navigates, A confirm, B back, bumpers switch tabs, Y opens the radial in flight, View opens Map, Menu opens Pause.
- **Touch**: bottom action bar replicates the footer; swipe from the left edge = Back; long press = context menu; menu text never below 14 px; landscape only with rotate cover.
- **Keyboard**: Tab order follows reading order, `/` focuses search, `?` opens Help, Esc back, Enter primary.
- **Idle**: Home dims after 60 s and plays the scene; any input wakes it.
- **First five minutes**: Home → New game (4 steps, 45 s) → Hub with a highlighted **Jobs** → accept a short contract → Fly → tutorial steps → land → Arrival screen → Hub. No step needs reading a manual.
- **Return visit**: Home → Continue → exactly where you were in two seconds.

## 6. Consistency checklist (applies to every new screen)
[ ] Uses Frame header/body/footer. [ ] One primary action. [ ] Esc/B goes back. [ ] Empty, loading and error states written. [ ] Focus order and visible focus. [ ] Works at 844x390 and 2560x1440. [ ] Gamepad and keyboard complete. [ ] Destructive actions confirm. [ ] Same terms as the glossary. [ ] Screen reader labels. [ ] E2E flow test and axe pass.

## 7. Build plan
1. **Shell and routing** (`FlyApp`): screen state machine with a back stack, URL per screen, transitions, shared Frame component. Test: state-machine unit tests (every screen reachable, Back never loops, no dead ends).
2. **Home + Boot + New game + Load** with save slots (slots module exists): Continue chip, slot cards, import/export.
3. **Settings** (all tabs) backed by one `settings.ts`; live preview; Apply/Revert.
4. **Pause menu** and flight save/resume; Esc no longer leaves the flight.
5. **Vault Hub rail** replacing tabs; keep the existing panels as section bodies.
6. **Map screen** promoted to first-class; route planner moves there.
7. **Arrival, result and crash screens**; rescue flow.
8. **Help, tutorial overlay, photo mode, replay** screens.
9. **Gamepad/touch navigation layer**, radial menu, focus management.
10. **Polish**: transitions, sound, copy pass, localisation, accessibility audit, golden screenshots of every screen at three sizes.

## 8. Test plan
State-machine tests; Playwright flows (first run to first landing, continue, load, settings change persists, pause/resume, quit to hub, crash then retry, import bad save); axe on every screen; keyboard-only and gamepad-only runs; golden screenshots at 844x390, 1280x720, 2560x1440; copy lint for banned jargon and inconsistent terms; performance budget (screen switch < 100 ms).
