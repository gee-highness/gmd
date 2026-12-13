# 15 · Star Citizen reference notes (for feel and UI parity)

Status: first research pass (web search, 2026-12-13). Earlier design work used general knowledge, not sourced notes. Keybinds change between patches: treat as defaults to mimic, not truth.

## Flight (sources: RSI Master Modes Guide comm-link 20053; Alpha 2.0 flight model notes; starcitizen.tools Quantum travel)
- **Master modes**: SCM (combat/manoeuvre: weapons, shields, precise flight, speed-limited) and NAV (fast travel; no weapons; quantum drive spools). Toggle by *holding* B; short transition delay.
- **Coupled vs decoupled** (IFCS): coupled = plane-like, velocity limiter, ship follows nose; decoupled = Newtonian, keeps velocity until counter-thrust. Mouse-aimed flight with a virtual joystick.
- **Quantum travel**: align with a marker, hold left mouse to spool (spool time scales with distance, destination must be calibrated), speeds reach interplanetary scale; quantum boost for short hops.
- **Seamless world**: planets, moons and stations are reached by flying; the starmap picks the route planet → moon → station.

## Controls (sources: starcitizen.tools Guide:Controls / Keybinds; community guides)
F interact · F1 mobiGlas · F2 starmap · R/Right-Alt+R flight ready · N landing gear / landing mode (hold N = auto-land) · B (hold) NAV/SCM · K VTOL (older: J) · C cruise control · WASD strafe, Space up, Ctrl down · M mining mode (LMB fire, RMB switch) · Left-Alt+J jettison cargo · U/I/O/P power (all/thrusters/shields/weapons), F5–F7 raise power · F8 lock/unlock target, 1–3 power-triangle pips.
Not found yet: crimestat/ESP defaults.

## UI patterns to match
mobiGlas (wrist computer, F1: starmap, missions, contracts, shop, inventory); per-ship HUD with MFD screens; power triangle for weapons/thrusters/shields; target lock pins; diegetic cockpit instruments.

## Gaps we have not researched yet (next passes)
Cockpit/HUD layout detail, MFD pages, mission/contract UI, inventory UI, quantum-travel visual/audio feel, landing/auto-land, EVA/on-foot, mining, cargo/trade UI, crimestat/security, ship customisation, accessibility. Need pass per topic with sources.

## Sources
- https://api.star-citizen.wiki/comm-links/20053 (Master Modes Guide)
- https://starcitizen.tools/Comm-Link:Design_Notes_-_Flight_Model_Changes_in_Star_Citizen_Alpha_2.0
- https://starcitizen.tools/Quantum_travel
- https://starcitizen.tools/Guide:Controls and https://starcitizen.tools/Keybinds
- https://starcitizen.tools/Comm-Link:MobiGlas
