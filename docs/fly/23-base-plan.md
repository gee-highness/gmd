# 23. The Vault base (under the elevator)

Status: planned and built in stages. Style: Emberglass (doc 22). Reuses ideas and pieces from the V-Me repo (`v_me`, read only; see "From V-Me").

## 1. The idea
The vehicle elevator (docs/fly/ShipYard) does not end in a void: it ends in a **base** carved under the landing pad. Land on the ground, roll onto the lift, the ground **closes over you with sliding doors**, the lift descends, and you step out into the base: a handful of rooms with working screens, a bed, a kitchen, a workshop and the ship waiting in the bay. Launching reverses it: walk to the bay, board, the lift rises, the doors slide apart, the ship rolls out.

## 2. Flow (surface to base to surface)
1. **Land** at the home hub (any ship, any size class S0 to S4). Touch down on the pad. No clipping: the model stands on its gear (`ShipModel.foot`).
2. **Capture**: the pad rail rolls the ship onto the lift platform (reverse of launch `sled`).
3. **Seal**: the platform hazard border lights; siren; two **surface leaves slide shut** over the shaft (`iris` 1 to 0). Player and ship are under the doors, the sky disappears.
4. **Descend**: lift 1 to 0 (about 5 s) with shake and chase lights; shaft walls scroll past.
5. **Arrive**: bay lights come up, the bay doors slide open (a second pair of sliding doors on the base side), "Welcome home" toast.
6. **Walk** in first person (keyboard, gamepad, touch stick) through the rooms; use screens; sleep, cook, repair; **Launch** from the bay console reverses everything.
Skip is always available. Reduced motion: cut instead of descend animation.

## 3. Layout (metres, plan view, origin at the shaft centre, +Z south)
Shaft: the lift platform is 200 m x 200 m (fits S4 capital ships); the *walkable* base is human scale and sits beside the bay, so the base is built at human scale (1 unit = 1 m) around a **Bay gallery** that looks out over the lift.

```
            N
 +-----------+-----------+-----------+
 |  Quarters |  Command  |  Science  |   row A (z -14..-4)
 |  (bed,    |  (map,    |  lab,     |
 |  wardrobe)|  fleet,   |  codex)   |
 +----door---+----door---+----door---+
 |  Lounge   |   BAY     | Workshop  |   row B (z -4..8)
 |  kitchen  |  gallery  |  outfit,  |
 |  TV, sofa |  + lift   |  HUD      |
 +-----------+-----------+-----------+
                S : lift shaft opening (bay doors) to the south
```
Rooms (6): **Bay gallery** (hub, 12 x 12, lift door south), **Command** (10 x 10), **Quarters** (10 x 10), **Workshop** (10 x 12), **Lounge** (10 x 12), **Science lab** (10 x 10). Doors 2.4 m wide, sliding, auto-open within 3 m. Ceiling 4 m (bay 8 m).

## 4. Screens (each is a holographic wall panel; walk up, press E / tap)
| Screen | Room | Opens (Terminal tab) | Notes |
|---|---|---|---|
| Fleet board | Bay gallery | Fleet | buy/select, launch button |
| Mission wall | Command | Jobs | contracts, faction jobs |
| Star map | Command | Worlds | route plotter |
| Market | Command | Market | trade |
| Codex wall | Science | Codex + Science | discoveries |
| Crew roster | Quarters | Crew + People | hire, talk |
| Loadout bench | Workshop | HUD + ship slots | HUD editor, outfitting |
| Status panel | Workshop | Status | damage, repairs |
| Career TV | Lounge | Career | achievements, difficulty |
| Console | Bay gallery | Launch | starts the launch sequence |
Screens are real 3D quads with the Emberglass hologram look; interacting opens the existing panel (`Terminal`) at that tab, as an overlay.

## 5. Props (nothing floats, nothing clips)
Quarters: bed, wardrobe, nightstand lamp, rug, window-wall. Lounge: sofa, coffee table, TV, kitchen counter with stove and sink, fridge, dining table + stools, plant. Command: central holo table, two chairs, wall screens. Workshop: workbench, tool wall, parts shelves, engine stand, welding arc light. Science: sample cabinet, microscope bench, globe hologram. Bay: railing, cargo crates, fuel line, hazard-striped floor, status gantry, fire locker. Everywhere: strip lights, vents, pipes, door frames, signage, floor decals.
Every prop is an axis-aligned footprint in `base/layout.ts`; a unit test proves **no two props overlap, no prop intersects a wall or door swing, every room is reachable from the bay, and every screen has a standing spot in clear floor** ("I don't want clipping anywhere").

## 6. From V-Me (reused ideas, no code dependence)
- **Build pieces** (`environment/build-items.ts`): shelves, desk, whiteboard, speaker, neon sign, spotlight, mic stand, pillar, glass wall: used as the style source for props.
- **Interaction points** (`environment/interactions.ts`): sit, lie, lean, switch, open, pick up: the same verbs for the sofa, bed, lights, doors, crates.
- **Switchable lights** (`lights.ts`) and day/night: base lights on switches; quarters lights follow the clock.
- **Sliding doors** (`doors.ts`) and **openables**: the surface leaves and the bay doors.
- **Sets / backdrops**: the Command room uses the "newsroom" and "studio" set styling for its wall screens.
- **Sound** (`performer/sound.ts`: 26 moods, 53 sfx, all Web Audio): ambient base hum, door whoosh, lift servo, lounge music, kitchen sizzle. Game audio already has a WebAudio engine, so only the recipes are borrowed.
- **NPC life** (`LIFE_PLAN.md`, routines and conversations): crew members have routines: cook in the lounge, work at the bench, sleep in quarters; they talk when you pass (uses `npc/` memory).
- **Poly Haven models**: V-Me fetches 500+ CC0 models; its model folder is empty here and the game has no network, so props are procedural now and a "swap in a real model" slot is left in each prop (`model?: url`).

## 6b. Textures and lighting
All surfaces use the procedural PBR set (`gfx/pbr.ts`): concrete walls, diamond-plate floors, hullPanel partitions, darkMetal frames, hazard decals. Warm Emberglass lighting: amber strips, cool screen glow, soft IBL (`gfx/env.ts`), tone mapping on.

## 7. Technical design
- `src/lib/fly/base/layout.ts`: pure data and geometry helpers (rooms, doors, screens, props, collision AABBs, `walkable(x,z,r)`, `moveWithCollision`, path check, `interactionAt`). Fully unit-tested.
- `src/lib/fly/game/landseq.ts`: the landing timeline (`LAND`): pad, sled in, seal (doors slide shut), descend, arrive, open. Reuses `seqAt`.
- `src/components/fly/baseScene.ts`: builds the 3D base from the layout (walls with door gaps, floors, ceilings, props, screens, lights) with PBR materials; returns `update(dt, state)` and `dispose()`.
- `src/components/fly/BaseView.tsx`: first-person controller (WASD / arrows / stick / touch), collision via the layout, head bob, interaction prompt, screen overlay hosting `Terminal`, launch console. New `Mode = 'base'` in `FlyApp` (`?mode=base`).
- Landing hook: the existing arrival/landed handlers route to `mode=base` with `?arrive=1` to play the descent first.
- Save: `Save.base = { visited, lightsOff, lastRoom }`.

## 8. Test plan
Layout unit tests (no overlap, reachability, screen standing spots, door widths, props inside rooms); landing sequence order and monotone lift; Playwright screenshots of every room (daylight rule does not apply underground) and of the sealing doors and descent frames.

## 9. Build order
1. Plan (this doc). 2. `layout.ts` + tests. 3. `landseq.ts` + tests. 4. `baseScene.ts` (rooms, props, screens). 5. `BaseView.tsx` + `FlyApp` mode + landing hook. 6. Sliding surface leaves + descent in `ShipYard`. 7. Audio and NPC routines. 8. Polish and screenshots.
