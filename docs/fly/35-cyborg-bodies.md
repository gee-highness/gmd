# 35 - Cyborg bodies: plan to reach reference-level detail

Status: plan. The current kit (`src/lib/fly/npc/cyber/`) is a procedural prototype. It fits parts to the rig and the mechanics work
(pistons, gears, breathing plates, lights), but it is built from primitives (lathes, cylinders, tori, boxes). It cannot reach the level in
the references. This plan says how to get there, and gives a prompt to run it.

## 1. What the references actually show (the target)

| Reference | What carries its realism | What the game kit lacks |
|---|---|---|
| Full-body gunmetal soldier (front and back) | Hundreds of unique armour plates that follow muscle shapes; dark scratched metal; copper/orange wiring and hoses visible between plates; coil springs, hinge cylinders and bolts at every joint; articulated fingers; layered feet | Unique plates (ours are repeated rings); wear, scratches, grime; hands; real muscle-shaped silhouettes |
| Grey sculpt (ZBrush-style) | Anatomy first (pectoral, ribcage, abdomen, thighs) with plates floating just above it; exposed mechanical gaps between plates (tendons, cables, ball joints at the hips) | A sculpted anatomical base; plates with real thickness and edge bevels; the gap layer under the plates |
| Chrome woman (street) | Mirror chrome that only works with a real reflective environment; a seamless face with a metal skull cap and cheek plates; glossy black jacket and trousers with correct folds; articulated chrome hands | An environment map and good reflections; a face; hands; garments |
| Bronze woman (portrait) | A fully realised face (eyes, lips, lashes, skin); a smooth cranium with panel seams and a headphone-like ear unit; a neck of cable bundles; a bust shell with a sunken ring; layered shoulder and arm plating with hydraulics | A face and eyes; neck cabling; smooth sculpted shell surfaces; subtle panel seams and fine bevels |
| Blue-lit white woman (lab) | White ceramic shell with blue light lines tracing the surface; a glowing neural-lace on the head; lit circuitry under translucent plates; hundreds of small parts | Emissive circuit decals; translucent panels; bloom; micro detail |
| Wet lab figure | Translucent shell plates over a luminous core; lit joints; hoses and rain/steam; reflective wet look | Translucent materials; volumetric glow; lit joints (only the lighting and materials are relevant; the pose is not) |
| Woven-mesh and wire figure | Mesh fabric (hexagonal weave) over armour; hundreds of fine copper wires; a woven helmet | Alpha-textured mesh fabric; fine wire strands; micro-scale variation |

Common to all seven: (1) a believable anatomical silhouette first, (2) unique, bevelled, thick plates rather than simple solids,
(3) dense small parts (screws, springs, hoses, wires, vents), (4) physically based materials with wear and an environment to reflect,
(5) faces, eyes and hands that are done properly, (6) light as part of the design (emissive lines, bloom).

## 2. Honest gap analysis

- Ours is roughly 2-5 thousand triangles per body made from generated primitives with one shared material set. The references are
  hundreds of thousands to millions of triangles, hand-modelled or sculpted, with baked normal maps and painted textures.
- Detail of that kind cannot come from more primitive code. Adding "a million times more" detail with code gives noise, not design.
- It can be reached with an authored asset pipeline: model in Blender, bake detail into textures, ship a compact skinned mesh set that the
  game loads like the existing CC character pack. The game code stays small; the quality moves into the assets.
- A game budget still applies: a player body of 60-120k triangles near the camera, 15-30k at medium range, 3-6k at distance, and
  the number of draw calls kept low by merging parts that share a material (atlas).

## 3. Approach

### 3.1 Authored modular kit (the core change)
Keep the part catalogue (slots, stats, approval gate). Replace the procedural geometry of each option with an authored mesh module:

1. **Base body ("the chassis"):** the existing CC female/male rig body, sculpted/modified in Blender into an anatomical cyborg base: gunmetal
   or ceramic skin shell, exposed joint gaps, neck cabling, articulated hands. One base per build (female, male), skinned to the same bones, so
   the walk/idle/IK keep working.
2. **Plate sets per slot option:** each option (e.g. "Frame legs", "Lattice core") is a set of 15-60 plate meshes modelled to sit on the
   anatomy, every plate with thickness, bevels, panel lines and bolts, **skinned or rigidly parented** to the bone it follows.
3. **Mechanical layer:** pistons, springs, hinge cylinders, hoses and wires are separate meshes driven by small rigs (see 3.4).
4. **Faces, heads and hands:** a proper face (eyes with iris/specular, lashes, lips), cranium variants (smooth cap, ear unit, visor, lace),
   five-finger articulated robotic hands with a simple finger rig and grip poses.
5. **Colour and wear:** a material set (brushed steel, gunmetal, chrome, white ceramic, carbon, rubber, copper, glass, emissive) plus a
   packed wear/grime map (edge wear, scratches, dirt in crevices, oil) baked per module.

### 3.2 Pipeline (offline, in Blender, never stop the user's running Blender)
1. Reference sheet: collect the seven images into one Blender reference scene (local only).
2. Block out the anatomy with proportions matched to the CC rig (import the pack's mesh as the guide).
3. Model plates with hard-surface workflow (subdivision plus bevel weights, boolean panel cuts, array/curve modifiers for repeated detail).
4. High-poly to low-poly bake: normal, ambient occlusion, curvature, thickness, id-masks; pack into texture atlases per body region
   (2048 x 2048, KTX2/webp for the web build; ORM packed: occlusion/roughness/metalness).
5. Wire and cable generation: curves with bevel, a geometry-nodes scatter along surface paths between named sockets; export as merged
   meshes with a vertex-colour "stretch" mask so the game can flex them.
6. Skin and weight: plates rigidly parented to a bone (most), flexible parts (hoses, cloth, mesh fabric) weight-painted to two bones.
7. Export glTF (or the pack's `.json/.bin` format) per module; register modules in `catalog.ts` with the same slot ids.
8. Round-trip check in the design review page (`/fly/designs`): turntable plus the approval gate (unchanged).

### 3.3 Rendering in the game
- A real environment map (HDRI or `RoomEnvironment` baked) for all metal; correct for chrome. Metals look wrong without it.
- Bloom on emissive lines (a light post-process pass, switchable by the performance governor).
- Fresnel and clearcoat on ceramic; transmission/thickness for translucent plates (cheap approximation: alpha blend with a fresnel edge).
- Alpha-tested mesh fabric (hex weave texture) and wire strands as thin tubes with a shared material.
- Instancing for repeated micro parts; merge by material; LOD set: LOD0 near, LOD1 mid, LOD2 impostor-like silhouette.
- All of this must respect the existing frame-time governor (`docs/fly/33-performance-everywhere.md`).

### 3.4 Real mechanical movement (builds on what exists)
- Keep the pistons/gears driven from bone transforms (already implemented). Add: spring coils that compress with the limb (scale along their axis),
  tendon/cable tension (stretching splines between two sockets), sliding plates (a plate parented to the upper segment that overlaps the lower
  one and rotates with an offset ratio), finger and hand grip curl, shoulder/hip ball-joint compensation plates, servo whine hooks (audio).
- Layered idle from the videos folder (`D:\Code\videos\essay\blender\lib\idle.py`: min-jerk reaches, held targets, fast noise, irregular blinks)
  ported into `anim.ts`, plus secondary motion: hoses and antennae sway with a spring-damper, ear unit servo twitches, eyes saccade.

### 3.5 Design variety (1000+ unique bodies) with authored parts
- Keep slots and approval gate. With ~11 slots of 6-12 authored options each there are billions of combinations; uniqueness comes from slot
  choice, then colour, finish and wear seeds (a per-player wear seed that changes scratches and wire routing).
- Every authored option is shown in the design review page. Nothing ships in the game until it is approved there.

### 3.6 Content rules
- Attractive, stylised, non-explicit cyborg figures: armoured and sculpted, clothed or fully plated. No nudity, no sexualised posing.
  The anatomy studio's explicit content is never used. Reference images are used only for the technical vocabulary (plates, cables, materials).

## 4. Phases and acceptance criteria

| Phase | Work | Done when |
|---|---|---|
| P0 Rendering base | Environment map, bloom, tone mapping, material set, lighting rig in the review page and in game | The current kit looks metal rather than plastic; chrome reads as chrome |
| P1 Chassis | Sculpted base body, face, eyes, hands, neck cabling, skinned to the CC rig | Standing still, the bare chassis already looks like the "grey sculpt" and the "bronze" reference |
| P2 Hero modules | Author 1 module per slot (chest, legs, arms, shoulders, head), full detail | A combined body is side by side with the reference and reaches a similar plate density |
| P3 Mechanics | Springs, tendons, sliding plates, finger rig, layered idle | Walking, running and idle show visible mechanical motion at the joints |
| P4 Variety | 6-12 options per slot, colour/finish/wear seeds, approval gate, stats wired to gameplay | 1000+ visually distinct bodies from approved parts |
| P5 Performance | LODs, atlases, instancing, load time, governor hooks | 60 fps target at 1 body near plus 20 NPCs at medium distance on the user's hardware |

Estimated effort (honest): P0 is a day of code. P1 to P2 are the bulk of the work and are modelling time (days per module in Blender,
not hours), so the plan is to do hero modules first and fill variety afterwards. Anything claimed faster would not reach the reference.

## 5. Constraints
- Everything runs offline: Blender, local bakes, local tests. No downloads, no web searches or stock assets without asking the user first
  (data bundles are limited); say roughly how much data a download would use before asking.
- Heavy jobs (bakes, renders) only on mains power; show long jobs in the Terminal panel.
- Never stop or close the user's Blender. Stop only processes the session started.
- Private pack assets under `public/fly/people/private/` are never committed.

## 6. The prompt

Use this as the brief for the modelling/implementation agent (copy it as is):

> You are building the cyborg body kit for the 2185 game (repo `D:\Claude\gmd`, kit in `src/lib/fly/npc/cyber/`, rig = the CC pack at
> `public/fly/people/private/`, bones named `CC_Base_*`). The target is the seven attached reference images: a gunmetal armoured soldier
> (front and back), a grey anatomical sculpt with floating plates, a chrome woman, a bronze woman with a seamless cranium and ear unit, a
> white ceramic woman with blue light lines, a translucent-shelled figure with lit joints, and a woven-mesh figure with copper wires.
> Goal: attractive, non-explicit, fully plated or clothed cyborg bodies at that level of detail, viable for a real-time game.
>
> Work in Blender, offline. Model, do not generate with code primitives:
> 1. A chassis: anatomical base body matched to the CC rig, with exposed joint gaps, neck cable bundles, articulated five-finger hands and
>    a proper face (eyes, lashes, lips) plus cranium variants (smooth cap with panel seams, headphone-style ear unit, visor, neural lace).
> 2. For every slot in `catalog.ts` (head, neck, chest, shoulders, armL/armR, waist, legs, back, finish, glow), model 6-12 plate sets. Each plate
>    has thickness, bevels, panel lines, bolts and wear; plates follow muscle and bone shapes; sets include a mechanical layer
>    (hinges, pistons, spring coils, tendons, hoses, copper wires, vents) visible in the gaps between plates.
> 3. Bake high-poly to low-poly (normal, AO, curvature, thickness, wear mask), pack ORM atlases (2048), keep near-camera bodies at 60-120k
>    triangles with LODs at 15-30k and 3-6k. Merge by material to keep draw calls low.
> 4. Rig: plates parented rigidly to the bone they follow; flexible parts weighted to two bones; sockets for pistons/tendons named
>    `sock_<limb>_<n>` so the game can drive them. Export glTF per module with a manifest matching `catalog.ts` ids.
> 5. In the game: add an environment map and bloom, load modules in `buildCyber`, keep the approval gate (nothing shows until approved in
>    `/fly/designs`), keep stats and abilities per option, drive springs/tendons/sliding plates from bone motion, and port the layered idle from
>    `D:\Code\videos\essay\blender\lib\idle.py` into `anim.ts`.
> 6. Acceptance: side by side with the references the body reaches a comparable plate density, silhouette and material quality; chrome reflects
>    the environment; joints visibly work during walk, run and idle; 1000+ distinct bodies from approved parts; frame-time governor respected.
>
> Constraints: offline only (ask before any download and say how much data it uses); heavy jobs only on mains power and shown in the
> Terminal panel; never stop the user's Blender; nothing explicit; never commit `public/fly/people/private/`; do not commit or push unless asked.
> Show the owner turntable screenshots after each module and wait for approval before continuing.
