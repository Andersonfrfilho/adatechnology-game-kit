/**
 * The sweep for places where the player gets stuck (docs/checklist-ajustes.md 10.18). The player is put down on every spot of a grid over a region where a body fits
 * standing and walks from it each of eight ways, jumping in front of what stops it (the climb takes an edge; a ladder is taken by walking into it): where each move
 * ends is another spot, or out of the region. The border of the region (its outer ring of spots) is out: the open floor around a house, the deck around a pool. A spot
 * from which no chain of moves leads out is a stuck spot. The room is the real one, with its physics world.
 */
import type { Vec3 } from '@adatechnology/game-contracts'
import type { QueryFilter } from '@adatechnology/game-physics'
import type { LedgeWorld } from '@adatechnology/game-player'

import type { TestRoom } from '../../src'
import { ledgeWorldOf } from '../../src/ledge-world'

const STEP = 1 / 60
const WAYS = 8
/** Each way is walked from the spot and from beside it (m, across the way): a doorway off the grid's line is taken square, as a person lines up with it. */
const ASIDE = [0, 0.25, -0.25, 0.45, -0.45]
const MOVES = WAYS * ASIDE.length
/** A move walks this long at most; a climb or a ladder taken goes on to its top (up to `CLIMB_SECONDS`). */
const MOVE_SECONDS = 3.5
const CLIMB_SECONDS = 8
/** The body is stopped when it went less than this (m) in `STOPPED_SECONDS`: first it uses what is in front (E: a door, a gate), then it jumps (the climb takes the edge), then the move ends. */
const STOPPED_METRES = 0.05
const STOPPED_SECONDS = 0.25
const JUMP_SECONDS = 0.1
/** What E opened (a door swinging) has this long to get out of the way before the body counts as stopped again. */
const OPEN_SECONDS = 1.2
const SETTLE_FRAMES = 120
const BODY = { radius: 0.3, height: 1.8 }
const SOLID: QueryFilter = { layers: ['static', 'debris', 'prop', 'vehicle', 'vehiclePiece'] }

export type Region = { readonly name: string; readonly minX: number; readonly maxX: number; readonly minZ: number; readonly maxZ: number }
/** A stuck spot, with the spots its moves reach (none of them gets out). */
export type Spot = { readonly region: string; readonly at: Vec3; readonly leadsTo: readonly Vec3[] }
export type Move = 'walk' | 'climb' | 'ladder'
export type SweepResult = {
  readonly region: string
  /** Grid points looked at, and the spots (levels where a body stands) tested. */
  readonly points: number
  readonly spots: number
  readonly stuck: readonly Spot[]
  /** The moves that went somewhere else, by how. */
  readonly by: Record<Move, number>
}

const key = (code: string, down: boolean): void => void window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }))
const count = (room: TestRoom, type: string): number => room.log.entries({ type }).length

/** The levels a body stands on at (x, z), under `ceiling`: each top (of a body or of a drawn piece) with room for the standing body over it. */
function levelsAt(room: TestRoom, physics: LedgeWorld, at: { readonly x: number; readonly z: number }, range: { readonly ceiling: number; readonly floor: number }): number[] {
  const { x, z } = at
  const { ceiling } = range
  const feel = ledgeWorldOf({ physics, world: room.world, renderer: room.renderer })
  const halfHeight = (BODY.height - 2 * BODY.radius) / 2
  const levels: number[] = []
  let from = ceiling
  for (let i = 0; i < 8; i++) {
    const hit = feel.rayFirst([x, from, z], [0, -1, 0], from + 5, SOLID)
    if (!hit) break
    const y = from - hit.distance
    if (y < range.floor) break
    if (feel.overlapShape({ kind: 'capsule', halfHeight, radius: BODY.radius }, [x, y + 0.05 + halfHeight + BODY.radius, z], [0, 0, 0, 1], [], SOLID) === 0) levels.push(y)
    // a lower level has the standing body's room under this one
    from = y - BODY.height
  }
  return levels
}

/** From `from` (or beside it, `ASIDE`) the player walks the way of `move`, opening or jumping at what stops it: where it ends and how it got there. */
export function moveFrom(room: TestRoom, from: Vec3, move: number): { end: Vec3; how: Move } {
  const angle = ((move % WAYS) / WAYS) * Math.PI * 2
  const aside = ASIDE[Math.floor(move / WAYS)] ?? 0
  const at: Vec3 = [from[0] + Math.cos(angle) * aside, from[1], from[2] + Math.sin(angle) * aside]
  // E at a bed or a chair of the move before sat or laid the body down: the player gets up first (an exit with no room stays seated, and the spot stuck)
  if (room.seat) room.stand()
  const eye: Vec3 = [at[0], at[1] + 1.7, at[2]]
  room.look(eye, [at[0] + Math.sin(angle) * 10, eye[1], at[2] - Math.cos(angle) * 10])
  for (let i = 0; i < 4; i++) room.update(STEP, { live: true })
  const before = { climb: count(room, 'ledge_climb'), top: count(room, 'ledge_top'), ladder: count(room, 'ladder_climb'), ladderTop: count(room, 'ladder_top') }
  key('KeyW', true)
  let tries = 0
  let jumpUntil = -1
  let mark: Vec3 = room.playerPosition
  let markAt = 0
  for (let t = 0; t < CLIMB_SECONDS; t += STEP) {
    key('Space', t < jumpUntil)
    room.update(STEP, { live: true })
    const climbing = count(room, 'ledge_climb') - before.climb > count(room, 'ledge_top') - before.top || count(room, 'ladder_climb') - before.ladder > count(room, 'ladder_top') - before.ladderTop
    if (climbing) {
      markAt = t
      continue
    }
    if (t >= MOVE_SECONDS) break
    if (t - markAt < STOPPED_SECONDS) continue
    const now = room.playerPosition
    const stopped = Math.hypot(now[0] - mark[0], now[2] - mark[2]) < STOPPED_METRES
    mark = now
    markAt = t
    if (!stopped) continue
    tries++
    if (tries === 1) {
      key('KeyE', true)
      key('KeyE', false)
      markAt = t + OPEN_SECONDS - STOPPED_SECONDS
    } else if (tries === 2) jumpUntil = t + JUMP_SECONDS
    else break
  }
  key('KeyW', false)
  key('Space', false)
  // until the body is down (a jump at the end of the move is still in the air)
  for (let i = 0, still = 0, last = room.playerPosition[1]; i < SETTLE_FRAMES && still < 10; i++) {
    room.update(STEP, { live: true })
    const y = room.playerPosition[1]
    still = Math.abs(y - last) < 0.002 ? still + 1 : 0
    last = y
  }
  const how: Move = count(room, 'ladder_top') > before.ladderTop ? 'ladder' : count(room, 'ledge_top') > before.top ? 'climb' : 'walk'
  return { end: room.playerPosition, how }
}

/** Every spot of `region` on a `spacing` grid where a body stands (under `ceiling`); stuck are those from which no chain of moves leads out of the region. */
export function sweepRegion(room: TestRoom, physics: LedgeWorld, region: Region, options: { readonly spacing: number; readonly ceiling: number; /** No spot under this height (the soil under the ground). */ readonly floor: number }): SweepResult {
  const { spacing } = options
  const spots: Vec3[] = []
  let points = 0
  for (let x = region.minX; x <= region.maxX + 1e-6; x += spacing)
    for (let z = region.minZ; z <= region.maxZ + 1e-6; z += spacing) {
      points++
      for (const y of levelsAt(room, physics, { x, z }, { ceiling: options.ceiling, floor: options.floor })) spots.push([x, y, z])
    }
  const border = (p: Vec3): boolean => p[0] < region.minX + spacing / 2 || p[0] > region.maxX - spacing / 2 || p[2] < region.minZ + spacing / 2 || p[2] > region.maxZ - spacing / 2
  /** The spot a move ended on (nearest within the grid's reach), -1 for out of the region. */
  const spotOf = (p: Vec3): number => {
    if (border(p)) return -1
    let best = -2
    let bestDistance = spacing
    spots.forEach((s, i) => {
      const d = Math.hypot(s[0] - p[0], s[2] - p[2]) + Math.abs(s[1] - p[1]) * 2
      if (d < bestDistance) {
        best = i
        bestDistance = d
      }
    })
    return best
  }
  const by: Record<Move, number> = { walk: 0, climb: 0, ladder: 0 }
  // out of the region, and every spot with a move to one that gets out: the moves are tried one way at a time, from the border in, and a spot stops being
  // tried once one of its moves gets out (most spots need one or two moves, not eight)
  const free = new Set<number>(spots.map((_, i) => i).filter((i) => border(spots[i] as Vec3)))
  const reached = spots.map(() => new Set<number>())
  const tried = spots.map(() => 0)
  const edgeDistance = (p: Vec3): number => Math.min(p[0] - region.minX, region.maxX - p[0], p[2] - region.minZ, region.maxZ - p[2])
  const order = spots.map((_, i) => i).filter((i) => !free.has(i)).sort((a, b) => edgeDistance(spots[a] as Vec3) - edgeDistance(spots[b] as Vec3))
  const freed = (i: number): boolean => [...(reached[i] as Set<number>)].some((j) => j === -1 || free.has(j))
  for (let grew = true; grew; ) {
    grew = false
    for (const i of order) {
      if (free.has(i)) continue
      while (!freed(i) && (tried[i] as number) < MOVES) {
        const { end, how } = moveFrom(room, spots[i] as Vec3, tried[i] as number)
        tried[i] = (tried[i] as number) + 1
        let j = spotOf(end)
        if (j === i) continue
        // ended where the grid has no spot (beside a piece, up on one): a place of its own, swept as the others
        if (j === -2) {
          j = spots.push(end) - 1
          reached.push(new Set<number>())
          tried.push(0)
          order.push(j)
        }
        reached[i]?.add(j)
        by[how]++
      }
      if (!freed(i)) continue
      free.add(i)
      grew = true
    }
  }
  const stuck = spots.flatMap((at, i) => (free.has(i) ? [] : [{ region: region.name, at, leadsTo: [...(reached[i] as Set<number>)].map((j) => spots[j] as Vec3) }]))
  return { region: region.name, points, spots: spots.length, stuck, by }
}
