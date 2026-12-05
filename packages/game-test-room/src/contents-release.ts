/**
 * What a piece holds (`userData.contents` of a drawn stack: the letters in a mailbox) is let go when what it lay on is gone. The drawn stacks are children of the piece's
 * root, not parts of it, so a break that takes the floor of the container leaves them where they were, in the air; here each is checked against what is still drawn of the
 * piece and, if nothing carries it, it becomes a free item of the room that falls.
 */
import type * as THREE_NS from 'three'
import type { Vec3 } from '@adatechnology/game-contracts'
import { discardObject3D } from '@adatechnology/game-shapes-three'

/** A box as the renderer gives it: min x, y, z then max x, y, z, world space. */
export type DrawnBox = readonly [number, number, number, number, number, number]

/** How far (m) under a stack the top of a drawn box may be and still carry it (a letter lies 3 mm over the floor of its box). */
export const CONTENTS_REST_GAP = 0.03

/** Whether any drawn box is under the stack: it overlaps the stack on the ground plane and its top is within `CONTENTS_REST_GAP` of the stack's bottom, or above it. */
export function isCarriedBy(boxes: readonly DrawnBox[], stack: { readonly min: Vec3; readonly max: Vec3 }): boolean {
  return boxes.some((box) => box[3] > stack.min[0] && box[0] < stack.max[0] && box[5] > stack.min[2] && box[2] < stack.max[2] && box[4] >= stack.min[1] - CONTENTS_REST_GAP && box[1] < stack.max[1])
}

export interface ContentsReleaseHost {
  readonly THREE: typeof THREE_NS
  /** The root of the piece, or undefined when it is not in the room. */
  rootOf(objectId: string): THREE_NS.Object3D | undefined
  /** What is still drawn of the piece. */
  boxesOf(objectId: string): readonly DrawnBox[]
  /** The catalogue id of a stack's item, or undefined when the room has no such item. */
  itemIdOf(item: string): string | undefined
  /** Puts a free item in the room. */
  spawn(itemId: string, position: Vec3): void
}

const stacksIn = (root: THREE_NS.Object3D): THREE_NS.Object3D[] => {
  const found: THREE_NS.Object3D[] = []
  root.traverse((node) => {
    if (node.userData.contents) found.push(node)
  })
  return found
}

/** After a break of `objectId`: lets go of every stack nothing carries any more. Answers how many. */
export function createContentsRelease(host: ContentsReleaseHost): (objectId: string) => number {
  const { THREE } = host
  const box = new THREE.Box3()
  return (objectId) => {
    const root = host.rootOf(objectId)
    if (!root) return 0
    const stacks = stacksIn(root)
    if (stacks.length === 0) return 0
    const boxes = host.boxesOf(objectId)
    let released = 0
    for (const stack of stacks) {
      box.setFromObject(stack)
      if (box.isEmpty() || isCarriedBy(boxes, { min: [box.min.x, box.min.y, box.min.z], max: [box.max.x, box.max.y, box.max.z] })) continue
      const itemId = host.itemIdOf((stack.userData.contents as { item: string }).item)
      if (!itemId) continue
      const at = box.getCenter(new THREE.Vector3())
      discardObject3D(stack)
      host.spawn(itemId, [at.x, box.min.y, at.z])
      released++
    }
    return released
  }
}
