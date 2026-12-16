/**
 * A leaf's shell as ready geometry, made off the main thread (CLAUDE.md §14, `vehicles.door-tear`): the fold and the inner panel of `doorShell` with what a
 * `BufferGeometry` of them holds (normals as `computeVertexNormals` leaves them on a geometry without an index, the bounds `computeBoundingBox` and
 * `computeBoundingSphere` leave), so the main thread only hangs arrays. The arithmetic is three.js's, step for step: the same bytes as building the geometry there.
 */
import { positionBounds } from '../impact-dent'
import { doorShell } from './door-shell'
import type { DoorShellEdges } from './door-shell'

/** One mesh of the shell: its corners, normals and bounds (`positionBounds`: the box, then the sphere's centre and radius), and whether it is the inner panel (in the door card's material) or the fold (in the paint). */
export type ShellMeshData = { readonly inner: boolean; readonly positions: Float32Array; readonly normals: Float32Array; readonly bounds: Float64Array }

/** The shell of a leaf as it was made, and what it was made for: a main thread whose own `outward` or `flat` differ makes the shell itself. */
export type BuiltShell = {
  readonly side: number
  readonly outward: readonly [number, number, number] | null
  readonly flat: number | null
  /** The fold, then the inner panel, each only when it has corners. */
  readonly meshes: readonly ShellMeshData[]
}

/** `BufferGeometry.computeVertexNormals` on a geometry without an index: the normal of each triangle on its three corners, then normalised. */
export function flatNormals(positions: Float32Array): Float32Array {
  const normals = new Float32Array(positions.length)
  for (let i = 0; i < positions.length; i += 9) {
    const abx = positions[i]! - positions[i + 3]!
    const aby = positions[i + 1]! - positions[i + 4]!
    const abz = positions[i + 2]! - positions[i + 5]!
    const cbx = positions[i + 6]! - positions[i + 3]!
    const cby = positions[i + 7]! - positions[i + 4]!
    const cbz = positions[i + 8]! - positions[i + 5]!
    const x = cby * abz - cbz * aby
    const y = cbz * abx - cbx * abz
    const z = cbx * aby - cby * abx
    for (let k = 0; k < 9; k += 3) {
      normals[i + k] = x
      normals[i + k + 1] = y
      normals[i + k + 2] = z
    }
  }
  for (let i = 0; i < normals.length; i += 3) {
    const x = normals[i]!
    const y = normals[i + 1]!
    const z = normals[i + 2]!
    const scale = 1 / (Math.sqrt(x * x + y * y + z * z) || 1)
    normals[i] = x * scale
    normals[i + 1] = y * scale
    normals[i + 2] = z * scale
  }
  return normals
}

/** The shell `closeDoorSkin` builds for these corners and welded edges, as arrays: null when the skin has no corners. */
export function buildShell(positions: ArrayLike<number>, edges: DoorShellEdges, side: number, outward: readonly [number, number, number] | undefined, flat: number | undefined): BuiltShell | null {
  if (!positions.length) return null
  const shell = doorShell({ positions, side, ...(outward ? { outward } : {}), ...(flat !== undefined ? { flat } : {}) }, edges)
  const meshes: ShellMeshData[] = []
  for (const [array, inner] of [[shell.flange, false], [shell.inner, true]] as const) {
    if (!array.length) continue
    const bounds = new Float64Array(10)
    positionBounds(array, array.length / 3, bounds)
    meshes.push({ inner, positions: array, normals: flatNormals(array), bounds })
  }
  return { side, outward: outward ?? null, flat: flat ?? null, meshes }
}

/** The buffers of a shell to hand back to the main thread by transfer. */
export function shellBuffers(shell: BuiltShell | null): ArrayBuffer[] {
  return shell ? shell.meshes.flatMap((m) => [m.positions.buffer as ArrayBuffer, m.normals.buffer as ArrayBuffer, m.bounds.buffer as ArrayBuffer]) : []
}
