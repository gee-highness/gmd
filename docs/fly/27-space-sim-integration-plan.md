# 27 · Plan: the ways of playing from Star Citizen, in our own game

Researched 14 Dec 2026 (builds on [15](15-star-citizen-reference.md)). We take **how it plays**, never its names, ships, art,
maps, voices or text. Everything here is our own 2185 setting, and single-player and offline unless stated.

"Have" means the code exists; it does **not** mean it has been played through and judged. Each stage ends with a play-through.

## Feature map

| Area | How that game plays | Ours today | To do |
|---|---|---|---|
| Flight | Two master modes (manoeuvre / travel), coupled or free-drift, cruise hold, speed limiter | SCM/NAV, speed limiter, match velocity, simple controls (new) | Drift (decoupled) toggle, cruise hold, mouse aiming |
| Quantum travel | Pick on the star map, line up, spool, streak, drop out near the target | Jump to any world, station, site or city (new) | Star map picking, drive classes and fuel, interdiction, routes through several jumps |
| Landing | Ask control for a pad or hangar, gear down, hold for auto-land | One-key landing (new) | Call control (L held), assigned pad, hangar doors, gear key, touchdown marker |
| Seamless world | Walk from bed to planet with no loading screen | Vault, lift, surface, fly, space, land, walk | Walk about inside your own ship in flight; station interiors |
| On foot | First person, carry and use things, shops, guns | Walk, run, EVA, board | Interact wheel, carry crates, shop counters, tools, ground combat |
| Survival and medical | Injuries, medical beds, regeneration at a chosen clinic, loss of carried items | Cabin air, fire, venting, wake at home after a crash | Health and injuries, clinics, choose where you wake, what you keep |
| Contracts | Phone-like app: delivery, bounty, salvage, mining; gated by place, standing, record | Dock jobs, contracts, career | One contracts app on the wrist computer, markers in the world, multi-step missions |
| Reputation and law | Standing with organisations; a wanted level with patrols and ways to clear it | Factions, reputation, transponder and patrol checks | Visible wanted level, pursuit, fines, clearing it, restricted zones |
| Trade and cargo | Buy and sell by location, load by hand or tractor beam, secure cargo | Economy, cargo release and securing, salvage grapple | Physical crates you carry and stack, tractor tool, price history |
| Mining and salvage | Scan rocks, fire a beam, hold power in a band, collect, refine; scrape and break wrecks | Scan, salvage, fuel scoop | Mining laser mini-game, asteroid fields, refinery orders, hull scraping |
| Ship systems | Power triangle, swappable parts, signatures (heat, emissions), damage and repair | Power pips, component slots, systems damage, radar ping | Engineering screen, repair by hand, part shop, signatures on the HUD |
| Combat | Target lock, guns, missiles with guidance types, flares, shields by face | Lock, fire, shields, missiles (partial) | Guided missiles and countermeasures, gimbals, lead marker, AI wings that fight back |
| Fleet and ownership | Buy, rent, insure, call ships to a pad | Hangar, roster, call a ship, insurance | Rentals, insurance timers, parking and storage by location |
| Crew | Multi-crew seats, hired or friends | Hired crew with perks | Seats you can walk to; crew doing jobs you can see |
| Multiplayer | Shared persistent universe, parties | None | Not planned: needs servers and data. Decide later |

## Order of work

1. **Easy to fly and get anywhere** (now): simple controls, one-key landing, quantum jump, key card on screen.
2. **Arriving feels real:** call control, assigned pad, hangar doors, gear, star map picking, jump fuel and interdiction.
3. **Something to do:** contracts app with world markers, delivery with crates you carry, bounty, salvage, mining.
4. **Being there:** walk inside your ship, station and city interiors, shops, health and clinics.
5. **Consequences:** wanted level and pursuit, reputation gates, guided missiles and countermeasures, repair by hand.
6. **World life and looks:** traffic, crowds, shadows and post effects, the downloaded materials and skies.

## Limits

- This runs in a browser on a 2 GB laptop GPU. Visual detail will not match a native big-budget game; the target is the play.
- Multiplayer and server-run economies are left out on purpose.

## Sources

- https://starcitizen.tools/Guide:Quantum_Travel
- https://api.star-citizen.wiki/comm-links/20053 (master modes)
- https://starcitizen.tools/Guide:Controls
- https://starcitizen.tools/Contracts and https://starcitizen.tools/Reputation_System
- https://starcitizen.tools/Medical_beds
