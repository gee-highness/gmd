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
| In the game | `SpaceFlight.tsx` | ship attitude is now dynamic: sticks command body rates, autopilot/SAS command attitude targets, torque limited by inertia and RCS authority; at time warp the attitude is snapped to the target |
| Ship systems | `ship/systems.ts` | power pips, heat with hysteresis overheat, quadrant shields, hull/engine/scanner damage, repair |
| Collisions | `physics/collision.ts` | impulse resolution (restitution, friction, fixed structures), momentum conserved; the station is a solid in the space scene and impacts above 3 m/s damage the hull |
| Re-entry | `EarthFlight.tsx` | heating flux accumulates hull damage above 60 W/cm², hull loss = crash |

## Not built yet (honest list)
Rapier rigid bodies for collisions between ships/stations/props, physics grids (ship/station local frames with the player walking), depressurisation, shield-per-quadrant visuals, thruster-level control in the scene (the allocator exists and is tested but the scene still uses torque authority), SRP/gravity-gradient/tides in the live integrator (functions exist and are tested), N-body perturbations from other planets, relativistic effects (not needed), fluid slosh, cargo shifting, structural breakup, soft-body/rope tethers.
