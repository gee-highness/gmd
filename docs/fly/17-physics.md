# Physics system

What runs in the game now, what is verified, and what is still to build. Tests live next to each module.

## Layers
| Layer | Module | State |
|---|---|---|
| Solar-system motion | `worlds/frames.ts`, `sim/spaceflight.ts` | patched conics, SOI hand-over, Kepler coast + RK4 burns, **J2 oblateness** in the integrator (node regression ≈ -5°/day verified) |
| Rigid body (6-DOF) | `physics/rigidbody.ts` | quaternion + body-frame ω, full inertia tensor from the mass layout (hull, tank, cargo, parallel-axis), CoM shift as propellant burns, Euler equations with gyroscopic coupling, RK4. Verified: angular momentum and energy conserved, intermediate-axis instability, torque = Iα |
| Thrusters | `physics/thrusters.ts` | per-thruster position/direction/max/spool; forces and torques emerge from the layout (CoM offset twists the ship); bounded least-squares allocator for force + torque; standard layout with main engines and 24 RCS jets |
| Attitude control | `physics/attitude.ts` | PD with saturation (hold heading / SAS), rate command (stick), velocity limiter with coupled/decoupled damping |
| Environment | `physics/forces.ts` | J2 (all bodies), exponential drag, solar radiation pressure, gravity-gradient torque, tidal acceleration |
| Thruster control in the game | `SpaceFlight.tsx` | attitude torque is now produced by 24 RCS thrusters through the allocator with spool-up; HUD shows RCS activity |
| In the game | `SpaceFlight.tsx` | ship attitude is now dynamic: sticks command body rates, autopilot/SAS command attitude targets, torque limited by inertia and RCS authority; at time warp the attitude is snapped to the target |
| Ship systems | `ship/systems.ts` | power pips, heat with hysteresis overheat, quadrant shields, hull/engine/scanner damage, repair |
| Collisions | `physics/world.ts` (Rapier WASM, headless), `physics/collision.ts` | Rapier world with CCD: the ship is a dynamic box, each station kind has compound colliders (collar mouth left open); a ram at 30 m/s bounces, spins the ship and destroys the hull. `collision.ts` keeps the tested impulse maths for lightweight cases |
| Explosions | `fx/explosion.ts`, `fx/ExplosionFx.ts` | vacuum: brief flash, free-expanding dilute gas shell, ballistic debris that never slows, no blast wave and no sound; atmosphere: Sedov-Taylor fireball R=ξ(Et²/ρ)^(1/5), blast ring, buoyant smoke, drag-slowed debris, overpressure and sound delay; fragments conserve momentum and carry 35% of the energy, small pieces fly faster; tanker explosions scale with fuel. Short slow-motion so the blast can be seen |
| Cargo, slosh, cabin | `physics/cargo.ts`, `slosh.ts`, `pressure.ts` | crates slide with Coulomb friction when released (V) and shift the CoM and inertia; fuel slosh pendulum disturbs the ship; hull breaches vent through a choked orifice, cabin pressure and crew consciousness timers (loss of crew when it runs out); all live in the space scene |
| Perturbations | `sim/spaceflight.ts` | Sun and Moon third-body terms and solar radiation pressure are live next to J2 |
| Re-entry | `EarthFlight.tsx` | heating flux accumulates hull damage above 60 W/cm², hull loss = crash |

## Not built yet (honest list)
Rapier rigid bodies for collisions between ships/stations/props, physics grids (ship/station local frames with the player walking), depressurisation, shield-per-quadrant visuals, relativistic effects (not needed), fluid slosh, cargo shifting, structural breakup, soft-body/rope tethers.
