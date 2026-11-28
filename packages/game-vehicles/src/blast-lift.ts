/**
 * How a vehicle's own tank blast throws its body up, from the blast wave and not from a script: the reflected impulse of the wave (`bodyImpulse`, Kinney and Graham) on every patch
 * of the floor, read at that patch's distance from the tank, summed into one upward impulse that acts at the point the patches weigh it to. The same charge lifts a light car with a
 * wide floor close over it and barely moves a bus; a motorcycle shows the wave little floor. Divided by the mass it is the speed the body leaves with, and off the middle it tips it.
 */
import { bodyImpulse, DEFAULT_BLAST_IMPULSE } from '@adatechnology/game-contracts'
import type { Vec3 } from '@adatechnology/game-contracts'

/** Patches of the floor along the length and across the width the wave is summed over. */
const LENGTH_PATCHES = 12
const WIDTH_PATCHES = 6

export type TankBlastLiftParams = {
  /** Joules of the tank blast (`PartDef.explodes.energy`). */
  readonly energy: number
  /** Kilograms of the body thrown (the sum of its parts, the chassis body's mass). */
  readonly mass: number
  /** Middle of the tank, in the vehicle's space (x along it, y up, z across). */
  readonly tank: Vec3
  /** The floor the wave meets: from the rear to the front (x), half the width (z), its height (y) and the body's full height for the inertia. */
  readonly floor: { readonly rear: number; readonly front: number; readonly halfWidth: number; readonly y: number; readonly height: number }
}

export type TankBlastLift = {
  /** Upward impulse on the body, N·s. */
  readonly impulse: number
  /** Where it acts, in the vehicle's space, on the floor. */
  readonly point: Vec3
  /** Speed the free body leaves the ground with, m/s. */
  readonly speed: number
  /** Turn it takes from the impulse off its middle, rad/s about x (roll) and z (pitch). */
  readonly spin: { readonly roll: number; readonly pitch: number }
}

const NO_LIFT: TankBlastLift = { impulse: 0, point: [0, 0, 0], speed: 0, spin: { roll: 0, pitch: 0 } }

export function tankBlastLift(params: TankBlastLiftParams): TankBlastLift {
  const { energy, mass, tank, floor } = params
  const length = floor.front - floor.rear
  const width = floor.halfWidth * 2
  if (!(energy > 0) || !(mass > 0) || !(length > 0) || !(width > 0)) return NO_LIFT
  const tnt = energy * DEFAULT_BLAST_IMPULSE.tntPerJoule
  const patchArea = (length / LENGTH_PATCHES) * (width / WIDTH_PATCHES)
  let impulse = 0
  let momentX = 0
  let momentZ = 0
  for (let i = 0; i < LENGTH_PATCHES; i++) {
    const x = floor.rear + ((i + 0.5) * length) / LENGTH_PATCHES
    for (let k = 0; k < WIDTH_PATCHES; k++) {
      const z = -floor.halfWidth + ((k + 0.5) * width) / WIDTH_PATCHES
      const share = bodyImpulse(tnt, Math.hypot(x - tank[0], floor.y - tank[1], z - tank[2])) * patchArea
      impulse += share
      momentX += share * x
      momentZ += share * z
    }
  }
  const pointX = momentX / impulse
  const pointZ = momentZ / impulse
  const middleX = (floor.front + floor.rear) / 2
  const height = Math.max(floor.height, 0.1)
  // a box's inertia about its middle: m (a^2 + b^2) / 12
  const pitchInertia = (mass * (length * length + height * height)) / 12
  const rollInertia = (mass * (width * width + height * height)) / 12
  return {
    impulse,
    point: [pointX, floor.y, pointZ],
    speed: impulse / mass,
    spin: { roll: (-pointZ * impulse) / rollInertia, pitch: ((pointX - middleX) * impulse) / pitchInertia },
  }
}
