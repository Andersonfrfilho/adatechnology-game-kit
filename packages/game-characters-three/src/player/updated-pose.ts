/**
 * The body as its `update` left it, kept at the first `reach` after that update (`PlayerAvatar.whileUpdated`): every node of the body as built, the root aside. A trial or a read
 * asked after the reach (a module's deferred job, which the host runs after the room's reach) puts the body back to that pose for the call and then to the reached one. The turns are
 * kept as both the quaternion and the angles and written back as they were, so putting a pose back changes no number of it. Nothing is allocated after it is made.
 */
import type * as THREE_NS from 'three'

import type { ArmReach } from './arm-reach'

type RawQuaternion = { _x: number; _y: number; _z: number; _w: number }
type RawEuler = { _x: number; _y: number; _z: number }

/** Numbers kept a node: its position, its turn as a quaternion and as angles, its scale. */
const NODE_NUMBERS = 13

export interface UpdatedPose {
  /** `update` has posed the body: nothing is kept until the next reach. */
  updated(): void
  /** A reach is about to move the body: the pose `update` left is kept, at the first one after the update. */
  reaching(): void
  /** Puts the body back to the pose `update` left, when a reach has moved it since; true when it did (`backToReached` undoes it). */
  toUpdated(): boolean
  backToReached(): void
}

export const createUpdatedPose = (root: THREE_NS.Object3D, armReach: Pick<ArmReach, 'suspend' | 'resume'>): UpdatedPose => {
  const nodes: THREE_NS.Object3D[] = []
  root.traverse((node) => {
    if (node !== root && !(node as THREE_NS.Mesh).isMesh) nodes.push(node)
  })
  const updatedNodes = new Float64Array(nodes.length * NODE_NUMBERS)
  const reachedNodes = new Float64Array(nodes.length * NODE_NUMBERS)
  const state = { kept: false, swapped: false, applied: false }
  const keep = (into: Float64Array): void => {
    let k = 0
    for (const node of nodes) {
      const q = node.quaternion as unknown as RawQuaternion
      const e = node.rotation as unknown as RawEuler
      into[k++] = node.position.x
      into[k++] = node.position.y
      into[k++] = node.position.z
      into[k++] = q._x
      into[k++] = q._y
      into[k++] = q._z
      into[k++] = q._w
      into[k++] = e._x
      into[k++] = e._y
      into[k++] = e._z
      into[k++] = node.scale.x
      into[k++] = node.scale.y
      into[k++] = node.scale.z
    }
  }
  const put = (from: Float64Array): void => {
    let k = 0
    for (const node of nodes) {
      const q = node.quaternion as unknown as RawQuaternion
      const e = node.rotation as unknown as RawEuler
      node.position.x = from[k++]!
      node.position.y = from[k++]!
      node.position.z = from[k++]!
      q._x = from[k++]!
      q._y = from[k++]!
      q._z = from[k++]!
      q._w = from[k++]!
      e._x = from[k++]!
      e._y = from[k++]!
      e._z = from[k++]!
      node.scale.x = from[k++]!
      node.scale.y = from[k++]!
      node.scale.z = from[k++]!
    }
    root.updateMatrixWorld(true)
  }
  return {
    updated() {
      state.kept = false
    },
    reaching() {
      if (state.kept || state.swapped) return
      keep(updatedNodes)
      state.kept = true
    },
    toUpdated() {
      if (!state.kept || state.swapped) return false
      keep(reachedNodes)
      put(updatedNodes)
      state.applied = armReach.suspend()
      state.swapped = true
      return true
    },
    backToReached() {
      put(reachedNodes)
      armReach.resume(state.applied)
      state.swapped = false
    },
  }
}
