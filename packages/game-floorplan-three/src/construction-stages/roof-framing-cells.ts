import type * as THREE_NS from 'three'

import type { RoofRect, Three } from '../kernel-types.js'
import { BoxBatch } from './box-batch.js'
import type { StageBox } from './box-batch.js'

type Corner = readonly [number, number, number]

/** What the roof's timber is laid into: one batch, or the batches of the stretches of the roof it is cut into (`RoofFramingCells`). */
export interface TimberSink {
  add(box: StageBox, openBottom?: boolean): void
  addHexahedron(corners: readonly Corner[]): void
  /** Metres a timber is cut into lengths of, so each length lies in one stretch; undefined: laid whole. */
  readonly segment?: number
}

/** A stretch of the roof's timber (rafters, battens, purlins, posts over a square of the plan): one piece of wood that breaks where it is hit. */
export interface RoofFramingCell {
  /** `roof_framing:<i>:<j>`, the cell of the plan's grid it covers. */
  readonly id: string
  readonly group: THREE_NS.Group
  /** The stretch toward the nearest wall that holds it up; undefined when it lies over a wall (it rests on the wall's plate). */
  readonly holder?: string
}

/** Width of a stretch of the roof's timber, metres: a few rafters and battens, so a blast takes the timber round the hit and not the whole roof. */
export const ROOF_FRAMING_CELL = 2

/** How near (m) a stretch's middle is to a wall for the stretch to rest on it: within the stretch it lies over the wall's plate. */
const ON_WALL = ROOF_FRAMING_CELL * 0.6

const keyOf = (i: number, j: number): string => `roof_framing:${i}:${j}`

/** The roof's timber cut by the squares of a grid of the plan: every box goes to the square its middle lies in. */
export class RoofFramingCells implements TimberSink {
  readonly segment = ROOF_FRAMING_CELL / 2
  private readonly batches = new Map<string, { readonly i: number; readonly j: number; readonly batch: BoxBatch }>()

  private batchAt(x: number, z: number): BoxBatch {
    const i = Math.floor(x / ROOF_FRAMING_CELL), j = Math.floor(z / ROOF_FRAMING_CELL), key = keyOf(i, j)
    let cell = this.batches.get(key)
    if (!cell) this.batches.set(key, (cell = { i, j, batch: new BoxBatch() }))
    return cell.batch
  }

  add(box: StageBox, openBottom = false): void {
    this.batchAt((box[0] + box[3]) / 2, (box[2] + box[5]) / 2).add(box, openBottom)
  }

  addHexahedron(corners: readonly Corner[]): void {
    const x = corners.reduce((sum, c) => sum + c[0], 0) / corners.length, z = corners.reduce((sum, c) => sum + c[2], 0) / corners.length
    this.batchAt(x, z).addHexahedron(corners)
  }

  /** One group per stretch, each held by the stretch next to it toward the nearest wall of its roof rectangle (or by the wall). */
  cells(THREE: Three, material: THREE_NS.Material, rects: readonly RoofRect[]): RoofFramingCell[] {
    const out: RoofFramingCell[] = []
    for (const [id, { i, j, batch }] of [...this.batches].sort(([a], [b]) => (a < b ? -1 : 1))) {
      const mesh = batch.mesh(THREE, material, id)
      if (!mesh) continue
      const group = new THREE.Group()
      group.name = id
      group.add(mesh)
      const holder = this.holderOf(i, j, rects)
      out.push(holder ? { id, group, holder } : { id, group })
    }
    return out
  }

  /** The stretch one step toward the nearest wall of the rectangle the stretch lies in; none when it lies over the wall or nothing was laid there. */
  private holderOf(i: number, j: number, rects: readonly RoofRect[]): string | undefined {
    const x = (i + 0.5) * ROOF_FRAMING_CELL, z = (j + 0.5) * ROOF_FRAMING_CELL
    const rect = rects.find((r) => !r.slab && x >= r.r[0] && x <= r.r[2] && z >= r.r[1] && z <= r.r[3])
    if (!rect) return undefined
    const [X0, Z0, X1, Z1] = rect.r
    const toWall = [[x - X0, -1, 0], [X1 - x, 1, 0], [z - Z0, 0, -1], [Z1 - z, 0, 1]] as const
    const [distance, di, dj] = toWall.reduce((best, side) => (side[0] < best[0] ? side : best))
    if (distance <= ON_WALL) return undefined
    const key = keyOf(i + di, j + dj)
    return this.batches.has(key) ? key : undefined
  }
}
