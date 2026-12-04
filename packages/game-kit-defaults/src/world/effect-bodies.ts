import type { EffectRigidDebris, RigidDebrisHandle, WorkshopEngine } from '@adatechnology/game-vfx'
import { DEFAULT_MATERIAL, SPECK_SLEEP, debrisLayerOf } from '@adatechnology/game-physics'
import type { BodyId, SeamWorld } from '@adatechnology/game-physics'

/** Kg per cubic metre of a big effect piece that names no material and carries no mass of its own (a severed limb, a lump): about water, like flesh. */
const UNNAMED_DENSITY = 1000

/** The handle the effects keep for a piece: the engine's body. */
type EffectBody = RigidDebrisHandle & { readonly id: BodyId }

const bodyOf = (handle: RigidDebrisHandle): BodyId => (handle as EffectBody).id

/**
 * The world's rigid bodies as the effects' big debris see them (`EffectRigidDebris` of `game-vfx`): a bonnet, a door, a slab of a collapse becomes a
 * body of the engine, weighed by the recipe's mass or by the SDK material's density, bouncing as the recipe says, on the `debris` layer, so it meets the
 * ground, the furniture, the other debris and the player as every loose thing does. A piece smaller than `SPECK_SIDE` is a `speck`: it meets only the fixed world and
 * rubble, and sleeps by `SPECK_SLEEP` (a chip of a blast lies still at once and costs nothing from then on).
 */
export function createEffectRigidDebris(options: {
  readonly world: SeamWorld
  /** Kg per cubic metre of an SDK material (`game-destruction`'s `materials`), or undefined when there is no such material. */
  readonly densityOf: (materialId: string) => number | undefined
}): EffectRigidDebris {
  const { world, densityOf } = options
  return {
    add(launch) {
      const [hx, hy, hz] = launch.half
      const density = (launch.material !== undefined ? densityOf(launch.material) : undefined) ?? UNNAMED_DENSITY
      const layer = debrisLayerOf(launch.half)
      const id = world.createBody({
        shape: { kind: 'box', half: [hx, hy, hz] },
        motion: 'dynamic',
        mass: launch.mass ?? 8 * hx * hy * hz * density,
        position: [launch.position[0], launch.position[1], launch.position[2]],
        rotation: [launch.rotation[0], launch.rotation[1], launch.rotation[2], launch.rotation[3]],
        material: { ...DEFAULT_MATERIAL, restitution: launch.restitution },
        ...(layer === 'speck' ? { layer, sleep: SPECK_SLEEP } : { layer }),
        continuous: true,
        linearVelocity: [launch.velocity[0], launch.velocity[1], launch.velocity[2]],
        angularVelocity: [launch.spin[0], launch.spin[1], launch.spin[2]],
        // no object of the world owns it: the effects keep it
        user: 0,
      })
      const handle: EffectBody = { __rigidDebris: true, id }
      return handle
    },
    readPose: (handle, out, offset) => world.readPose(bodyOf(handle), out, offset),
    asleep: (handle) => world.isSleeping(bodyOf(handle)),
    remove: (handle) => world.removeBody(bodyOf(handle)),
  }
}

/** Lends the world's bodies to the effects' big debris (`WorkshopEngine.setRigidDebris`). */
export function lendEffectBodies(options: { readonly workshop: WorkshopEngine; readonly world: SeamWorld; readonly densityOf: (materialId: string) => number | undefined }): void {
  options.workshop.setRigidDebris(createEffectRigidDebris({ world: options.world, densityOf: options.densityOf }))
}
