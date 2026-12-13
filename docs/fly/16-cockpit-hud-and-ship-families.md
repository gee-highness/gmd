# 16 · Cockpit, HUD and ship families (plan from the Star Citizen research)

Original designs only: we take the *structure* (careers, roles, sizes, component slots, HUD vocabulary) and draw our own ships and names. Sources: RSI "Shipyard: Careers and Roles" (comm-link 16163), "Ship Technical Information" (16172), "Other Ship Items" (16193), "Components, Power, Signatures" (20263), Master Modes Guide (20053), Alpha 2.0 flight-model notes (15031), starcitizen.tools Ship components / Guide:Controls. Gaps still unsourced: target brackets and weapon/ammo HUD detail, IR/EM/cross-section signatures, cockpit layout photos.

## What the research says
- **Careers** (6): Military, Transport, Exploration, Industrial, Support, Competition. **Roles** include fighter, interdiction, drop ship, bomber, freight, passenger, data, pathfinder, expedition, touring, mining, salvage, science, agriculture, medical, refuelling, repair, reporting, racing; prefixes light/medium/heavy.
- **Sizes**: snub/vehicle, small, medium, large, capital. Swappable items (power plant, cooler, shield generator, quantum drive…) come in sizes; about 3:1 output per size step; each item port takes one type and size. Snubs usually have no quantum drive or fuel intakes (they need a parent ship).
- **Speeds**: small racers/fighters SCM ~250–350 m/s, big freighters ~75–125. SCM limit comes from the ship's braking ability per axis; afterburner ≈ 2× SCM. G-force meter + "G-safe" limiter (boost turns it off).
- **Power**: triangle between weapons / shields / engines (thrusters); more pips = stronger but hotter; components have minimum power; heat and EM emissions follow power choices.
- **Modes**: SCM (manoeuvre/combat) and NAV (fast travel, quantum spool). Coupled vs decoupled flight.

## Our cockpit/HUD spec (build order)
1. **Master modes** SCM / NAV (hold B), with spool bar; NAV allows quantum-style autopilot jumps and time warp, SCM is manual and limited. ✔ started in `SpaceFlight`.
2. **Flight readouts**: speed vs SCM limit, G-force meter, throttle, vertical/horizontal speed, fuel/Δv, altitude, mode, coupled/decoupled state.
3. **Power triangle** (engines/shields/weapons) with pips, heat bar, minimum-power rule; engines pips scale thrust.
4. **Targeting**: on-screen brackets with distance/name for the destination and nearby bodies, lock pins.
5. **MFD screens** (holo): nav, power, ship status, cargo, comms; controller-first navigation.
6. **mobiGlas wrist computer** (F1): starmap, contracts, shop, inventory (later phase).
7. Controls: KB/mouse flight stick emulation, gamepad, touch; defaults copy Star Citizen keys where sensible.

## Ship families (original, 6 careers × sizes) — names are ours
Size classes: S0 snub/vehicle, S1 small, S2 medium, S3 large, S4 capital. Every ship has the same slot kinds: power plant, cooler, shield, thrusters, quantum/torch drive, weapons, cargo/utility.
| Career | Role | Ship | Size | Design idea (not copied) |
|---|---|---|---|---|
| Starter | courier | **Kestrel** (have) | S1 | bubble-canopy VTOL scout |
| Starter | runabout | Skiff (planned) | S1 | two-seat sightseeing hopper |
| Military | fighter | Shrike | S1 | single-seat dart, canted twin fins |
| Military | heavy fighter | Harrier | S2 | two-seat, ventral turret |
| Military | interdictor | Snare | S2 | long boom with a field-emitter ring |
| Military | drop ship | Hearth | S3 | boxy bay doors fore and aft, 12 marines |
| Military | bomber | Anvil-wing | S2 | flying wing, internal bay |
| Military | frigate/capital | Picket (planned), Bulwark | S3/S4 | spine ship with side gun galleries |
| Transport | light freight | Wayfarer (planned) | S2 | modular cargo spine |
| Transport | freight | Gamepad Hauler (planned) | S3 | three-deck controller-shaped hauler |
| Transport | heavy freight | Meridian (planned) | S4 | fusion-drive Mars Line hauler |
| Transport | passenger | Lantern | S3 | ring-lit liner, lounge deck |
| Transport | data runner | Whisper | S1 | tiny, huge antenna, no cargo |
| Exploration | pathfinder | Compass | S1 | long-range scout, jump-beacon layer |
| Exploration | expedition | Odyssey | S3 | rover bay, lab, greenhouse |
| Exploration | touring | Skiff / Prism | S1/S2 | glass-roof sightseer |
| Industrial | mining | Digger (planned) | S2 | drill boom |
| Industrial | heavy mining | Behemoth | S3 | rock crusher barge |
| Industrial | salvage | Scrapper | S2 | grapple claws, shredder |
| Industrial | science | Orrery | S2 | sensor drum, sample lab |
| Industrial | agriculture | Hydro | S3 | rotating grow drum |
| Support | medical | Mercy | S2 | med bay, stretcher bay |
| Support | refuelling | Cistern (planned) / Pump | S3/S1 | hose reels and drogue |
| Support | repair | Wrench | S2 | robot arms |
| Support | reporting | Newshawk | S1 | camera pods, broadcast dish |
| Competition | racing | Streak | S1 | weaponless needle, huge thrusters |
| Snubs/vehicles | — | Pup (snub fighter), Rover, Hopper | S0 | launched from a parent ship |

Each ship gets: size class, SCM limit (from thrust/mass and braking), cargo, crew, slots, drive family, E/IR/cross-section numbers (once signatures are sourced), a "why it flies" card, paint masks.

## Next
Implement HUD items 1–4 in `SpaceFlight` (master modes, readouts, power triangle, target brackets); then ship data schema (`class`, `size`, `slots`) and the roster above as data (models later); then research passes on MFD/HUD details and signatures.
