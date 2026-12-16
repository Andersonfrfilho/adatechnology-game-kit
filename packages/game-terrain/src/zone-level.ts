import type { GroundZone } from '@adatechnology/game-contracts'

import type { HeightGrid } from './ground-loss'

/**
 * Sets the ground of a zone `level` metres over the untouched surface `natural` (`GroundZone.levelTo` at the far end of its `along` axis, falling linearly between), writing
 * into `surface`: every vertex over the rectangle (the cell it starts in to the one it ends in, so the whole rectangle is at its level and the slope falls in the cell
 * outside it). Digs and water measure from it.
 */
export function levelZone(grid: HeightGrid, zone: GroundZone, level: number, natural: Float32Array, surface: Float32Array): void {
  const { x0, z0, cellSize, stride, columns, rows } = grid
  const [zx0, zz0, zx1, zz1] = zone.rect
  const cell = (v: number, origin: number, count: number, round: (n: number) => number, eps: number): number => Math.max(0, Math.min(count, round((v - origin) / cellSize + eps)))
  const column0 = cell(zx0, x0, columns, Math.floor, 1e-6)
  const column1 = cell(zx1, x0, columns, Math.ceil, -1e-6)
  const row0 = cell(zz0, z0, rows, Math.floor, 1e-6)
  const row1 = cell(zz1, z0, rows, Math.ceil, -1e-6)
  const alongX = (zone.along ?? (zx1 - zx0 >= zz1 - zz0 ? 'x' : 'z')) === 'x'
  const from = alongX ? zx0 : zz0, length = Math.max(1e-6, alongX ? zx1 - zx0 : zz1 - zz0)
  const far = zone.levelTo ?? level
  for (let row = row0; row <= row1; row++) {
    for (let column = column0; column <= column1; column++) {
      const t = Math.max(0, Math.min(1, ((alongX ? x0 + column * cellSize : z0 + row * cellSize) - from) / length))
      const index = row * stride + column
      surface[index] = natural[index]! + level + (far - level) * t
    }
  }
}

/** Whether a chunk of the terrain is not one flat plain: its vertices differ in ground profile, in what the water took from the surface, or (with `natural`) in a level a zone gave. */
export function chunkIsMixed(grid: HeightGrid, chunkCells: number, chunkX: number, chunkZ: number, arrays: { profileIndex: Uint8Array; surface: Float32Array; base: Float32Array; natural: Float32Array | null }): boolean {
  const { stride, columns, rows } = grid
  const { profileIndex, surface, base, natural } = arrays
  const first = chunkZ * chunkCells * stride + chunkX * chunkCells
  const firstDrop = surface[first]! - base[first]!
  const lastRow = Math.min(rows, (chunkZ + 1) * chunkCells)
  const lastColumn = Math.min(columns, (chunkX + 1) * chunkCells)
  for (let row = chunkZ * chunkCells; row <= lastRow; row++) {
    for (let column = chunkX * chunkCells; column <= lastColumn; column++) {
      const index = row * stride + column
      if (profileIndex[index] !== profileIndex[first] || surface[index]! - base[index]! !== firstDrop || (natural && surface[index] !== natural[index])) return true
    }
  }
  return false
}
