// What each stack of an object's containers rests on: the destruction parts right under its slot, measured from the assembled drawing. A host lets the stack go
// (it falls as a loose item) once none of them is whole and still part of the object (`SlotSpec.on`).
import type { ObjectSpec, SlotSpec } from '@adatechnology/game-interactables'

import type { RecordedPrimitive } from './geometry'
import type { BodyPiece } from './pieces'

/** How far (m) under a slot the top of a drawn board may be and still be what its stack rests on: a letter lies 3 mm over the floor of its box. */
export const SLOT_REST_GAP = 0.03
/** Boards whose tops are within this (m) of the highest one under a slot carry the stack together (a shelf drawn as a board and its lining). */
const SAME_LEVEL = 0.002
/** A board must reach this far (m) into a slot's footprint to carry it: one that only meets its edge does not. */
const REACH = 0.002

/** The parts each slot rests on, container by container and slot by slot, in the order of `spec.containers`; `undefined` where nothing drawn is under a slot. */
export type SlotSupports = ReadonlyArray<ReadonlyArray<readonly string[] | undefined>>

interface SlotSupportsParams {
  spec: ObjectSpec
  pieces: readonly BodyPiece[]
  statics: readonly RecordedPrimitive[]
  /** The assembly's id of each part of the spec. */
  partIds: ReadonlyMap<string, string>
}

/** The body pieces whose drawn boards are the highest ones right under the slot, within `SLOT_REST_GAP` of it. */
function boardsUnder(slot: SlotSpec, pieces: readonly BodyPiece[], statics: readonly RecordedPrimitive[]): string[] | undefined {
  const [x, y, z] = slot.pos
  const hx = slot.max[0] / 2
  const hz = slot.max[2] / 2
  const tops: Array<{ id: string; top: number }> = []
  for (const piece of pieces) {
    // a fitting hangs from the pieces it touches and holds nothing up
    if (piece.fitting) continue
    for (const index of piece.indices) {
      const box = statics[index]?.aabb
      if (!box) continue
      if (box[4] > y + SAME_LEVEL || box[4] < y - SLOT_REST_GAP) continue
      if (box[3] < x - hx + REACH || box[0] > x + hx - REACH || box[5] < z - hz + REACH || box[2] > z + hz - REACH) continue
      tops.push({ id: piece.id, top: box[4] })
    }
  }
  if (tops.length === 0) return undefined
  const highest = Math.max(...tops.map((t) => t.top))
  return [...new Set(tops.filter((t) => t.top >= highest - SAME_LEVEL).map((t) => t.id))]
}

/** Whether slot `low` is right under slot `high`: lower down, the room it gives its items reaching `high`'s base (or within `SLOT_REST_GAP` of it), their footprints overlapping. */
function isUnder(low: SlotSpec, high: SlotSpec): boolean {
  if (low === high || low.pos[1] >= high.pos[1] - SAME_LEVEL || low.pos[1] + low.max[1] < high.pos[1] - SLOT_REST_GAP) return false
  const apart = (axis: 0 | 2): boolean => Math.abs(low.pos[axis] - high.pos[axis]) >= (low.max[axis] + high.max[axis]) / 2 - REACH
  return !apart(0) && !apart(2)
}

/**
 * What every slot of the spec rests on: the part it rides on (a drawer, a door shelf), else the boards drawn right under it, else what the slots under it rest on
 * (the second layer of bags in a bin lies on the first, and falls with it when the bottom of the bin goes).
 */
export function slotSupportsOf({ spec, pieces, statics, partIds }: SlotSupportsParams): SlotSupports {
  return (spec.containers ?? []).map((container) => {
    const own = container.slots.map((slot): readonly string[] | undefined => {
      if (slot.part === undefined) return boardsUnder(slot, pieces, statics)
      const rider = partIds.get(slot.part)
      return rider === undefined ? undefined : [rider]
    })
    // a slot on other slots takes what they rest on, lowest layer first
    const order = container.slots.map((_, index) => index).sort((a, b) => (container.slots[a]?.pos[1] ?? 0) - (container.slots[b]?.pos[1] ?? 0))
    for (const index of order) {
      const slot = container.slots[index]
      if (!slot || own[index]) continue
      const below = container.slots.flatMap((low, at) => (isUnder(low, slot) ? (own[at] ?? []) : []))
      if (below.length > 0) own[index] = [...new Set(below)]
    }
    return own
  })
}

/** Writes the supports into the slots of a spec drawn from the same type and seed (`SlotSpec.on`). */
export function markSlotSupports(spec: ObjectSpec, supports: SlotSupports): void {
  ;(spec.containers ?? []).forEach((container, c) =>
    container.slots.forEach((slot, s) => {
      const on = supports[c]?.[s]
      if (on) slot.on = [...on]
    }),
  )
}
