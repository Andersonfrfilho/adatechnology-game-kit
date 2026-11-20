import type { DestructionEvent } from '@adatechnology/game-destruction'

import { isStructuralEvent } from './event-class'
import { DECAL_LIFT_MAX, DECAL_SNAP } from './visual'

/** How far past the box of a unit that came out of a wall its marks are wiped (m): the ragged edge of plaster around it. */
export const CHIP_DECAL_EDGE = 0.05

type Groups = readonly (readonly string[])[]
type Point = readonly number[]

const BOX_STRIDE = 10
/** A mark is drawn on the face under the event's point, so it can lie this far (m) from the point the event carries; `clearDecals` wipes by where it was drawn. */
const DECAL_REACH = DECAL_SNAP + DECAL_LIFT_MAX

/** The part a visual event is about, when it has one. */
function partOf(event: DestructionEvent): string | undefined {
  return 'part' in event && typeof event.part === 'string' ? event.part : undefined
}

/**
 * What the structural events of a batch (or the loose groups about to split) take from the parts of an object, so a visual event is applied before them only when its mark
 * could be lost or moved. A part is touched when an event names it, when it is in a group that comes off (`fracture`, `detach`, `collapse` split every loose group the
 * world holds: the parts then belong to another object), or when its decals lie in the box a `chip` wipes (by region of the world, over every part of the object). `settle`,
 * `subside` and `destroyed` move or end the whole object. Reused between batches: nothing is allocated per event.
 */
export class TouchedParts {
  private readonly parts = new Map<string, Set<string>>()
  private readonly wholeObjects = new Set<string>()
  private readonly spare: Array<Set<string>> = []
  private readonly chipObjects: string[] = []
  private readonly chipObjectSet = new Set<string>()
  private readonly groupsSeen = new Set<Groups>()
  private readonly chipBoxes: number[] = []

  clear(): void {
    for (const set of this.parts.values()) {
      set.clear()
      this.spare.push(set)
    }
    this.parts.clear()
    this.wholeObjects.clear()
    this.chipObjects.length = 0
    this.chipObjectSet.clear()
    this.groupsSeen.clear()
    this.chipBoxes.length = 0
  }

  addPart(objectId: string, partId: string): void {
    let set = this.parts.get(objectId)
    if (!set) {
      set = this.spare.pop() ?? new Set<string>()
      this.parts.set(objectId, set)
    }
    set.add(partId)
  }

  /** The parts of every group but the first: the loose ones, which a split moves to objects of their own. */
  addLooseGroups(objectId: string, groups: Groups | undefined): void {
    // once per list per batch: a collapse of hundreds of fractures names the same loose group in each
    if (!groups || this.groupsSeen.has(groups)) return
    this.groupsSeen.add(groups)
    for (let i = 1; i < groups.length; i++) for (const partId of groups[i]!) this.addPart(objectId, partId)
  }

  /** Records what a structural event takes; `groups` is the object's groups in the world now, for the events that split them. */
  note(event: DestructionEvent, groups: Groups | undefined): void {
    const objectId = event.object
    switch (event.type) {
      case 'fracture':
        this.addPart(objectId, event.part)
        this.addLooseGroups(objectId, groups)
        return
      case 'detach':
        // the joint's two parts and the groups it left, when the source of the event gives them (a bare `detach` still splits the groups the world holds)
        if (Array.isArray(event.parts)) for (const partId of event.parts) this.addPart(objectId, partId)
        this.addLooseGroups(objectId, groups)
        this.addLooseGroups(objectId, Array.isArray(event.groups) ? event.groups : undefined)
        return
      case 'collapse':
        if (Array.isArray(event.parts)) for (const partId of event.parts) this.addPart(objectId, partId)
        this.addLooseGroups(objectId, groups)
        return
      case 'chip':
        this.addPart(objectId, event.part)
        this.addChip(event)
        return
      case 'settle':
      case 'subside':
      case 'destroyed':
        this.wholeObjects.add(objectId)
        return
      case 'explode':
        return
      default: {
        const partId = partOf(event)
        if (partId !== undefined) this.addPart(objectId, partId)
      }
    }
  }

  /** True when applying `event` (visual) after the structural events recorded could lose or misplace its mark. */
  touches(event: DestructionEvent): boolean {
    const objectId = event.object
    if (this.wholeObjects.has(objectId)) return true
    const set = this.parts.get(objectId)
    if (set) {
      const partId = partOf(event)
      if (partId === undefined || set.has(partId)) return true
    }
    return this.chipObjectSet.has(objectId) && this.isInsideChip(event)
  }

  /** True when something is recorded for the object: a part, the whole object or a chip box. */
  records(objectId: string): boolean {
    return this.parts.has(objectId) || this.wholeObjects.has(objectId) || this.chipObjectSet.has(objectId)
  }

  private addChip(event: Extract<DestructionEvent, { type: 'chip' }>): void {
    this.chipObjects.push(event.object)
    this.chipObjectSet.add(event.object)
    const { center, size, rotation } = event
    this.chipBoxes.push(
      center[0], center[1], center[2],
      size[0] / 2 + CHIP_DECAL_EDGE + DECAL_REACH, size[1] / 2 + CHIP_DECAL_EDGE + DECAL_REACH, size[2] / 2 + CHIP_DECAL_EDGE + DECAL_REACH,
      rotation[0], rotation[1], rotation[2], rotation[3],
    )
  }

  /** A decal of this event would land in a box a chip of the object wipes. Only the events that mark or spray at a point are asked. */
  private isInsideChip(event: DestructionEvent): boolean {
    switch (event.type) {
      case 'hole':
        return this.isPointInsideChip(event.object, event.worldPoint) || (event.exitPoint !== undefined && this.isPointInsideChip(event.object, event.exitPoint))
      case 'crack':
        return this.isPointInsideChip(event.object, event.worldPoint)
      case 'ricochet':
      case 'debris':
        return this.isPointInsideChip(event.object, event.point)
      default:
        return false
    }
  }

  private isPointInsideChip(objectId: string, point: Point): boolean {
    const boxes = this.chipBoxes
    for (let i = 0; i < this.chipObjects.length; i++) {
      if (this.chipObjects[i] !== objectId) continue
      const at = i * BOX_STRIDE
      // the point in the box's own axes: the offset turned by the inverse of the box's rotation
      const x = point[0]! - boxes[at]!
      const y = point[1]! - boxes[at + 1]!
      const z = point[2]! - boxes[at + 2]!
      const qx = -boxes[at + 6]!
      const qy = -boxes[at + 7]!
      const qz = -boxes[at + 8]!
      const qw = boxes[at + 9]!
      const tx = 2 * (qy * z - qz * y)
      const ty = 2 * (qz * x - qx * z)
      const tz = 2 * (qx * y - qy * x)
      const lx = x + qw * tx + (qy * tz - qz * ty)
      const ly = y + qw * ty + (qz * tx - qx * tz)
      const lz = z + qw * tz + (qx * ty - qy * tx)
      if (Math.abs(lx) <= boxes[at + 3]! && Math.abs(ly) <= boxes[at + 4]! && Math.abs(lz) <= boxes[at + 5]!) return true
    }
    return false
  }
}

/** The structural event types whose apply splits the loose groups of the world: the groups of the object are read for them. */
export function splitsGroups(event: DestructionEvent): boolean {
  return isStructuralEvent(event) && (event.type === 'fracture' || event.type === 'detach' || event.type === 'collapse')
}
