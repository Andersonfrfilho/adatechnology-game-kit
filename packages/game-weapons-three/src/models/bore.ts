import type * as THREE_NS from 'three'

/** The name of a mesh that lines a hole: named, so it is never joined with another (the join keeps no colours). */
export const BORE_NAME = 'bore'
/** The colour of a hole's wall at its mouth and at its bottom: no shadow map resolves a hole this narrow, so the dark it gathers is painted into it. */
const WALL = { mouth: 0x45484b, deep: 0x040404 } as const

type BoreLiner = { readonly radius: number; readonly depth: number; readonly segments: number }

/** Colours a geometry vertex by vertex. */
export const painted = <TGeometry extends THREE_NS.BufferGeometry>(THREE: typeof THREE_NS, geometry: TGeometry, colorAt: (vertex: number) => THREE_NS.Color): TGeometry => {
  const count = geometry.getAttribute('position').count
  const colors = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) colorAt(i).toArray(colors, i * 3)
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  return geometry
}

/** Positions, normals and colours of the pieces in one geometry. */
export const joinPainted = (THREE: typeof THREE_NS, pieces: readonly THREE_NS.BufferGeometry[]): THREE_NS.BufferGeometry => {
  const flat = pieces.map((piece) => (piece.index ? piece.toNonIndexed() : piece))
  const merged = new THREE.BufferGeometry()
  for (const name of ['position', 'normal', 'color'] as const) {
    const arrays = flat.map((piece) => piece.getAttribute(name).array as Float32Array)
    const values = new Float32Array(arrays.reduce((sum, array) => sum + array.length, 0))
    let at = 0
    for (const array of arrays) {
      values.set(array, at)
      at += array.length
    }
    merged.setAttribute(name, new THREE.BufferAttribute(values, 3))
  }
  return merged
}

/** The wall and the bottom of a blind hole of `radius` that goes `depth` in along -x from its mouth at x = 0, seen from inside, dark toward the bottom (`M.bore`). */
export const boreLiner = (THREE: typeof THREE_NS, { radius, depth, segments }: BoreLiner): THREE_NS.BufferGeometry => {
  const wall = new THREE.LatheGeometry([new THREE.Vector2(radius, 0), new THREE.Vector2(radius, -depth)], segments).rotateZ(-Math.PI / 2)
  const bottom = new THREE.CircleGeometry(radius, segments).rotateY(Math.PI / 2).translate(-depth, 0, 0)
  const mouth = new THREE.Color(WALL.mouth), deep = new THREE.Color(WALL.deep)
  const position = wall.getAttribute('position')
  return joinPainted(THREE, [painted(THREE, wall, (i) => (position.getX(i) > -depth / 2 ? mouth : deep)), painted(THREE, bottom, () => deep)])
}

/** An extrusion along x without the walls of the holes of `radius` round `centres` (y, z), for a liner to draw them, and without the end at `buried`, against another piece. */
export const withoutHoleWalls = (THREE: typeof THREE_NS, geometry: THREE_NS.BufferGeometry, centres: readonly (readonly [number, number])[], radius: number, buried?: number): THREE_NS.BufferGeometry => {
  const position = geometry.getAttribute('position'), normal = geometry.getAttribute('normal')
  const kept: number[] = []
  for (let i = 0; i < position.count; i += 3) {
    const face = [i, i + 1, i + 2]
    const isWall = face.every((v) => Math.abs(normal.getX(v)) < 0.5) && centres.some(([y, z]) => face.every((v) => Math.hypot(position.getY(v) - y, position.getZ(v) - z) < radius + 1e-5))
    const isBuried = buried !== undefined && face.every((v) => Math.abs(position.getX(v) - buried) < 1e-6)
    if (!isWall && !isBuried) kept.push(...face)
  }
  const out = new THREE.BufferGeometry()
  for (const name of ['position', 'normal', 'uv'] as const) {
    const { array, itemSize } = geometry.getAttribute(name)
    out.setAttribute(name, new THREE.BufferAttribute(Float32Array.from(kept.flatMap((v) => Array.from({ length: itemSize }, (_, c) => array[v * itemSize + c]!))), itemSize))
  }
  return out
}
