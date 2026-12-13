# 18 · Inspiration from other games (research pass)

Sources are web search summaries (guides, wikis, reviews); treat specifics as indicative. Each idea is mapped to a concrete feature for /fly and listed in `TODO.md`.

| Game | What it does well | Take for /fly |
|---|---|---|
| **Kerbal Space Program** | Maneuver nodes, staging and Δv readouts, science by body and situation, contracts, tech tree | Built: maneuver nodes, science, contracts, tech tree. Next: staging Δv, orbit map, rendezvous aids |
| **Elite Dangerous** | One Frame Shift Drive for jumps and supercruise, jump range from drive, mass and fuel, fuel scooping from hot stars (heat risk), Full Spectrum and Detailed Surface scanners pay for exploration, Engineers upgrade modules for materials and rep | FSD-style assisted cruise option, scooping at gas giants/stars with heat, two-step scan payout (system survey then surface map), module upgrades (engineers) |
| **Outer Wilds** | Progress is knowledge only (no gear curve); the Ship Log persists across loops; rumor-mode graph with question-mark nodes for partial knowledge | Codex / ship log with a rumor graph: partial entries become full as you scan and visit |
| **X4: Foundations** | Modular station building, autotraders and autominers, trade-route planning, fleet orders; orders given to a ship become mission objectives when you pilot it | Station building, route automation for owned ships, order queue |
| **Space Engineers** | Block grids, collision damage scales with speed, sub-grids share power and conveyors, thrusters give linear force while gyros rotate, grid AI flies waypoints | Block-based ship builder (replaces primitives), per-block damage, thrusters vs gyros (our allocator and reaction wheels already split this) |
| **No Man's Sky** | Base building (anywhere), freighters with crew, discovery log and scan visor | Base building on any world, freighters as mobile hubs, discovery log shared with the codex |
| **Mass Effect** | Separate Paragon and Renegade meters unlocking dialogue; loyalty missions per crew member grant powers; codex readers love lore; planets scanned from orbit reveal resources; Mako exploration | Crew roster with loyalty missions, two reputation axes, orbital scan and probes, rover (surface vehicle) missions. (No useful result for mass relays: design them as optional fast-travel gates) |
| **FTL / Starsector** | Crew manning systems, permanent crew loss, ship variety (ten ships with their own style), pursuing fleet raises pressure per jump | Crew stations (shields, weapons, repair), permadeath crew, pursuit timer on long jumps |
| **Orbiter / Children of a Dead Earth** | Orbiter: non-spherical gravity, orbital decay, docking ports, but no damage; CoaDE: real-tech ship design, real orbit mechanics in combat | We already model J2, decay and damage; next: real-tech part catalogue for ships, orbital combat intercept maths |

## Build order (value per effort)
1. Codex / ship log with rumor graph (shared by scan, science, sites, lore)
2. Two-step scan payout + orbital scan probes (feeds science and contracts)
3. Fuel scooping with heat
4. Crew with loyalty missions and two reputation axes
5. Orbit map and rendezvous aids; staging Δv
6. Station building and route automation; block-based builder
