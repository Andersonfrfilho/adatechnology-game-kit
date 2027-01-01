import type { ModuleArea, Vec3 } from '@adatechnology/game-contracts'

import type { SpawnedObject, TestRoomItem } from './types'

/** A top a laid holder lends to what goes on it (the room's `restingTops`). */
export interface RestingTop {
  readonly objectId: string
  readonly minX: number
  readonly maxX: number
  readonly minZ: number
  readonly maxZ: number
  readonly top: number
}

/** What laying an area needs of the room. */
export interface AreaHost {
  readonly known: (itemId: string) => boolean
  /** An item the area places that this room did not load: left out, and said. */
  readonly skipped: (itemId: string) => void
  readonly spawnPiece: (itemId: string, at: { readonly position: Vec3; readonly rotationY: number; readonly fixed: boolean }) => SpawnedObject
  readonly addTop: (top: RestingTop) => void
  /** Puts the piece of `objectId` to sleep (an area item laid `asleep`). */
  readonly sleep: (objectId: string) => void
  readonly look: (eye: Vec3, target: Vec3) => void
  /** Puts the player there, seeing from the eyes of their body. */
  readonly stand: (eye: Vec3, target: Vec3) => void
}

/**
 * Lays a module's area, one item a step: it yields the id of each item before building it (the build of a vehicle holds the thread for a second or more, and a
 * fleet of ten for tens of seconds in one go), so `openAreaAsync` lets the page paint, and a test's runner read its replies, between two. Things that hold others
 * go first, so what goes on them finds their top.
 */
export function* layAreaSteps(layout: ModuleArea, host: AreaHost): Generator<string, SpawnedObject[]> {
  // an area may place items of other modules (a kitchen of the household module around a cylinder): the ones this room did not load are left out and said
  const known = layout.placements.filter((p) => {
    if (host.known(p.item)) return true
    host.skipped(p.item)
    return false
  })
  const placed: Array<{ so: SpawnedObject; asleep: boolean }> = []
  for (const p of [...known.filter((one) => one.surface), ...known.filter((one) => !one.surface)]) {
    yield p.item
    const so = host.spawnPiece(p.item, { position: p.position, rotationY: p.rotationY ?? 0, fixed: p.fixed === true })
    if (p.surface) {
      const [hx, hz] = p.surface.halfSize
      host.addTop({ objectId: so.objectId, minX: p.position[0] - hx, maxX: p.position[0] + hx, minZ: p.position[2] - hz, maxZ: p.position[2] + hz, top: p.surface.height })
    }
    placed.push({ so, asleep: p.asleep === true })
  }
  for (const { so, asleep } of placed) if (asleep) host.sleep(so.objectId)
  if (layout.view) (layout.view.stands ? host.stand : host.look)(layout.view.eye, layout.view.target)
  return placed.map(({ so }) => so)
}

/** Lays the items of a catalogue group with no area of its own in rows, one a step: small things in front, fixed big ones behind. */
export function* layRowsSteps(items: readonly TestRoomItem[], spawn: (itemId: string, position: Vec3) => SpawnedObject): Generator<string, SpawnedObject[]> {
  const placed: SpawnedObject[] = []
  for (const [list, gap, z] of [[items.filter((item) => item.movable !== false), 1.6, 1.5], [items.filter((item) => item.movable === false), 4.5, -4]] as const) {
    for (const [index, item] of list.entries()) {
      yield item.id
      placed.push(spawn(item.id, [(index - (list.length - 1) / 2) * gap, 0, z]))
    }
  }
  return placed
}
