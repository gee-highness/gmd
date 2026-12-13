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

## Research pass 3 (signatures, missiles, mobiGlas, landing)

Sources: starcitizen.tools (E-War, Missiles, Ship_emissions, Contracts), Doctrine guides (radar, stealth, missiles), RSI support (landing/MFD), RSI Comm-Links (Electronic Warfare, MobiGlas).

- **Signatures:** three emissions: IR (three wavy lines), EM (lightning bolt), cross-section (diamond in brackets). HUD shows IR and EM on target status, not cross-section. Background noise near a target hides weak signatures. Our plan: heat → IR, power draw → EM, hull size → CS.
- **Locks:** radar lock with T (also 5/7). Missile operator mode (middle mouse): target must sit in a large thin circle, small circle = acquired, second circle = locked. Guidance IR (fast, fooled by flares), EM (middle), CS (slow, hard to counter). Only one lock per rack. HUD: bottom-left countermeasure ammo; bottom-right missile seeker/count/locks.
- **mobiGlas apps:** Contract Manager (contracts depend on area, CrimeStat, reputation), cargoManager (inventory), EasyShop (buy/sell), starmap, comms. Contract types: bounty (CrimeStat targets, guild certification), salvage, delivery, mining (paused).
- **Landing:** request via comms MFD, mobiGlas or Left-Alt+N; works within 5–7 km; ATC assigns pad/hangar by ship size; outposts without services allow free landing.
- **Quantum travel:** tap B spools, hold B jumps, destination via starmap, interdiction possible.
- **MFDs:** multiple screens per ship, cycle by keybind; comms is one of them.
- **Still unsourced:** exact cockpit layouts (we design our own per family).
