# @adatechnology/game-vehicles-driving

Driving for vehicles, without three.js and without a game. The arcade driver is the car of the game, extracted: a pure step over a state, with every number an option.

```ts
import { createArcadeDriver, vehicleCorners } from '@adatechnology/game-vehicles-driving'

const driver = createArcadeDriver({ maxForward: 20 })
driver.place(0, 0, 0)
const world = {
  blocked: (x, z, yaw) => vehicleCorners(driver.spec, x, z, yaw).some(([a, b]) => isSolid(a, b)),
  bodies: () => zombies.map((z) => (z.alive ? z : undefined)),
}
const { state, events } = driver.step({ throttle: 1, brake: 0, steer: 0, handbrake: false }, dt, world)
// events: crash, noise (crash, engine, horn), run_over (kill, knock, push), horn
```

The driver never touches a game: the host applies damage, shakes the camera, kills the bodies and plays the sounds from the events. Tested against the game's own `carUpdate` cut from `jogo.js` (positions and events frame by frame).

## Semi-simulation

`createSemiSimDriver(spec)` is the driving the Frota document asks for: a single rigid body with a low centre of mass, a spring and damper on each wheel measured against the ground under it (`world.ground(x, z)`), longitudinal and lateral tyre forces apart inside a friction circle, an automatic gearbox with a simulated RPM, a handbrake that locks the rear wheels, surfaces (`dry_asphalt` 1.0, `wet_asphalt` 0.75 with aquaplaning above 90 km/h, `dirt` 0.65, `grass` 0.55, `mud` 0.4 that bogs a vehicle without four-wheel drive, `blood` 0.5) and damage that changes how it drives (`driver.condition`: a flat tyre pulls to its side, a damaged suspension rolls more, an engine under 30% fails at full throttle and can die uphill). Fuel use follows the RPM, the cargo and the engine (up to +40% when wrecked). `semiSpecFromStats` builds a spec from the design ratings; `impactEnergy`, `bodyDamage`, `vehicleDamageFromImpact` and `speedLoss` are the run-over formulas of section 08. There is no team code for it: the document's numbers are the tests, and no golden is claimed.

## Running over people (`createRunOver`, spec 008 T6.26)

`createRunOver(options)` runs in the `actors` phase of the tick: for each car above 1 m/s it asks the physics world for the agents (layer `agent`) under the car's box and strikes each once while it stays under the car. The approach speed goes to `runOver()` with the `RunOverRules`: `push` (below 3 m/s: the agent is moved aside and the car is held by `holdDrag`), `knock` (up to 8 m/s: `crowd.knockDown`, plus damage that grows with the energy) or `kill` (above: `crowd.kill`; the dying velocity goes to the corpse layer). The collision is perfectly inelastic: the car loses `m/(M+m)` of the approach and takes the impulse at the agent's point. The crowd is matched structurally (`RunOverCrowd`), so the package does not import `game-crowd`. The pair `vehicle`-`agent` is not a collision pair: an agent is never a wall.

Also, `vehicleDescFromSemi(spec, { chassis })` turns a semi-simulation spec into the engine's vehicle description (wheels, torque and tyre curves, gearbox, differentials), and `createPhysicsInputMapper()` maps the driving controls to its input.

## Scripted flight (`createFlyBy`, `createFlightPath`)

Planes and helicopters crossing a scene, without three.js. `createFlyBy({ kind, bounds, seed, ... })` makes the aircraft enter from beyond one edge of the scene rectangle, pass over it and leave beyond the other, by seed (same seed, same flight); `createFlightPath({ kind, waypoints })` flies waypoints you choose (`hold` seconds on a waypoint makes a helicopter hover there). The path is a smooth curve sampled by arc length: a plane keeps its speed, a helicopter accelerates (`accel`), brakes to a stop over a hold and leaves. `path.sample(t, out)` is a pure function of the time and writes into `out` (no allocation); `flyBy.step(dt)` advances by a fixed step and keeps `flyBy.previous` for interpolation.

```ts
const flyBy = createFlyBy({ kind: 'helicopter', bounds: { minX: -80, maxX: 80, minZ: -60, maxZ: 60 }, seed: 'patrol-1', hover: 8, altitude: 40 })
// each fixed step:
const pose = flyBy.step(1 / 60) // { x, y, z, yaw, pitch, roll, speed, rotor, hovering, done }
```

The pose is in the frame of the `game-vehicles-three` groups (front on +z, right on -x; `yaw` 0 looks along +z and grows towards +x; `pitch` positive nose up; `roll` positive banking right), not the arcade driver's frame. The aircraft crosses the scene on a straight line through a point over it (a bend at cruise speed needs a radius of `v²/(g·tan bank)`, wider than a scene); the sway (`weave`) is capped to what `maxBank` allows. The heading is smoothed once along the path (two box filters over the distance flown in 0.75 s) and the bank is `atan(v²·turn/g)` of that heading's slope, so it changes smoothly and always leans to the side the nose turns to. A plane banks into its turns (up to `maxBank`) and pitches with its climb (`startAltitude`, `endAltitude` give a take-off from or a landing beyond the edge); a helicopter leans nose down while it accelerates, rolls into turns and, hovering, sways and bobs by a few decimetres. `rotor` is the rotor or propeller speed as a share of nominal (0.85 hovering, 1 at cruise). A scripted aircraft is not a driven body: it has no footprint and no navigation cell, so the host registers none. `game-vehicles-three` draws it (`createAircraftFlight`).
