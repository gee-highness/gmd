# 28 · Plan: fly yourself to space, then jump (2185)

Status: **plan only**, 14 Dec 2026. Goal: you fly the whole way. Lift off, aim up, be in orbit in about two minutes, point at
the Moon, jump, fly down, land. No cutscenes, no loading screen, no way to wreck the ship by not knowing a rule.

## 1. What happens today (measured in the flight model, full throttle)

| Nose | Time to 120 km | Speed there | Verdict |
|---|---|---|---|
| straight up | 5 min 26 s | under 1 km/s | too slow, falls back |
| 60° | 5 min 59 s | 1.3 km/s at 94 km | too slow, no orbit |
| 40° | 7 min 29 s | 2.2 km/s at 101 km | too slow, no orbit |

Orbit needs 7.8 km/s. Today the only way up is the **J** jump added today, which works from the pad and skips the climb.

## 2. The flight you will get (Earth to the Moon)

| Time | You do | The ship does | You see and hear |
|---|---|---|---|
| 0:00 | Hold **Space** | Lifts straight up, gear folds at 30 m | Dust ring, engine rumble, city drops away |
| 0:05 | Turn with **A D** toward the Moon marker | Turns, holds height | A Moon marker on the screen edge leads you round |
| 0:10 | Aim up, hold **W** | **Ascent drive** lights once above 500 m and nose above 25° | Plume grows, a shove of sound, camera eases back |
| 0:32 | keep aiming | 10 km, past 1 km/s | Cloud layer punches past, contrail, the horizon starts to curve |
| 0:52 | | 40 km | Sky goes dark blue to black, stars out, plasma glow on the nose |
| 1:45 | | 100 km: **SPACE** | Sound falls to a hull hum, loose items drift |
| 2:00 | let go of **W** | Settles into orbit by itself | "ORBIT" call, Earth fills the lower screen |
| 2:05 | Point at the Moon, press **J** | Spools 3 s, jumps | Streaks, tunnel light, a thump on arrival |
| 2:20 | Fly, or press **L** | 100 km over the Moon; lands if asked | Real Moon relief coming up, height and sink rate |

Times come from a profile capped at 7 g with the heat limit below (10 km at 22 s, 100 km at 106 s, orbit speed at 118 s,
measured from drive light-up). They are a design target until the real flight model meets them in a test.

## 3. Controls (one set, everywhere)

| Key | Does |
|---|---|
| Mouse (click to take aim, Esc to release) | Point the nose where you look |
| **↑ ↓** | Nose up / down (up means up, which reverses today's simple setting) |
| **A D** | Turn |
| **W** / **S** | More / less speed. Let go: the ship keeps itself safe |
| **Space** / **Shift** | Straight up / down |
| **J** | Quantum jump (map, or straight away if you are facing a marker) |
| **L** | Land for me |

Nothing else is needed for this trip. Gear, hover/wing mode, shields against heat and drive changes are automatic.

## 4. What the flight computer does (you still steer)

- **Never burns up:** speed is capped by height so heating stays under 40 W/cm² (damage starts at 60): about 1.3 km/s at sea
  level, 2.1 at 20 km, 3.5 at 40 km, 5.4 at 60 km, orbital by 80 km. The HUD shows the cap as a marker on the speed bar.
- **Never hits the ground:** nose lifts if the next six seconds would reach terrain or a building.
- **Let go mid-climb:** drive eases off and the ship holds its height instead of falling.
- **Nose down:** drive cuts, airbrake comes out, speed comes down under the same heat cap on the way in.
- **Orbit assist:** above 100 km, releasing **W** trims to a stable orbit over a few seconds.
- **No running dry:** ascent and jumps never use the reserve needed to land.
- **Near cities:** the drive will not light below 500 m.

## 5. Why it is believable in 2185

- **Fusion torch drive** (already the game's deep-space fiction): the thrust to weigh 7 g of push is its job.
- **Inertial dampers:** the crew feels about 2 g. The HUD shows drive g and felt g, so the numbers stay honest.
- **Magnetic heat shield:** the glow is real physics (heating rises with speed cubed); the cap is the shield's rating.
- **Quantum drive** (fiction): works only clear of thick air and deep gravity, so below 100 km the marker reads
  "CLIMB TO ENGAGE" with a height bar. This is what makes the climb matter.
- Real and used as is: gravity, air thinning with height, orbital speed, distances, the Moon's relief.

## 6. Look, sound and screen

- **Plume** that changes shape with air pressure (tight and bright low down, wide and faint in vacuum); heat shimmer.
- **Sky** that darkens with real air density; stars fade in; curved horizon with a thin blue rim.
- **Clouds** you pass through, with a brief white-out and buffeting; sonic crack at Mach 1.
- **Plasma glow** on the leading edges when heating passes 10 W/cm².
- **Camera:** eases back and widens with speed, small shake in thick air, off if "reduce motion" is set.
- **Sound:** rumble and wind low down, fading with the air to a hull hum in space.
- **Screen:** one ascent strip (height, speed with cap marker, "space in 0:40"), the destination marker, one line of
  advice ("Aim up", "Ease off", "You are in space: J to jump"). Everything else stays out of the way.

## 7. Making it smooth (the problems to fix, in order)

1. **The seam at 120 km.** The Earth view hands over to the space view. The space model treats Earth as a ball of one
   radius, the Earth view as the true flattened shape, so height can jump by up to about 14 km between them, and at high
   latitudes a point near the ground reads as underground. Both must use one shape.
2. **The picture at the seam.** Coastlines, clouds, lighting and camera must match on both sides, cross-faded over 1 s,
   with no frozen frame. Load the space view in the background from 60 km.
3. **Terrain at speed.** At 2 km/s the map cannot stream fine tiles: drop detail by height and speed, never stall.
4. **Frame time.** Hold 30 fps or better on this laptop through the whole climb; lower resolution first, effects second.
5. **Time step.** At orbital speed the flight model must stay stable at 30 and at 144 fps.

## 8. Build order, each step playable

| Step | Work | Done when |
|---|---|---|
| A | Ascent drive, heat-capped speed, let-go hold, orbit assist | Test: pad to 100 km within 110 s, orbit within 130 s, hull untouched, at 30 and 144 fps |
| B | Mouse aim, ↑ ↓ reversed, ascent strip, destination marker, advice line | A first-time player reaches orbit with no instructions |
| C | Seam: one Earth shape, background load, cross-fade | No height or picture jump, checked at the equator, Canaveral and 60° north |
| D | Jump gated to space, align by facing the marker, arrival 100 km up | Earth to Moon to touchdown in one sitting |
| E | Plume, sky, clouds, glow, camera, sound | Screenshots and your own judgement |
| F | Other worlds (Moon, Mars, gas giants' refusal), saves mid-climb, touch and gamepad | Each world up and down once |

Acceptance for the whole: three full trips in a row with no crash, stall, jump in height or lost control, then install.

## 9. Not included

Docking by hand at orbital stations, air traffic and clearance calls, and multiplayer. See [27](27-space-sim-integration-plan.md).
