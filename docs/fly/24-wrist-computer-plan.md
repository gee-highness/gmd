# 24. The wrist computer ("Band") and the AI assistant ("Juno")

Year 2185. Everyone wears a **Band**: a flexible holographic computer on the left wrist. Raise it (key `B`, the wrist button, or a gamepad chord) and a hologram desktop unfolds above the forearm. It is a full personal computer and phone: windows, apps, files, messages, money, maps, music, camera. The **autopilot is the assistant**: the same AI, **Juno**, flies the ship, plans routes, calls ships, answers questions and manages the day.

## 1. Principles
1. One device, everywhere: works in the base, ship yard, on foot, in a cockpit, on a station and on a moon (same state, same apps).
2. The desktop is real: launcher, dock, windows you can switch, notification shade, quick settings, global search, drag-free keyboard/gamepad/touch/voice control.
3. Juno is the front door: anything an app can do, you can say or type ("call the Wayfarer to Tycho Station", "fly me to the Moon", "what is my fuel", "set a timer for ten minutes").
4. Honest limits: calling a ship needs signal (range), a free dock/pad, fuel and credits; Juno says why when it cannot.
5. Emberglass style (doc 22): warm glass, amber/teal accents, large touch targets, AA contrast, reduced-motion and high-contrast modes.

## 2. The desktop
- **Status bar:** game clock (UTC and ship time), signal (bars from range to the nearest relay), battery, active ship chip, Juno orb (listening/thinking states), notification count.
- **Dock (always visible):** Juno, Ships, Map, Messages, Camera, Settings + launcher (all apps, search, categories, recent).
- **Windows:** one focused app plus a minimised tray; swipe/Tab to switch; Esc/B closes the Band.
- **Notification shade:** messages, contract updates, ship arrivals, price alerts, system warnings; actions inline (reply, accept, dismiss, snooze).
- **Quick settings:** brightness, volume, do-not-disturb, flight (radio) mode, reduced motion, high contrast, text size, voice on/off, haptics.
- **Global search:** apps, contacts, notes, messages, places, ships, commands.

## 3. Apps (all in the registry; status noted in the code)
**Assistant:** Juno (chat, voice, command palette, memory, skills list, briefing).
**Ships and flight:** Ships (fleet list, status, fuel, hull, livery, **Call ship**, **Choose ship to launch**, dock/undock), Autopilot (destination, route, ETA, engage/cancel, warp), Navigation Map (bodies, stations, routes, orbit info), Route Planner (waypoints), Dock Control (request docking, traffic queue, fees), Flight Log, Mission Planner (delta-v, windows).
**Money and work:** Wallet (balance, transactions, transfers, loans, insurance), Jobs (contracts, faction work), Market (prices, watchlist, alerts), Cargo manifest, Insurance and Claims, Taxes and Fees.
**People:** Messages (threads with crew, contacts and factions), Contacts, Mail, Crew roster, Social feed, Calls (voice via comms, ringtones).
**Productivity:** Notes, Calendar (events, game-time reminders), Clock (alarm, timer, stopwatch, world clocks), Calculator (scientific plus orbital helpers), Files (saves, photos, notes, exports), To-do, Contacts search, Documents viewer, Translator (alien/lingo glossary, offline phrasebook).
**Media:** Music (playlists, radio stations by body), Radio (in-world stations), Camera (photo mode, video clips), Gallery (screenshots and replays), Video player, News (in-world headlines from the economy simulation).
**Knowledge:** Codex (discoveries), Science (experiments), Encyclopedia (bodies, ships, factions), Weather and Space weather, Tutorials/Help.
**Self and system:** Health (vitals, oxygen, fatigue, radiation dose), Stats and Career (achievements, difficulty), Settings (accessibility, controls, audio, language, privacy), Security (lock, PIN/biometric, trusted devices), App Store (installable mods and themes, offline catalogue), Updates, Backup (export/import save), Developer console.
**Utilities:** Flashlight, Scanner (scan targets), Compass, Altimeter, Stopwatch, Unit converter, QR scanner, Voice recorder.

## 4. Smart-device features expected in 2185
Voice control and dictation, offline speech where the browser allows it, predictive text, notifications with actions, widgets on the home screen (clock, ship status, next event), share sheet (send a note or photo to a contact), clipboard history, screen recording, multi-device sync (save codes), biometric lock, emergency beacon (SOS: calls rescue and shares position), proximity file transfer, AR overlay (waypoint markers in the HUD), battery saver, accessibility suite (screen reader labels, large text, colour-blind palettes, one-handed mode), parental/safe mode, privacy dashboard, offline maps, language packs, digital ID and licences, ticketing (station passes, docking permits).

## 5. Juno: the AI assistant
- **Role:** copilot, autopilot, secretary, navigator, quartermaster. Smart, calm, warm, a little dry. Speaks in short, useful sentences; confirms anything costly or risky.
- **Understanding:** rule-based NLU that works offline and instantly (intents, entities, synonyms, numbers, durations, ship and body names, fuzzy matching, follow-ups like "and the cheaper one?"). Optional online model can sit behind the same interface later.
- **Skills (36):** call ship, launch/choose ship, dock/undock, autopilot to body/station/site, plan route, engage/cancel autopilot, warp, set course, status report, fuel/hull/cargo/credits queries, refuel and repair quotes, find nearest station, ETA, contracts list/accept, market price lookup, set timer/alarm/reminder, take a note, read notes, add calendar event, message contact, call crew, play music, take photo, weather/space weather, convert units, calculate, tell time, explain a term, tutorial hints, briefing (daily summary), settings changes (volume, brightness, theme), safety (SOS), small talk and jokes, "what can you do?".
- **Memory:** remembers your callsign, favourite ship, home base, last destinations, names you give things, habits (launch time); stored locally in `Save`-adjacent `fly.wrist.v1`; "forget everything" button.
- **Proactive:** low fuel, damaged hull, contract expiring, ship arrived, price drop on watched goods, long idle in orbit, unread messages; always dismissible, rate-limited.
- **Autopilot link:** Juno is the autopilot. "Engage autopilot" and "Juno, take us to the Moon" are the same action; the HUD shows Juno's phase and reasoning ("Burn at periapsis in 40 s").

## 6. Calling a ship (anywhere)
- **Where from:** base (ship rises on the elevator), a docked station or floating satellite that allows docking, a surface site with a pad, an orbit (rendezvous).
- **Rules:** you must own the ship; it must not be in flight with a crew, destroyed or impounded; you need signal; the destination must accept its size class (dock/pad free); fee = distance x size x urgency; ETA from distance and class speed; fuel is spent from the ship's tank; Juno reports each step ("Departing the base", "In transit", "Docking request sent", "Docked at Tycho Station, bay 2").
- **States:** idle, requested, departing, in-transit, arriving, docking, docked/landed, failed (with reason). Cancel while in transit returns the ship to its previous location at a penalty.
- **Choose a ship to launch:** from the Ships app at the base: pick any owned ship, it is summoned to the elevator platform (appears on the lift), you walk to the gantry, board.

## 7. Launch flow (base)
1. Choose the ship (console or Band). It appears on the elevator platform.
2. Walk to the gantry and **board**.
3. Press **Raise lift**: doors slide open, the lift climbs.
4. **Take off** at any time: while the lift is rising, or after it stops at the surface and the ship has rolled to the pad.
5. Landing reverses it (doc 23).

## 8. Technical design
- `lib/fly/wrist/assistant.ts` (NLU, skills, memory, proactive suggestions), `callship.ts` (summon state machine, fees, ETA, rules), `apps.ts` (registry, categories, search, per-app state reducers: notes, messages, contacts, calendar, alarms/timers, wallet ledger, music, gallery, settings, notifications), `store.ts` (persistence under `fly.wrist.v1`). All pure and unit-tested.
- `components/fly/Wrist.tsx`: the hologram desktop UI (status bar, dock, launcher, windows, shade, quick settings, search) with Juno chat and voice (Web Speech where available).
- Mounted once in `FlyApp`, available in every mode; `B` or the wrist button toggles; actions go back to the game through a small command bus (`WristHost`): `launchShip`, `setCourse`, `engage`, `openTerminalTab`, `callShip`.

## 9. Test plan
Intent parsing (every skill with several phrasings, entity extraction, ambiguity), call-ship rules and ETA/fee monotonicity, state machine order, reducers (notes/alarms/messages/wallet), app registry integrity (ids unique, every app has a category, summary, status), persistence round trip, safety (SOS, confirmations), plus Playwright screenshots of the desktop, Juno chat, Ships app and call-ship progress.
