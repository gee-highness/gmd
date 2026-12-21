# 36. The Launch Hall (a building on the ground, replacing the underground Vault)

Status: PLAN (21 Dec 2026). Replaces the start in docs/fly/23-base-plan.md (the base under the elevator). Sits inside the one scene (doc 34): no scene swap, the player never leaves the world.

## 0. What the owner asked for
- The start is a **building on the ground**, not an area underground.
- **Huge from the outside.** From the inside you only see the part you are allowed to see (the public and pilot sections). The rest of the building is storage for spaceships and stays sealed.
- You **request a ship** (screen, console, or Wren). It **rises out of the floor on the elevator** in front of you. At floor level you **climb in**; the **roof opens**; you **fly out and take off**.
- Plan it very well, **especially the inside parts that you can see**.
- Use assets from the Videos folder, the V-Me Studio folder and anything else on this laptop.
- Brand the facilities with a **parody stand-in** (the way GTA does), not a real company.

## 1. Brand (stand-in)
Real companies are not used (the game is original, no real brands). The operator is **STARBLINK ORBITAL LOGISTICS** ("Blink and you're in orbit."), a cheerfully over-confident launch-services firm.
- Logo: a four-point star made of a blink-slash. Colours: signal amber (#ffb454, the game's Emberglass accent) on graphite, with one cyan "uplink" dot.
- Building name: **Starblink Launch Cathedral, Home Hub** (each hub gets its own: "Starblink Gigahangar 7, Mbabane").
- Voice: ads on lobby screens, over-the-top slogans ("Your ship, your sky, our fine print."), a mascot sign (a smiling comet). Wren can read the slogans.
- Signage rules: all text is data in `base/hangar.ts` so it can be swapped; no real logos, no real brand names anywhere in the game files.

## 2. The building from the outside
- **Footprint** about 420 m x 300 m, height about 70 m at the hall, stepped down to 18 m at the lobby wing. A long low **public wing** (lobby, lounge, briefing, workshop windows) on the pad-facing side, a vast **hall block** behind it, and a **storage block** (blank, windowless, ribbed cladding, huge loading doors, stack of silo vents) that dominates the skyline. Wind-swept concrete apron all round, hazard-striped taxi lines, floodlight masts, a control tower, tank farm.
- **Roof iris** over the launch hall: two sliding leaves (about 220 m x 110 m each) that open along the long axis; closed it reads as a plain roof, open it frames the sky.
- **The home pad** is outside, in front of the public wing, so a ship that lands can either park on the pad or taxi in; ships requested from storage come up inside.
- Placed in the **real world** at the home hub's lat/lon using the Earth layer's ground height (flattened apron blended into the terrain), so approaching from the air shows one continuous building.
- Materials: the project's own PBR sets (brushed, forged, ceramic, anodised, titanium from `public/fly/people/private/tex/pbr/` and `art/make_pbr.py`), the Orbital Station hull textures (`D:\Code\Blender Projects\01 Orbital Station\textures`, procedural and the owner's own), concrete and diamond plate from `gfx/pbr.ts`.
- Lit by the real sun and sky of the scene; interior lit separately (section 4).

## 3. The sections: what you can and cannot see
```
                         N (storage block, sealed)
 +-----------------------------------------------------------+
 |  STORAGE BLOCK: 5 stacked bays under the hall floor and      |
 |  behind the hall (blank, sealed shutters, status lights)     |
 +-----------------------+---------------------+---------------+
 | Workshop (glass)      | LAUNCH HALL         | Pilot lounge  |
 | tune, loadout, outfit |  open floor 220x220 | + Briefing    |
 |                       |  ELEVATOR PAD in    |               |
 |                       |  the centre         |               |
 +-----------+-----------+---------------------+---------------+
 |            ATRIUM / LOBBY (you wake here, glass front)       |
 |  reception, ad screens, fleet board, service door outside    |
 +--------------------------------------------------------------+
                         S (apron, pad, world)
```
Allowed (walkable): **Atrium** (start), **Reception and Fleet board**, **Pilot lounge** (sofa, kitchen, career TV), **Briefing room** (star map, mission wall, market), **Workshop gallery** (loadout bench, ship status; the workshop floor itself is behind safety glass), **Launch hall** (a raised **observation gallery** along the south edge and an **apron-level floor** around the elevator pad), **Outside** via the atrium doors.
Sealed (visible only as shapes): storage shutters, a lit "Bay 3: Kestrel" board, pipes, shafts. A staff door says "AUTHORISED PERSONNEL" and does not open; one gag line from Wren the first time you try it.
The existing rooms in `base/layout.ts` (quarters, command, science, lounge, bay, workshop) map onto the new sections: quarters become the **Crew rest suite** upstairs (keep bed, wardrobe; reachable by a stair, later), command becomes **Briefing**, science becomes **Codex gallery**; their screens, props and the walker collision keep working.

## 4. The inside, designed
Eye height 1.62 m. Every room has: a ceiling light pattern, one accent colour, signage, a focal point, three small stories (props that say who works here), and no empty wall longer than 6 m.

**Atrium (wake-up)**: 36 m x 24 m, 14 m high, full-height glass front facing the pad and the landscape (you see nature through it, so the later "step outside" is continuous, no jump). Polished graphite floor with an amber inlaid arrow pointing to the hall; reception desk with a hologram of the brand star; two ad pylons; potted plants; a big arrivals/departures board listing your fleet ("Kestrel: Bay 3: READY"); a coffee kiosk; ceiling of louvres with warm strip lights. Ambient: soft hum, distant hangar machinery, muzzak sting.

**Launch hall (the showpiece)**: 220 m x 220 m, 60 m ceiling, steel truss roof with the iris leaves above and a gantry crane. In the centre a 200 m x 200 m **elevator pad** flush with the floor, hazard-striped border, corner beacons and chase lights (the existing `elevator.ts` rebuilt to sit at floor level). Walls: giant numbered bay doors, painted ship-class stencils (S0 to S4), cable runs, fuel lines, yellow railings, wind socks and a "DAYS WITHOUT AN INCIDENT: 0" board. The observation gallery (3.5 m above the floor) has windows, a glass floor strip down onto the pad and a console where you call a ship.

**Pilot lounge**: warm wood-effect panels, sofa, coffee table, kitchen counter, career TV, window onto the pad, a dartboard with an astronaut's head on it.

**Briefing room**: round holo table with the star map, mission wall, market board, comfortable chairs, a model rack of ship models (small versions of your fleet).

**Workshop gallery**: glass wall onto a workshop floor (engines on stands, an arm, sparks), loadout bench and status panel on the gallery side.

**Lighting**: baked-feeling: one warm key, cool screen glow, emissive strips, subtle volumetric light beams from the roof gaps, IBL from the local HDRI (kept small). Night: amber strips and floodlights. **Sound**: reverb per space, door whoosh, hangar PA, Starblink jingles (synthesised).

## 5. The call, rise, board, open, launch sequence
1. **Request**: Fleet board, launch console on the gallery, or "Wren, bring the Kestrel". Prompt: "Bay 3 is bringing the Kestrel up."
2. **Staff-ahead**: siren and amber beacons; a PA line; the pad's hazard lights pulse; safety railings extend around the pad; a countdown on the board.
3. **Rise**: the pad (with the ship on it) rises from -60 m to floor level in about 14 s: the shutters below slide, you see the nose, then the whole ship appear ("see it come up"). Hydraulic servo sounds, floor tremor, steam vents.
4. **Floor level**: pad locks (clunk), rails retract; prompt **E: Board**. The ship's hatch lowers for you (existing `canBoard`).
5. **Seat**: you sit; the camera blends into the seat (existing `fly` blend).
6. **Roof opens**: the iris leaves slide apart (about 10 s) while the pre-flight checklist ticks; sky floods in.
7. **Launch**: hold Space; the ship climbs vertically through the opening; the building shrinks below. No scene swap, same world.
- **Return**: land on the apron or the pad, taxi/lower; or fly in through the open roof; the pad then lowers the ship into storage (reverse), the roof closes, you are back in the atrium.
- **Different ship**: pressing the fleet screen swaps what rises; the previous one is lowered first.
- **Skip** is always available; reduced motion shortens it.

## 6. Technical design (reuse what exists)
- `src/lib/fly/base/hangar.ts` (new, pure data): building footprint, sections, doors, glass, props, screens, brand text, the sealed-section list, the elevator pad rectangle; walkable test and collision reuse `solidMove` and the existing `layout.ts` collision maths. Unit tests: nothing overlaps, every allowed section is reachable from the atrium, every screen has a standing spot, sealed doors stay closed.
- `src/components/fly/hangarScene.ts` (new): builds the building from the data (exterior shell, public wing, hall truss, roof iris, bay shutters, atrium glass, props, signage) with the shared PBR materials; instanced where repeated (trusses, panels, railings) to keep draw calls low (this machine is GPU-bound: aim for under 60 draw calls and one merged exterior mesh, no per-frame allocation).
- `onFoot.ts`: `startInVault` becomes `startInHall`; the stage names stay (`vault` = inside the building, `lift` = pad rising or lowering, `surface` = outside) so saves keep working; the player starts at the atrium door spot; WAKE spot moves; `buildVault` is replaced by `buildHall`, built at the home hub on the ground (no descent, no underground cut).
- `elevator.ts`: pad at floor level, shaft downward (-60 m, depth for S4), shutter leaves instead of surface hatches; keep the beacons, chase lights and pistons; add the rising camera shake and the safety rails.
- Roof iris: new `roofIris(open)` in `hangarScene.ts`; a ship leaving while `iris < 0.95` is blocked by a soft invisible ceiling that pushes back and shows "Roof opening" (never clips the roof).
- Streaming: the building is built when within 5 km (existing rule for the Vault) and the apron height is blended into the terrain; far away it is a simplified single-mesh LOD.
- Performance budget: exterior LOD0 under 120k triangles, interior under 200k visible, textures reuse existing sets (no new large downloads), HDRI small.
- Tests: layout unit tests; a smoke test that `buildHall` creates the named groups and disposes cleanly; screenshots of each section with the preview browser (atrium, hall, pad rising, roof open) and a fps check against the 57/44 fps pad/city numbers.

## 7. Assets on this laptop (survey, 21 Dec 2026)
Usable (own or CC0, checked):
- `D:\Code\v_me_studio\public\environment\models\studio-loft.glb` (20 MB, 43 meshes, the owner's own Blender export): a modern loft interior; reuse as a **reference and as props source** (sofa, shelves, lamps) for the pilot lounge. Re-export a trimmed copy (under 3 MB) with Draco, do not ship the 20 MB file.
- `D:\Code\v_me_studio\public\environment\hdri\*.hdr` (studio_small_09, rosendal_park_sunset, venice_sunset, kloofendal_48d): for interior reflections; the game already has the 1k skies in `.fly-data/skies`.
- `D:\Code\Blender Projects\01 Orbital Station\textures` (hull albedo, height, roughness, tiles, foil, blanket, skin): own procedural textures, good for the hall cladding and the pad deck; `scripts/textures_real.py` can regenerate.
- The game's own PBR sets and `art/make_pbr.py` (brushed, carbon, forged, ceramic, anodised, titanium, rubber, leather).
- V-Me's CC0 furniture list (Poly Haven, chairs, tables, plants, lamps): the files are not on disk (only the list and fetch script), and fetching them uses data: **ask first** (about 25 files, a few MB each after resizing).
- `D:\Claude\gmd\public\models\houses\*.glb`: existing placeholder buildings; reference only.
Not used:
- The Videos folder: it holds the owner's own 2185 gameplay captures (useful as before/after references, not as assets) and two third-party mod archives for another game (copyrighted, not used; the game is original).
- `studio-data\anatomy` (private nude-anatomy project): never used for anything but the cyborg bodies already shipped untextured.

## 8. Phases
1. **Data and tests**: `hangar.ts`, layout, collision, sealed sections (small, safe).
2. **Shell**: exterior, atrium, hall, apron, placed at the hub; start the game inside the atrium, step outside through the glass doors.
3. **The pad**: elevator at floor level, request flow (board, console, Wren), rise sequence, boarding.
4. **Roof iris and launch**: opening, soft ceiling, flying out, return and lowering.
5. **Public sections**: lounge, briefing, workshop gallery, props, screens, signage, brand pass, sound.
6. **Polish**: lighting, LOD, performance pass, screenshots, tests, build.
Each phase ships a build that still starts, so nothing is half-broken.

## 9. Open decisions (defaults chosen)
- Exact brand name: **Starblink Orbital Logistics** (parody). Change in one place (`hangar.ts`).
- Crew rest suite upstairs: later phase, not in the first build.
- Storage block is never enterable; only seen from outside and through the bay shutters.
