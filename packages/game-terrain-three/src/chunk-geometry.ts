import type * as THREE_NS from 'three'
import type { Terrain, TerrainChunk } from '@adatechnology/game-terrain'
import { patternIndex } from './surface-material'

type ThreeLib = typeof THREE_NS

/** Metres over which the raw colour of a dug layer darkens: the bottom of a hole gets little light. */
const DEPTH_SHADE = 1.6
const MIN_DEPTH_LIGHT = 0.55
const LOOSE_VISIBLE = 0.004
/** A skin thinner than this (turf, asphalt) is not what comes out of a hole: what is under it is. */
const THIN_SKIN = 0.1
const SKIRT_QUADS = 4
const BROKEN_DEPTH = 0.004
const BROKEN_TONE = 0.62

/** How much deeper than itself a neighbour must be for a vertex to stand on the lip of a cut (the wall falls from it): shallower is a slope, not a wall. */
const WALL_STEP = 0.02

/** The deepest dig among the eight neighbours of a vertex (a corner of a cut is on the lip too). */
function deepestNeighbour(terrain: Terrain, column: number, row: number): number {
  const { dug, stride, columns, rows } = terrain
  let deepest = 0
  for (let r = Math.max(0, row - 1); r <= Math.min(rows, row + 1); r++) for (let c = Math.max(0, column - 1); c <= Math.min(columns, column + 1); c++) deepest = Math.max(deepest, dug[r * stride + c]!)
  return deepest
}

/** The material a profile shows at a depth under its surface (the stratum that depth falls in; the last one below them all). */
function materialAtDepth(terrain: Terrain, profile: Terrain['profileList'][number], depth: number): ReturnType<Terrain['material']> {
  let top = 0
  for (const stratum of profile.strata) {
    top += stratum.thickness
    if (depth < top) return terrain.material(stratum.material)
  }
  return terrain.material(profile.strata[profile.strata.length - 1]!.material)
}

/** What a vertex shows: the colour and pattern of what is exposed or heaped on it, sharp at the edge between materials, and its light and burn, which blend. */
function vertexLook(terrain: Terrain, column: number, row: number, base: [number, number, number], shade: [number, number]): number {
  const index = row * terrain.stride + column
  let material = terrain.vertexMaterial(column, row)
  // the lip of a cut shows the wall that falls from it, never the turf: the lawn stops at the edge, so no grass is drawn down the wall
  const wall = deepestNeighbour(terrain, column, row)
  const isLip = wall > terrain.dug[index]! + WALL_STEP
  if (isLip) material = materialAtDepth(terrain, terrain.profileList[terrain.profileIndex[index]!]!, wall)
  if (terrain.loose[index]! > LOOSE_VISIBLE) {
    const profile = terrain.profileList[terrain.profileIndex[index]!]!
    const first = profile.strata[0]!
    material = terrain.material(first.thickness < THIN_SKIN && profile.strata[1] ? profile.strata[1].material : first.material)
  }
  // dug concrete shows its broken aggregate, not the troweled surface with its joints
  const broken = material.pattern === 'concrete' && terrain.dug[index]! > BROKEN_DEPTH
  const tone = broken ? BROKEN_TONE : 1
  base[0] = material.color[0] * tone
  base[1] = material.color[1] * tone
  base[2] = material.color[2] * tone
  shade[0] = Math.max(MIN_DEPTH_LIGHT, 1 - terrain.dug[index]! / DEPTH_SHADE)
  shade[1] = terrain.scorch[index]!
  const profile = terrain.profileList[terrain.profileIndex[index]!]!
  const untouched = profile.surfacePattern !== undefined && !isLip && terrain.dug[index]! <= BROKEN_DEPTH && terrain.loose[index]! <= LOOSE_VISIBLE
  return patternIndex(broken ? 'soil' : untouched ? profile.surfacePattern : material.pattern)
}

/** How many vertices `buildChunkGeometry` gives the chunk at this step: a geometry of that many can be refilled for it. */
export function chunkVertexCount(terrain: Terrain, chunk: TerrainChunk, step: number): number {
  const lastColumn = Math.min(terrain.columns, chunk.column + chunk.cells)
  const lastRow = Math.min(terrain.rows, chunk.row + chunk.cells)
  return (Math.ceil((lastColumn - chunk.column) / step) + 1) * (Math.ceil((lastRow - chunk.row) / step) + 1)
}

function attributeArray(geometry: THREE_NS.BufferGeometry, name: string): Float32Array {
  return geometry.getAttribute(name).array as Float32Array
}

function refreshAttributes(geometry: THREE_NS.BufferGeometry, names: readonly string[]): void {
  for (const name of names) geometry.getAttribute(name).needsUpdate = true
  geometry.boundingSphere = null
  geometry.boundingBox = null
}

const LOOK_ATTRIBUTES = ['position', 'normal', 'aBase', 'aShade', 'aPattern'] as const

interface ChunkArrays {
  readonly positions: Float32Array
  readonly normals: Float32Array
  readonly bases: Float32Array
  readonly shades: Float32Array
  readonly patterns: Float32Array
}

// written for each vertex and copied into the attribute arrays: kept, so that filling a chunk makes nothing
const vertexBase: [number, number, number] = [0, 0, 0]
const vertexShade: [number, number] = [1, 0]

/** Writes the chunk's vertices into `arrays`, `across` by `down` of them, one every `step` cells. */
function fillChunk(terrain: Terrain, chunk: TerrainChunk, step: number, arrays: ChunkArrays): void {
  const [x0, z0] = terrain.bounds
  const { cellSize, columns, rows } = terrain
  const { positions, normals, bases, shades, patterns } = arrays
  const lastColumn = Math.min(columns, chunk.column + chunk.cells)
  const lastRow = Math.min(rows, chunk.row + chunk.cells)
  const across = Math.ceil((lastColumn - chunk.column) / step) + 1
  const down = Math.ceil((lastRow - chunk.row) / step) + 1
  let at = 0
  for (let j = 0; j < down; j++) {
    const row = Math.min(lastRow, chunk.row + j * step)
    for (let i = 0; i < across; i++) {
      const column = Math.min(lastColumn, chunk.column + i * step)
      positions[at * 3] = x0 + column * cellSize
      positions[at * 3 + 1] = terrain.vertexHeight(column, row)
      positions[at * 3 + 2] = z0 + row * cellSize
      const nx = terrain.vertexHeight(Math.max(0, column - 1), row) - terrain.vertexHeight(Math.min(columns, column + 1), row)
      const ny = 2 * cellSize
      const nz = terrain.vertexHeight(column, Math.max(0, row - 1)) - terrain.vertexHeight(column, Math.min(rows, row + 1))
      const length = Math.sqrt(nx * nx + ny * ny + nz * nz)
      normals[at * 3] = nx / length
      normals[at * 3 + 1] = ny / length
      normals[at * 3 + 2] = nz / length
      patterns[at] = vertexLook(terrain, column, row, vertexBase, vertexShade)
      bases[at * 3] = vertexBase[0]
      bases[at * 3 + 1] = vertexBase[1]
      bases[at * 3 + 2] = vertexBase[2]
      shades[at * 2] = vertexShade[0]
      shades[at * 2 + 1] = vertexShade[1]
      at++
    }
  }
}

/** A new geometry for a chunk of `across` by `down` vertices, its triangles laid, its vertices still to be filled. */
function newChunkGeometry(THREE: ThreeLib, across: number, down: number): THREE_NS.BufferGeometry {
  const count = across * down
  const indices = new Uint32Array((across - 1) * (down - 1) * 6)
  let cursor = 0
  for (let j = 0; j < down - 1; j++) {
    for (let i = 0; i < across - 1; i++) {
      const a = j * across + i
      const b = a + 1
      const c = a + across
      const d = c + 1
      indices[cursor++] = a
      indices[cursor++] = c
      indices[cursor++] = b
      // both triangles end on `b`: a flat attribute takes the last vertex, so the whole quad has one material and the edge between two is a straight line
      indices[cursor++] = c
      indices[cursor++] = d
      indices[cursor++] = b
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3))
  geometry.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(count * 3), 3))
  geometry.setAttribute('aBase', new THREE.BufferAttribute(new Float32Array(count * 3), 3))
  geometry.setAttribute('aShade', new THREE.BufferAttribute(new Float32Array(count * 2), 2))
  geometry.setAttribute('aPattern', new THREE.BufferAttribute(new Float32Array(count), 1))
  geometry.setIndex(new THREE.BufferAttribute(indices, 1))
  return geometry
}

/**
 * The chunk as a grid with one vertex every `step` cells; the normals come from the height field, so that neighbouring chunks meet without a seam. Given a `reuse` geometry
 * with the right vertex count (`chunkVertexCount`) it writes into that one's buffers instead of making new ones, so a crater costs no GPU allocation.
 */
export function buildChunkGeometry(THREE: ThreeLib, terrain: Terrain, chunk: TerrainChunk, step: number, reuse?: THREE_NS.BufferGeometry): THREE_NS.BufferGeometry {
  const lastColumn = Math.min(terrain.columns, chunk.column + chunk.cells)
  const lastRow = Math.min(terrain.rows, chunk.row + chunk.cells)
  const across = Math.ceil((lastColumn - chunk.column) / step) + 1
  const down = Math.ceil((lastRow - chunk.row) / step) + 1
  const reused = reuse !== undefined && reuse.getAttribute('position').count === across * down
  const geometry = reused ? reuse : newChunkGeometry(THREE, across, down)
  fillChunk(terrain, chunk, step, {
    positions: attributeArray(geometry, 'position'),
    normals: attributeArray(geometry, 'normal'),
    bases: attributeArray(geometry, 'aBase'),
    shades: attributeArray(geometry, 'aShade'),
    patterns: attributeArray(geometry, 'aPattern'),
  })
  if (reused) refreshAttributes(geometry, LOOK_ATTRIBUTES)
  return geometry
}

/**
 * Every chunk nothing touched, as one flat quad each in one geometry: the whole floor of an arena is a single draw call until someone digs it. Around them, out to `skirt` metres, the
 * ground goes on as the same surface: what is thrown past the edge lands on something, not on the sky.
 */
export function buildPristineGeometry(THREE: ThreeLib, terrain: Terrain, chunks: readonly TerrainChunk[], skirt: number, reuse?: THREE_NS.BufferGeometry): THREE_NS.BufferGeometry {
  const [x0, z0] = terrain.bounds
  const { cellSize, columns, rows } = terrain
  const [, , x1, z1] = terrain.bounds
  const quads = chunks.length + SKIRT_QUADS
  // room for every chunk, so the same buffers serve however many are still untouched
  const capacity = terrain.chunksX * terrain.chunksZ + SKIRT_QUADS
  const target = reuse && reuse.getAttribute('position').count === capacity * 4 ? reuse : undefined
  const positions = target ? attributeArray(target, 'position') : new Float32Array(capacity * 12)
  const normals = target ? attributeArray(target, 'normal') : new Float32Array(capacity * 12)
  const bases = target ? attributeArray(target, 'aBase') : new Float32Array(capacity * 12)
  const shades = target ? attributeArray(target, 'aShade') : new Float32Array(capacity * 8)
  const patterns = target ? attributeArray(target, 'aPattern') : new Float32Array(capacity * 4)
  const indices = target ? (target.getIndex()!.array as Uint32Array) : new Uint32Array(capacity * 6)
  const base: [number, number, number] = [0, 0, 0]
  const shade: [number, number] = [1, 0]
  chunks.forEach((chunk, n) => {
    const lastColumn = Math.min(columns, chunk.column + chunk.cells)
    const lastRow = Math.min(rows, chunk.row + chunk.cells)
    const corners = [[chunk.column, chunk.row], [lastColumn, chunk.row], [chunk.column, lastRow], [lastColumn, lastRow]] as const
    const pattern = vertexLook(terrain, chunk.column, chunk.row, base, shade)
    corners.forEach(([column, row], corner) => {
      const at = n * 4 + corner
      positions[at * 3] = x0 + column * cellSize
      positions[at * 3 + 1] = terrain.vertexHeight(column, row)
      positions[at * 3 + 2] = z0 + row * cellSize
      normals[at * 3 + 1] = 1
      bases.set(base, at * 3)
      shades.set(shade, at * 2)
      patterns[at] = pattern
    })
    const first = n * 4
    indices.set([first, first + 2, first + 1, first + 2, first + 3, first + 1], n * 6)
  })
  const surface = terrain.material(terrain.profileList.find((profile) => profile.id === terrain.layout().surface)?.strata[0]?.material ?? terrain.profileList[terrain.profileIndex[0]!]!.strata[0]!.material)
  const rects = [
    [x0 - skirt, z0 - skirt, x1 + skirt, z0],
    [x0 - skirt, z1, x1 + skirt, z1 + skirt],
    [x0 - skirt, z0, x0, z1],
    [x1, z0, x1 + skirt, z1],
  ] as const
  rects.forEach(([ax, az, bx, bz], r) => {
    const n = chunks.length + r
    const corners = [[ax, az], [bx, az], [ax, bz], [bx, bz]] as const
    corners.forEach(([x, z], corner) => {
      const at = n * 4 + corner
      positions[at * 3] = x
      positions[at * 3 + 1] = 0
      positions[at * 3 + 2] = z
      normals[at * 3 + 1] = 1
      bases.set(surface.color, at * 3)
      shades[at * 2] = 1
      patterns[at] = patternIndex(surface.pattern)
    })
    const first = n * 4
    indices.set([first, first + 2, first + 1, first + 2, first + 3, first + 1], n * 6)
  })
  const geometry = target ?? new THREE.BufferGeometry()
  if (target) {
    refreshAttributes(target, LOOK_ATTRIBUTES)
    target.getIndex()!.needsUpdate = true
  } else {
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3))
    geometry.setAttribute('aBase', new THREE.BufferAttribute(bases, 3))
    geometry.setAttribute('aShade', new THREE.BufferAttribute(shades, 2))
    geometry.setAttribute('aPattern', new THREE.BufferAttribute(patterns, 1))
    geometry.setIndex(new THREE.BufferAttribute(indices, 1))
  }
  geometry.setDrawRange(0, quads * 6)
  return geometry
}
