/** The podium a seat over a wheel housing stands on: asked for while the seat is drawn, laid once the whole vehicle is. */
import type { BufferGeometry, Mesh, Object3D } from './three-types'

/** The slab of the podium a seat over a wheel housing stands on, metres: it lies wholly above the housing, so nothing of it goes into the arch. */
/** What a podium reads of a wheel housing it stands over (a `WheelHousing` of the body): the arch's middle along x, its radius and its inner side. */
/** What a podium reads of the vehicle being built (a `BuildContext`): the vehicle drawn so far. */
export type PodiumBuild = { readonly vehicle: Object3D }

export type PodiumHousing = { readonly x: number; readonly r: number; readonly z0: number }

export const PODIUM_SLAB = 0.03
/** Kept between the podium and the inner face of a wheel housing, metres. */
export const HOUSING_GAP = 0.02
/** How far the podium of a seat over a wheel housing reaches ahead of the seat at most, metres: where the feet of who sits on it rest. */
const PODIUM_FEET = 0.45
/** Kept between a podium's feet and what stands in their way (a seat, a step, a fare box), metres. Another podium is met edge to edge. */
const PODIUM_GAP = 0.01
/** A podium's box is shrunk by this before it is tested against what is drawn, metres: resting on the floor or under a seat is touching, not crossing. */
const PODIUM_TOUCH = 0.002
/** The rounding of a podium's edges, metres. */
const PODIUM_EDGE = 0.01
/** The least a piece of a podium keeps along each side, metres: a thinner one is not drawn. */
const LEAST_PIECE = 0.04
/** The feet stand only where a floor is drawn: within this of the podium's foot, metres (a floor panel's thickness either way). */
const FLOOR_REACH = 0.02
/** How finely the floor under the feet is looked for along the cabin, metres. */
const FLOOR_STEP = 0.02
/** A triangle whose normal is this close to vertical lies flat: a floor. */
const FLAT = 0.9

/** What a seat over wheel housings asks of the podium it stands on, in the vehicle's own space. */
export interface PodiumRequest {
  /** The seat's side view along the cabin. */
  readonly x0: number
  readonly x1: number
  /** Which way the seat faces along x: its feet are on that side. */
  readonly dir: number
  /** The seat's stretch across the cabin. */
  readonly z0: number
  readonly z1: number
  /** The cabin floor the podium stands on, and the housings' top it carries the seat to. */
  readonly floor: number
  readonly top: number
  readonly housings: readonly PodiumHousing[]
  /** The base of the seat: the podium is drawn into it, as the plinth it stands on (a podium is part of the seat, not a new object of the vehicle). */
  readonly base: Mesh
}

type Point = [number, number, number]
type Triangle = readonly [Point, Point, Point]
type Box = { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number }
/** What a podium keeps clear of: the triangles of one drawn mesh, or of a podium laid before (met edge to edge). */
type Obstacle = { readonly triangles: readonly Triangle[]; readonly gap: number }

const requestsOf = new WeakMap<PodiumBuild, PodiumRequest[]>()

/**
 * Notes the podium a seat stands on. The podiums are laid by `layPodiums` once the vehicle is drawn (`buildVehicle` does it after the model's
 * `build`), so they stop short of everything in their way; a seat drawn outside a build gets none.
 */
export function requestPodium(c: PodiumBuild, request: PodiumRequest): void {
  let requests = requestsOf.get(c)
  if (!requests) requestsOf.set(c, (requests = []))
  requests.push(request)
}

type Plane = { readonly axis: 0 | 1 | 2; readonly value: number; readonly keepBelow: boolean }

/** The part of a polygon on one side of an axis-aligned plane (Sutherland–Hodgman). */
function clipped(polygon: readonly Point[], { axis, value, keepBelow }: Plane): Point[] {
  const keeps = (point: Point): boolean => (keepBelow ? point[axis] <= value : point[axis] >= value)
  const out: Point[] = []
  for (let i = 0; i < polygon.length; i++) {
    const from = polygon[i]!
    const to = polygon[(i + 1) % polygon.length]!
    if (keeps(from)) out.push(from)
    if (keeps(from) !== keeps(to)) {
      const t = (value - from[axis]) / (to[axis] - from[axis])
      out.push([from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t, from[2] + (to[2] - from[2]) * t])
    }
  }
  return out
}

/** The polygon of a triangle inside a box. */
function insideBox(triangle: Triangle, box: Box): Point[] {
  let polygon: Point[] = [...triangle]
  for (const [axis, low, high] of [[0, box.x0, box.x1], [1, box.y0, box.y1], [2, box.z0, box.z1]] as const) {
    polygon = clipped(clipped(polygon, { axis, value: high, keepBelow: true }), { axis, value: low, keepBelow: false })
    if (!polygon.length) return polygon
  }
  return polygon
}

const shrunk = (box: Box, by: number): Box => ({ x0: box.x0 + by, x1: box.x1 - by, y0: box.y0 + by, y1: box.y1 - by, z0: box.z0 + by, z1: box.z1 - by })
const volumeOf = (box: Box): number => Math.max(0, box.x1 - box.x0) * Math.max(0, box.y1 - box.y0) * Math.max(0, box.z1 - box.z0)
const isTooThin = (box: Box): boolean => box.x1 - box.x0 < LEAST_PIECE || box.y1 - box.y0 < PODIUM_SLAB - 1e-6 || box.z1 - box.z0 < LEAST_PIECE

function boundsOf(points: readonly Point[]): Box {
  const along = (axis: 0 | 1 | 2): number[] => points.map((point) => point[axis])
  return { x0: Math.min(...along(0)), x1: Math.max(...along(0)), y0: Math.min(...along(1)), y1: Math.max(...along(1)), z0: Math.min(...along(2)), z1: Math.max(...along(2)) }
}

const meets = (a: Box, b: Box): boolean => a.x0 <= b.x1 && b.x0 <= a.x1 && a.y0 <= b.y1 && b.y0 <= a.y1 && a.z0 <= b.z1 && b.z0 <= a.z1

/** Whether a mesh is drawn: it and every group above it up to the vehicle are visible, and it is not a decal. */
function isDrawn(mesh: Mesh, vehicle: Object3D): boolean {
  if (!mesh.isMesh || !mesh.geometry || mesh.userData.decal) return false
  for (let node: Object3D | null = mesh; node && node !== vehicle; node = node.parent) if (!node.visible) return false
  return true
}

/** The drawn triangles of the vehicle that reach `box`, one obstacle per mesh, in the vehicle's own space. */
function obstaclesIn(vehicle: Object3D, box: Box): Obstacle[] {
  vehicle.updateMatrixWorld(true)
  const inverse = vehicle.matrixWorld.clone().invert()
  const found: Obstacle[] = []
  vehicle.traverse((node) => {
    const mesh = node as Mesh
    if (!isDrawn(mesh, vehicle)) return
    const elements = inverse.clone().multiply(mesh.matrixWorld).elements
    const position = mesh.geometry.getAttribute('position')
    const index = mesh.geometry.getIndex()
    const count = index ? index.count : position.count
    const at = (k: number): Point => {
      const vertex = index ? index.getX(k) : k
      const x = position.getX(vertex), y = position.getY(vertex), z = position.getZ(vertex)
      const e = elements
      return [e[0]! * x + e[4]! * y + e[8]! * z + e[12]!, e[1]! * x + e[5]! * y + e[9]! * z + e[13]!, e[2]! * x + e[6]! * y + e[10]! * z + e[14]!]
    }
    const triangles: Triangle[] = []
    for (let t = 0; t + 2 < count; t += 3) {
      const triangle: Triangle = [at(t), at(t + 1), at(t + 2)]
      if (meets(boundsOf(triangle), box)) triangles.push(triangle)
    }
    if (triangles.length) found.push({ triangles, gap: PODIUM_GAP })
  })
  return found
}

/** The twelve triangles of a box's faces. */
function trianglesOfBox(box: Box): Triangle[] {
  const corner = (i: number): Point => [i & 1 ? box.x1 : box.x0, i & 2 ? box.y1 : box.y0, i & 4 ? box.z1 : box.z0]
  const faces = [[0, 1, 3, 2], [4, 5, 7, 6], [0, 1, 5, 4], [2, 3, 7, 6], [0, 2, 6, 4], [1, 3, 7, 5]] as const
  return faces.flatMap(([a, b, c, d]) => [[corner(a), corner(b), corner(c)], [corner(a), corner(c), corner(d)]] as Triangle[])
}

/** Whether a triangle lies flat, facing up or down: a floor. */
function isFlat([a, b, c]: Triangle): boolean {
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const
  const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]] as const
  const normal = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]] as const
  const length = Math.hypot(...normal)
  return length > 0 && Math.abs(normal[1]) / length > FLAT
}

/** The height of a flat triangle at (`x`, `z`) seen from above, or undefined when the point is not over it. */
function heightAt([a, b, c]: Triangle, x: number, z: number): number | undefined {
  const det = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2])
  if (!det) return undefined
  const wa = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / det
  const wb = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / det
  const wc = 1 - wa - wb
  if (wa < -1e-9 || wb < -1e-9 || wc < -1e-9) return undefined
  return wa * a[1] + wb * b[1] + wc * c[1]
}

/** Whether a floor is drawn at (`x`, `z`) within `FLOOR_REACH` of the height `y`. */
function hasFloorAt(floors: readonly Triangle[], point: { x: number; y: number; z: number }): boolean {
  return floors.some((triangle) => {
    const height = heightAt(triangle, point.x, point.z)
    return height !== undefined && Math.abs(height - point.y) <= FLOOR_REACH
  })
}

/** The flat triangles of the obstacles: the floors. */
const floorsOf = (obstacles: readonly Obstacle[]): Triangle[] => obstacles.flatMap((obstacle) => obstacle.triangles.filter(isFlat))

/**
 * A box of a podium that stands on the cabin floor, standing on the floor drawn under it when that lies a little above the floor line (a floor panel's
 * thickness). A slab over a housing is left as it is.
 */
function onTheFloor(box: Box, { floor, floors }: { floor: number; floors: readonly Triangle[] }): Box {
  if (box.y0 !== floor) return box
  const band: Box = { ...shrunk(box, PODIUM_TOUCH), y1: Math.min(box.y0 + PODIUM_SLAB, box.y1) - PODIUM_TOUCH }
  let y0 = box.y0
  for (const triangle of floors) for (const point of insideBox(triangle, band)) y0 = Math.max(y0, point[1])
  return { ...box, y0 }
}

/**
 * A box of a podium with its feet drawn back: short of the first thing ahead of the seat in them (a seat, a step, a fare box, another podium), and,
 * for a box that stands on the floor, to where the floor drawn under them ends (a step well, the driver's platform).
 */
function feetShortOf(box: Box, { request, obstacles, floors }: { request: PodiumRequest; obstacles: readonly Obstacle[]; floors: readonly Triangle[] }): Box {
  const forward = request.dir >= 0
  const ahead: Box = forward ? { ...box, x0: Math.max(box.x0, request.x1) } : { ...box, x1: Math.min(box.x1, request.x0) }
  if (ahead.x1 - ahead.x0 <= 0) return box
  const tested: Box = { ...shrunk(ahead, PODIUM_TOUCH), x0: ahead.x0, x1: ahead.x1 }
  let end = forward ? box.x1 : box.x0
  for (const { triangles, gap } of obstacles) {
    for (const triangle of triangles) for (const point of insideBox(triangle, tested)) end = forward ? Math.min(end, point[0] - gap) : Math.max(end, point[0] + gap)
  }
  // from where the piece starts: a piece past the arch is not looked for floor over the arch
  const start = forward ? Math.max(request.x1, box.x0) : Math.min(request.x0, box.x1)
  if (box.y0 <= request.floor + PODIUM_SLAB) {
    // its sides are looked at a little inside, where a wall's foot or the floor's rounded edge does not count
    const acrossAt = [box.z0 + LEAST_PIECE / 2, (box.z0 + box.z1) / 2, box.z1 - LEAST_PIECE / 2]
    const steps = Math.ceil(Math.abs(end - start) / FLOOR_STEP)
    for (let step = 1; step <= steps; step++) {
      const x = forward ? start + step * FLOOR_STEP : start - step * FLOOR_STEP
      if (forward ? x > end : x < end) break
      if (acrossAt.every((z) => hasFloorAt(floors, { x, y: box.y0, z }))) continue
      end = forward ? x - FLOOR_STEP : x + FLOOR_STEP
      break
    }
  }
  // a piece with no floor from its start is left empty, and dropped as too thin
  return forward ? { ...box, x1: Math.max(end, start) } : { ...box, x0: Math.min(end, start) }
}

/**
 * A box of a podium cut back until nothing drawn is in it, one obstacle at a time, the one that costs least first: for each, the least of the box
 * that leaves it out (the foot raised onto it, or a side drawn back from it), never the top, which carries the seat. Undefined when too little is left.
 */
function clearOf(box: Box, obstacles: readonly Obstacle[]): Box | undefined {
  let kept = box
  for (let round = 0; round <= obstacles.length; round++) {
    if (isTooThin(kept)) return undefined
    const tested = shrunk(kept, PODIUM_TOUCH)
    const cuts = obstacles.flatMap(({ triangles }) => {
      const inside = triangles.flatMap((triangle) => insideBox(triangle, tested))
      if (!inside.length) return []
      const reach = boundsOf(inside)
      return [{ ...kept, y0: reach.y1 }, { ...kept, x0: reach.x1 }, { ...kept, x1: reach.x0 }, { ...kept, z0: reach.z1 }, { ...kept, z1: reach.z0 }]
    })
    if (!cuts.length) return kept
    kept = cuts.reduce((best, cut) => (volumeOf(cut) > volumeOf(best) ? cut : best))
  }
  return undefined
}

/** The box under a seat, without its feet. */
const coreBox = (request: PodiumRequest): Box => ({ x0: request.x0, x1: request.x1, y0: request.floor, y1: request.top + PODIUM_SLAB, z0: request.z0, z1: request.z1 })

/** The boxes of a podium over wheel housings, its feet `PODIUM_FEET` ahead: full height inboard of the housings and outside their arches, a slab over the arch. */
function podiumBoxes(request: PodiumRequest): Box[] {
  const x0 = request.dir < 0 ? request.x0 - PODIUM_FEET : request.x0
  const x1 = request.dir < 0 ? request.x1 : request.x1 + PODIUM_FEET
  // a housing across the middle (a tunnel, `z0` within the gap) leaves no core: the two sides meet at the middle without overlapping
  const inner = Math.max(0, Math.min(...request.housings.map((housing) => housing.z0 - HOUSING_GAP)))
  const arch0 = Math.min(...request.housings.map((housing) => housing.x - housing.r))
  const arch1 = Math.max(...request.housings.map((housing) => housing.x + housing.r))
  const y1 = request.top + PODIUM_SLAB
  const boxes: Box[] = [{ x0, x1, y0: request.floor, y1, z0: Math.max(request.z0, -inner), z1: Math.min(request.z1, inner) }]
  for (const [z0, z1] of [[request.z0, Math.min(request.z1, -inner)], [Math.max(request.z0, inner), request.z1]] as const) {
    if (z1 - z0 < LEAST_PIECE) continue
    boxes.push({ x0: Math.max(x0, arch0), x1: Math.min(x1, arch1), y0: request.top, y1, z0, z1 })
    if (x0 < arch0) boxes.push({ x0, x1: Math.min(x1, arch0), y0: request.floor, y1, z0, z1 })
    if (x1 > arch1) boxes.push({ x0: Math.max(x0, arch1), x1, y0: request.floor, y1, z0, z1 })
  }
  return boxes.filter((box) => !isTooThin(box))
}

/** How the kit draws geometry: a box with rounded edges, and many geometries merged into one. */
export interface PodiumDrawing {
  readonly roundedBox: (w: number, h: number, d: number, r: number) => BufferGeometry
  readonly merge: (list: readonly BufferGeometry[]) => BufferGeometry
}

/** Draws the boxes of a podium into the base of its seat, and keeps them on it (`userData.podium`, in the vehicle's own space). */
function drawIntoBase({ base, boxes, drawing }: { base: Mesh; boxes: readonly Box[]; drawing: PodiumDrawing }): void {
  base.updateMatrix()
  const toBase = base.matrix.clone().invert()
  const pieces = boxes.map((box) =>
    drawing
      .roundedBox(box.x1 - box.x0, box.y1 - box.y0, box.z1 - box.z0, PODIUM_EDGE)
      .translate((box.x0 + box.x1) / 2, (box.y0 + box.y1) / 2, (box.z0 + box.z1) / 2)
      .applyMatrix4(toBase),
  )
  const merge = drawing.merge
  const merged = merge([base.geometry, ...pieces])
  base.geometry.dispose()
  for (const piece of pieces) piece.dispose()
  base.geometry = merged
  base.userData.podium = boxes
}

/**
 * Lays the podiums the seats over wheel housings asked for, once the vehicle is drawn: each one under its seat, drawn into the seat's base, standing
 * on the floor drawn under it and reaching ahead of the seat for the feet only as far as that floor goes and nothing stands in the way.
 */
export function layPodiums(c: PodiumBuild, drawing: PodiumDrawing): void {
  const requests = requestsOf.get(c)
  if (!requests) return
  requestsOf.delete(c)
  const asked = requests.map(podiumBoxes)
  const all = asked.flat()
  if (!all.length) return
  const reachable = all.reduce((a, b) => ({ x0: Math.min(a.x0, b.x0), x1: Math.max(a.x1, b.x1), y0: Math.min(a.y0, b.y0) - FLOOR_REACH, y1: Math.max(a.y1, b.y1), z0: Math.min(a.z0, b.z0), z1: Math.max(a.z1, b.z1) }))
  const drawnObstacles = obstaclesIn(c.vehicle, reachable)
  const floors = floorsOf(drawnObstacles)
  const cores: Obstacle[] = requests.map((request) => ({ triangles: trianglesOfBox(coreBox(request)), gap: 0 }))
  const laid: Obstacle[] = []
  requests.forEach((request, i) => {
    // what stands in the way: the drawn vehicle, the other seats' podiums under them, and the podiums laid before
    const obstacles = [...drawnObstacles, ...cores.filter((_, k) => k !== i), ...laid]
    const boxes = asked[i]!.flatMap((box) => {
      const kept = clearOf(feetShortOf(onTheFloor(box, { floor: request.floor, floors }), { request, obstacles, floors }), obstacles)
      return kept ? [kept] : []
    })
    if (!boxes.length) return
    laid.push(...boxes.map((box) => ({ triangles: trianglesOfBox(box), gap: 0 })))
    drawIntoBase({ base: request.base, boxes, drawing })
  })
}
