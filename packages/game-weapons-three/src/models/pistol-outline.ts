import type * as THREE_NS from 'three'

import { sharedGeometry } from './geometry-cache'
import type { ModelKit, Parent } from './kit'

type Point = readonly [number, number]
/** A block the fingers and what hits the gun meet in place of a drawn outline, in its mesh's frame. */
export type OutlineSolid = { readonly center: readonly [number, number, number]; readonly half: readonly [number, number, number]; readonly rotation: readonly [number, number, number, number] }

/** A block from corner to corner, `half` across the pistol, turned about its middle by `turn` radians. */
export const outlineSolid = (from: Point, to: Point, half: number, turn = 0, across = 0): OutlineSolid => ({
  center: [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, across], half: [Math.abs(to[0] - from[0]) / 2, Math.abs(to[1] - from[1]) / 2, half], rotation: [0, 0, Math.sin(turn / 2), Math.cos(turn / 2)],
})

export const drawn = (kit: ModelKit, parent: Parent, geometry: THREE_NS.BufferGeometry, material: THREE_NS.Material, solids?: readonly OutlineSolid[]): THREE_NS.Mesh => {
  const mesh = new kit.THREE.Mesh(geometry, material)
  mesh.castShadow = mesh.receiveShadow = true
  if (solids) mesh.userData.solids = solids
  parent.add(mesh)
  return mesh
}

/** Edges flatter than this are rounded over in the light, radians. */
const CREASE = 0.62
const KEY_SCALE = 1e6

/** The normals of an extrusion averaged where its faces meet flatter than `CREASE`: a traced curve reads as a curve and an edge stays an edge. */
const smoothed = (kit: ModelKit, geometry: THREE_NS.BufferGeometry): THREE_NS.BufferGeometry => {
  const position = geometry.getAttribute('position'), normal = geometry.getAttribute('normal')
  const a = new kit.THREE.Vector3(), b = new kit.THREE.Vector3(), c = new kit.THREE.Vector3()
  const faces: THREE_NS.Vector3[] = []
  const meeting = new Map<string, number[]>()
  const keyOf = (i: number): string => `${Math.round(position.getX(i) * KEY_SCALE)},${Math.round(position.getY(i) * KEY_SCALE)},${Math.round(position.getZ(i) * KEY_SCALE)}`
  for (let i = 0; i < position.count; i += 3) {
    a.fromBufferAttribute(position, i)
    b.fromBufferAttribute(position, i + 1).sub(a)
    c.fromBufferAttribute(position, i + 2).sub(a)
    faces.push(new kit.THREE.Vector3().crossVectors(b, c))
    for (let k = i; k < i + 3; k++) meeting.set(keyOf(k), [...(meeting.get(keyOf(k)) ?? []), i / 3])
  }
  const units = faces.map((face) => face.clone().normalize())
  const least = Math.cos(CREASE)
  for (let i = 0; i < position.count; i++) {
    const own = units[Math.floor(i / 3)]!
    a.set(0, 0, 0)
    for (const face of meeting.get(keyOf(i))!) if (units[face]!.dot(own) > least) a.add(faces[face]!)
    a.normalize()
    normal.setXYZ(i, a.x, a.y, a.z)
  }
  return geometry
}

/** The outline through `points`; with `smooth`, a curve between those that turn less than a corner does. */
const CORNER = 0.75
const shapeOf = (kit: ModelKit, points: readonly Point[], smooth: boolean): THREE_NS.Shape => {
  const { THREE } = kit
  const at = points.map(([x, y]) => new THREE.Vector2(x, y))
  if (!smooth) return new THREE.Shape(at)
  const count = at.length
  const turnAt = (i: number): number => {
    const before = at[(i + count - 1) % count]!, here = at[i]!, after = at[(i + 1) % count]!
    const turn = Math.atan2(after.y - here.y, after.x - here.x) - Math.atan2(here.y - before.y, here.x - before.x)
    return Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)))
  }
  const corners = at.map((_, i) => i).filter((i) => turnAt(i) > CORNER)
  const shape = new THREE.Shape()
  const start = corners[0] ?? 0
  shape.moveTo(at[start]!.x, at[start]!.y)
  let run: THREE_NS.Vector2[] = []
  for (let step = 1; step <= count; step++) {
    const i = (start + step) % count
    run.push(at[i]!)
    if (step < count && !corners.includes(i)) continue
    if (run.length === 1) shape.lineTo(run[0]!.x, run[0]!.y)
    else shape.splineThru(run)
    run = []
  }
  return shape
}

/** A side outline (x along the pistol, y up) drawn out `half` to either side of its middle, its long edges rounded by `round`; `smooth` runs a curve through its points but its corners, `hole` is a round one through it. */
export const sideOutline = (kit: ModelKit, key: string, points: readonly Point[], half: number, round: number, options: { readonly smooth?: boolean; readonly hole?: { readonly at: Point; readonly radius: number } } = {}): THREE_NS.BufferGeometry => sharedGeometry(kit, key, () => {
  const { hole } = options
  const shape = shapeOf(kit, points, options.smooth ?? false)
  if (hole) shape.holes.push(new kit.THREE.Path().absarc(hole.at[0], hole.at[1], hole.radius, 0, Math.PI * 2, true) as THREE_NS.Path)
  const depth = (half - round) * 2
  return smoothed(kit, new kit.THREE.ExtrudeGeometry(shape, { depth, curveSegments: hole ? 10 : 2, bevelEnabled: true, bevelThickness: round, bevelSize: round, bevelOffset: -round, bevelSegments: round > 0.002 ? 3 : 1 }).translate(0, 0, -depth / 2))
})

/** A cross-section (z across, y up) drawn out along the barrel from `from` to `to`; `slope` moves its rear end forward with the height over `foot`, metres per metre. */
export const alongBarrel = (kit: ModelKit, key: string, draw: (shape: THREE_NS.Shape) => void, from: number, to: number, slope?: { readonly foot: number; readonly by: number }): THREE_NS.BufferGeometry => sharedGeometry(kit, key, () => {
  const shape = new kit.THREE.Shape()
  draw(shape)
  const geometry = new kit.THREE.ExtrudeGeometry(shape, { depth: to - from, curveSegments: 10, bevelEnabled: false }).rotateY(Math.PI / 2).translate(from, 0, 0)
  if (!slope) return smoothed(kit, geometry)
  const position = geometry.getAttribute('position')
  for (let i = 0; i < position.count; i++) if (position.getX(i) < from + 1e-6) position.setX(i, from + Math.max(0, position.getY(i) - slope.foot) * slope.by)
  return smoothed(kit, geometry)
})
