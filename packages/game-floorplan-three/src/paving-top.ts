import type { DestructibleSpec } from '@adatechnology/game-contracts'

/** The tag of the protective sidewalk's slabs (`installHouseBaseboard`): the paving laid on the ground at the foot of the walls. */
const PAVING_TAG = 'sidewalk'

/** A top of boards a host lays things on (`SceneryObject.top` of the test room, `FurnitureSpecResult.top`): each board holds what is over it while that part stands. */
export interface PavingTop {
  readonly part: string
  /** Height of the boards' upper face in the space of the spec. */
  readonly y: number
  readonly parts: readonly string[]
}

/**
 * The paving a spec lays on the ground (the sidewalk's slabs at the foot of a wall) as a top of boards: what lands there (a blast's scorch, a puddle, a dropped
 * thing) lies on the slabs, not on the ground under them, and on the ground again where a slab broke. Null when the spec lays none.
 */
export function pavingTopOf(spec: DestructibleSpec): PavingTop | null {
  const slabs = spec.parts.filter((part) => part.tags?.includes(PAVING_TAG) === true && part.shape.kind === 'box')
  const first = slabs[0]
  if (!first) return null
  const y = Math.max(...slabs.map((part) => part.position[1] + (part.shape.kind === 'box' ? part.shape.size[1] / 2 : 0)))
  return { part: first.id, y, parts: slabs.map((part) => part.id) }
}
