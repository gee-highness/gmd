# 2185 design brief vs the game (gap list)

Source: the user's pasted brief (Star Citizen-style 2185 sim: seamless scale, physicalised ships, cargo mass, careers, medical, survival, law, and seven Earth regions). Checked against the code on 2026-12-15 by searching `src/lib/fly` and `src/components/fly`. A hit means code exists, not that it is as deep as the brief describes.

## Already in the game (some depth)
- Seamless ground, atmosphere, orbit, jump (no loading screens between them; quantum jump with align/spool/jump/approach).
- Cargo, SCU crates, insurance, mining, salvage, bounty, smuggling, wanted/law, air traffic, hangars, stations, contracts, station shops.
- Wrist computer (the brief's mobiGlas) with apps; Juno co-pilot.
- On-foot walking, elevators, ship interiors, boarding/breaching hooks, Earth ops hall.
- Earth places incl. Zurich dock (New Geneva area) and a procedural world.

## Missing or thin (candidates, in suggested order)
1. **Bioprinting respawn.** Death today = insurance payout and ship lost. Brief: neural imprint prints a new body at the nearest clinic; corpse and gear stay at the death site; medic players/NPCs can rescue first. Needs: clinic sites, death-site loot marker, "rescue before signal fades" timer.
2. **Injury and medical.** Per-limb health, bleeding/fracture/concussion, med-pens, med beds (tier 1-3). Not present.
3. **Survival.** Hydration/nutrition/temperature/oxygen exist only as wrist-app text; no heatstroke/hypothermia from armour vs climate.
4. **Physicalised ship systems.** Pull and replace power plant/cooler/relay mid-flight with a multi-tool, fires and venting. Not present (no multi-tool).
5. **Cargo mass and centre of mass.** Mass is used; asymmetric loading shifting handling is thin.
6. **Earth regions.** Missing or only named: Pacifica Sea-Wall / Neo-Tokyo Bay, Quito elevator tether (elevator code exists, not the tether-climber ride), Sahara solar-glass expanse, New Mombasa spaceport, Siberian permafrost zone, Atlantic sunken ruins (diving, underwater salvage).
7. **Inter-system jump-gate corridor.** Manual flight through a collapsing tunnel; only a minor "anomaly" mention now.
8. **Coupled/decoupled flight and stealth signature.** Flight assists exist (match velocity, limiter); IR/EM signature and quiet coasting past scans are not modelled.
9. **Distortion weapons, quantum snare, tractor-beam rifle.** Weapons exist; these specific tools mostly do not.
10. **Diegetic-only HUD / helmet visor.** HUD is on-screen; brief wants wrist/visor only.

## Notes
- Items 1-3 form one medical/survival slice and would reuse the death flow in `SpaceFlight.tsx` and `game/career.ts`.
- Item 6 reuses `procWorld.ts` and `worlds/sites.ts`; each region is a site + ops-hall style hub + a few contracts.
- Nothing here is started. Lag/stability work (30-no-lag-plan) comes first as requested earlier.
