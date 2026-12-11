// The liquids of objects a module draws and moves itself (`ModuleHost.holdLiquid`): the fuel in a molotov's bottle in the hand, the same bottle in flight.
import type * as THREE_NS from 'three'
import type { HostLiquid, Quat, Vec3 } from '@adatechnology/game-contracts'
import type { FluidWorld } from '@adatechnology/game-fluids'

export interface HeldLiquidsDeps {
  readonly THREE: typeof THREE_NS
  readonly fluids: Pick<FluidWorld, 'addContainer' | 'removeContainer' | 'setTransform'>
  readonly view: { bindContainer(id: string, object: THREE_NS.Object3D): void; unbindContainer(id: string): void }
}

export interface HeldLiquids {
  /** Puts `liquid` in `object` (a three.js `Object3D`, its +Y up, its origin the inner bottom centre) until the returned function is called; nothing for anything else. */
  hold(object: unknown, liquid: HostLiquid): () => void
  /** Keeps every container on its object's pose (and its velocity, so the liquid sloshes): once a frame, before the liquids step. */
  sync(dt: number): void
  /** How many it holds now. */
  readonly count: number
}

interface Held {
  readonly object: THREE_NS.Object3D
  readonly last: Vec3
  readonly position: Vec3
  readonly rotation: Quat
  readonly velocity: Vec3
  hasLast: boolean
}

const NOTHING = (): void => undefined

export function createHeldLiquids({ THREE, fluids, view }: HeldLiquidsDeps): HeldLiquids {
  const held = new Map<string, Held>()
  const at = new THREE.Vector3()
  const turn = new THREE.Quaternion()
  return {
    hold(object, liquid) {
      if (!(object instanceof THREE.Object3D)) return NOTHING
      object.updateWorldMatrix(true, false)
      object.getWorldPosition(at)
      object.getWorldQuaternion(turn)
      const position: Vec3 = [at.x, at.y, at.z]
      const rotation: Quat = [turn.x, turn.y, turn.z, turn.w]
      const id = fluids.addContainer(liquid.container, { position, rotation })
      view.bindContainer(id, object)
      held.set(id, { object, last: [at.x, at.y, at.z], position, rotation, velocity: [0, 0, 0], hasLast: true })
      return () => {
        if (!held.delete(id)) return
        view.unbindContainer(id)
        fluids.removeContainer(id)
      }
    },
    sync(dt) {
      for (const [id, entry] of held) {
        entry.object.updateWorldMatrix(true, false)
        entry.object.getWorldPosition(at)
        entry.object.getWorldQuaternion(turn)
        const { position, rotation, velocity, last } = entry
        position[0] = at.x
        position[1] = at.y
        position[2] = at.z
        rotation[0] = turn.x
        rotation[1] = turn.y
        rotation[2] = turn.z
        rotation[3] = turn.w
        for (let axis = 0; axis < 3; axis++) {
          velocity[axis] = entry.hasLast && dt > 0 ? ((position[axis] ?? 0) - (last[axis] ?? 0)) / dt : 0
          last[axis] = position[axis] ?? 0
        }
        entry.hasLast = true
        fluids.setTransform(id, position, rotation, velocity)
      }
    },
    get count() {
      return held.size
    },
  }
}
