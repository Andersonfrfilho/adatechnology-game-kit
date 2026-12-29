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

/**
 * The height of a spec's paving over the ground at (x, z), for an object laid at `position` and turned `rotationY` about Y: the upper face of the slab there that
 * still `stands`, or 0. What a host hands to its ground marks (`ModuleHost.addPaving`), so a scorch lies on the sidewalk instead of under it.
 */
export function pavingHeightOf(spec: DestructibleSpec, position: readonly [number, number, number], rotationY: number, stands: (partId: string) => boolean): (x: number, z: number) => number {
  const top = pavingTopOf(spec)
  const [cos, sin] = [Math.cos(rotationY), Math.sin(rotationY)]
  const slabs = spec.parts.flatMap((part) => (top?.parts.includes(part.id) === true && part.shape.kind === 'box' ? [{ id: part.id, at: part.position, size: part.shape.size }] : []))
  return (x, z) => {
    const [dx, dz] = [x - position[0], z - position[2]]
    const [localX, localZ] = [dx * cos - dz * sin, dx * sin + dz * cos]
    let height = 0
    for (const { id, at, size } of slabs) {
      if (Math.abs(localX - at[0]) > size[0] / 2 || Math.abs(localZ - at[2]) > size[2] / 2 || !stands(id)) continue
      height = Math.max(height, position[1] + at[1] + size[1] / 2)
    }
    return height
  }
}
