import type * as THREE_NS from 'three'
import type { Terrain, TerrainChunk, TerrainProfile } from '@adatechnology/game-terrain'

type ThreeLib = typeof THREE_NS

const BAR_RADIUS = 0.006
const EXPOSED_MARGIN = 0.002
/** Metres a bar hangs just before it gives way. */
const MAX_SAG = 0.07

/** Bars a fresh geometry has room for at least, so that a chunk whose bars grow a little keeps its buffers. */
const MIN_BAR_CAPACITY = 32

function barCapacity(count: number): number {
  let capacity = MIN_BAR_CAPACITY
  while (capacity < count) capacity *= 2
  return capacity
}

/** The six faces of a bar's box: the corners (indices into [minX, minY, minZ, maxX, maxY, maxZ]) and the normal. */
const FACES: readonly (readonly [readonly number[], readonly [number, number, number]])[] = [
  [[0, 4, 2, 0, 4, 5, 3, 4, 5, 3, 4, 2], [0, 1, 0]],
  [[0, 1, 5, 0, 1, 2, 3, 1, 2, 3, 1, 5], [0, -1, 0]],
  [[0, 1, 5, 3, 1, 5, 3, 4, 5, 0, 4, 5], [0, 0, 1]],
  [[3, 1, 2, 0, 1, 2, 0, 4, 2, 3, 4, 2], [0, 0, -1]],
  [[3, 1, 5, 3, 1, 2, 3, 4, 2, 3, 4, 5], [1, 0, 0]],
  [[0, 1, 2, 0, 1, 5, 0, 4, 5, 0, 4, 2], [-1, 0, 0]],
]
const BOX = 6

/** Where a profile's bars lie: the cover depth and spacing of its reinforced stratum (NaN: none) and the depth its strata end at. Fixed per profile, so read once. */
interface ProfileBars {
  readonly depth: number
  readonly spacing: number
  readonly limit: number
}
const barsByProfile = new WeakMap<TerrainProfile, ProfileBars>()
const barsOf = (profile: TerrainProfile): ProfileBars => {
  const known = barsByProfile.get(profile)
  if (known) return known
  let top = 0
  let depth = Number.NaN
  let spacing = Number.NaN
  for (const stratum of profile.strata) {
    if (stratum.reinforcement && Number.isNaN(depth)) {
      depth = top + stratum.reinforcement.cover
      spacing = stratum.reinforcement.spacing
    }
    top += stratum.thickness
  }
  const bars = { depth, spacing, limit: top }
  barsByProfile.set(profile, bars)
  return bars
}

// the boxes of one build, kept between builds: a chunk redrawn every frame (ground burning) writes into the same array
const boxes: number[] = []

/**
 * The bars of a reinforced layer where the digging passed their cover: a mesh of the chunk, or null when none is showing. A `reuse` geometry with room for them is written into
 * (and only its draw range changes) instead of making new buffers.
 */
export function buildRebarGeometry(THREE: ThreeLib, terrain: Terrain, chunk: TerrainChunk, reuse?: THREE_NS.BufferGeometry): THREE_NS.BufferGeometry | null {
  const [x0, z0] = terrain.bounds
  const { cellSize, columns, rows, stride } = terrain
  const lastColumn = Math.min(columns, chunk.column + chunk.cells)
  const lastRow = Math.min(rows, chunk.row + chunk.cells)
  boxes.length = 0
  // past the bottom of its strata the slab has opened: the bars are gone there and stay bent around the hole
  const showing = (index: number, depth: number): boolean => {
    const dug = terrain.dug[index]!
    return dug > depth + EXPOSED_MARGIN && dug <= barsOf(terrain.profileList[terrain.profileIndex[index]!]!).limit + EXPOSED_MARGIN
  }
  const onBar = (coordinate: number, spacing: number): boolean => Math.floor(coordinate / spacing) !== Math.floor((coordinate + cellSize) / spacing)
  const addBox = (ax: number, az: number, bx: number, bz: number, y: number): void => {
    boxes.push(Math.min(ax, bx) - BAR_RADIUS, y - BAR_RADIUS, Math.min(az, bz) - BAR_RADIUS, Math.max(ax, bx) + BAR_RADIUS, y + BAR_RADIUS, Math.max(az, bz) + BAR_RADIUS)
  }
  for (let row = chunk.row; row <= lastRow; row++) {
    for (let column = chunk.column; column <= lastColumn; column++) {
      const index = row * stride + column
      const { depth, spacing } = barsOf(terrain.profileList[terrain.profileIndex[index]!]!)
      if (Number.isNaN(depth) || !showing(index, depth)) continue
      const x = x0 + column * cellSize
      const z = z0 + row * cellSize
      const y = -depth - BAR_RADIUS - Math.min(1, terrain.barBend[index]!) * MAX_SAG
      if (onBar(z, spacing) && column < lastColumn && showing(index + 1, depth)) addBox(x, z, x + cellSize, z, y)
      if (onBar(x, spacing) && row < lastRow && showing(index + stride, depth)) addBox(x, z, x, z + cellSize, y)
    }
  }
  if (boxes.length === 0) return null
  const count = boxes.length / BOX
  const target = reuse && reuse.getAttribute('position').count >= count * 24 ? reuse : undefined
  const capacity = target ? target.getAttribute('position').count / 24 : barCapacity(count)
  const positions = target ? (target.getAttribute('position').array as Float32Array) : new Float32Array(capacity * 24 * 3)
  const normals = target ? (target.getAttribute('normal').array as Float32Array) : new Float32Array(capacity * 24 * 3)
  const indices = target ? (target.getIndex()!.array as Uint32Array) : new Uint32Array(capacity * 36)
  let vertex = 0
  let cursor = 0
  for (let n = 0; n < count; n++) {
    const at = n * BOX
    for (const [corners, normal] of FACES) {
      const first = vertex
      for (let c = 0; c < 4; c++) {
        positions[vertex * 3] = boxes[at + corners[c * 3]!]!
        positions[vertex * 3 + 1] = boxes[at + corners[c * 3 + 1]!]!
        positions[vertex * 3 + 2] = boxes[at + corners[c * 3 + 2]!]!
        normals[vertex * 3] = normal[0]
        normals[vertex * 3 + 1] = normal[1]
        normals[vertex * 3 + 2] = normal[2]
        vertex++
      }
      indices[cursor] = first
      indices[cursor + 1] = first + 1
      indices[cursor + 2] = first + 2
      indices[cursor + 3] = first
      indices[cursor + 4] = first + 2
      indices[cursor + 5] = first + 3
      cursor += 6
    }
  }
  if (target) {
    target.getAttribute('position').needsUpdate = true
    target.getAttribute('normal').needsUpdate = true
    target.getIndex()!.needsUpdate = true
    target.boundingSphere = null
    target.boundingBox = null
    target.setDrawRange(0, count * 36)
    return target
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3))
  geometry.setIndex(new THREE.BufferAttribute(indices, 1))
  geometry.setDrawRange(0, count * 36)
  return geometry
}
