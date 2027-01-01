/**
 * The fingers of a hand closed on the thing it holds, each one until it touches the drawn surface (owner's review of 2026-12-06: on a bottle and a can only three fingers
 * touched, the thumb and the little finger stood off; on the cheese the fingers went through it). One closure for every finger cannot do it: a bottle wants the fingers half
 * closed, a bar a fist, and the little finger, shorter, wants more than the index. Each finger (and the thumb) is turned from open toward its closure at a full grip, and stops
 * at the first turn its capsule meets a triangle of the thing; a finger that meets nothing on its way closes all the way.
 *
 * Engine side only (three.js): the thing is whatever is drawn in the hand. Each mesh's triangles are read once, in the mesh's own frame, with a grid of cells over them; a bone is moved
 * into that frame and looks only at the cells round it. The answer depends only on where the thing lies in the hand, so it is kept until that changes (a hand that carries a bottle solves
 * once, not every frame) and remembered by that place (a hand that comes back to a grip it had takes it at once: a shell after a shell into a tube). A thing that moves is searched
 * again at most every `every` calls, and the searches of a body's hands do at most `budget` units of work a frame together, going on in the next frames while the fingers keep their last closure: a reload of a
 * machine gun cost 4–7 ms a frame and frames of 56–110 ms when each search ran whole in one call (owner's measure, 2026-12-07).
 */
import type { THREE_NS } from '../three'

type Three = typeof THREE_NS

/** A finger to close: the joints it bends at (`joints`, turned about their z) and how far each turns at a full closure (radians, signed for the hand's side). */
export type WrapFinger = {
  readonly joints: readonly THREE_NS.Object3D[]
  readonly full: readonly number[]
  readonly rest: readonly number[]
  /** How far past `rest` the finger may open (of the way from `rest` to `full`, negative): a thumb lies on the thing's side as the hand opens and swings off it first. Default 0. */
  readonly opens?: number
}

/** How a hand's fingers are wrapped: its frame (`hand`, the fingers' parent) and its fingers, the thumb among them. */
export type WrapHand = { readonly hand: THREE_NS.Object3D; readonly fingers: readonly WrapFinger[] }

export const FINGER_WRAP = {
  /**
   * The step of the closure tried from open (of a full closure), then halved this many times at the first touch. A step moves a finger's tip about a centimetre, less than the
   * width of the ball at its end, so no face of the thing lies between two steps untouched.
   */
  step: 0.12,
  refine: 6,
  /** How far past the whole finger's closure its bones beyond the first are tried for a touch: none touching there means only the first bone lies on the thing (a face it passes the edge of). */
  past: 0.04,
  /** A finger counts as touching within this of the surface (m): its skin on the thing, not into it. */
  skin: 0.0015,
  /** A thing that moves in the hand (the hand reaching away, a part sliding) is solved again at most every this many calls: the fingers keep the shape of the last solve between. */
  every: 8,
  /** A thing that moved past this in the hand (m) is solved at once, not held to `every`. */
  jump: 0.05,
  /** Where the thing lies in the hand changes the wrap only past this (m, and the same for the turn in radians of a metre's lever). */
  moved: 0.002,
  /** A thing that moved less than this in the hand since the last call lies still in it (the same measures). */
  still: 0.0002,
  /** The closure of a hand that holds on (`ITEM_GRIP.open` of game-player, the loosest grip of a held thing): from it on, every finger goes to the touch. */
  holding: 0.35,
  /** How much of a finger's first bone, from its root, the touch leaves out (of the finger's radius): the root lies in the palm, which rests on the thing. */
  root: 1.5,
  /** A triangle reaching more cells than this is not filed in the grid. */
  wide: 64,
  /** A mesh of this many triangles or fewer has no grid: each look at it looks at all of them. */
  few: 48,
  /** A mesh whose box lies within this of it all over is touched as its box (m, in the mesh's frame): a finger stops at most this short of it. */
  boxed: 0.0015,
  /** Meshes of more triangles than this are not tried as boxes (the trial looks at each triangle from each of 54 points, once a geometry). */
  boxedUpTo: 4000,
  /** The levels of a mesh's grid, finest first: the side of a cell (m, about a bone's span) and the most cells the mesh's longest side is cut into. */
  cells: [[0.02, 64], [0.12, 8]],
  /** A finger that no turn frees from the thing is tried at this many turns (of its range), each judged by how much of its axis lies inside the thing. */
  trials: 24,
  /** Points along each bone's axis tested for being inside the thing. */
  samples: 5,
  /**
   * The most work (units of `FINGER_WRAP_WORK`) the wraps of one body do in a frame, both hands together: a search that needs more goes on in the next frames, the fingers keeping
   * their last closure meanwhile. Per hand, two hands that began a search in one frame did twice this (a Remington's reload, 4412 units against a frame of 3944 before).
   */
  budget: 2500,
  /** The most steps (of a third of `step`) a finger searched where the thing lay a few calls ago opens to hold its tip off the thing where it lies now. */
  backs: 10,
  /** The searches of a hand kept by where the thing lay in it (quantized by `moved`), for a hand that comes back to a grip it had: the most kept for one thing. */
  remembered: 64,
} as const

/**
 * The work the wraps have done since the page loaded: a triangle or a cell of a grid looked at for a touch or a crossing is one unit. The wraps of a body do at most `FINGER_WRAP.budget` units in a frame and go on
 * with the rest of a search in the next calls, so the units of a call, unlike its milliseconds, say what it costs on any machine (the cost tests read it).
 */
export const FINGER_WRAP_WORK = { units: 0 }

const nearestOnSegment = (THREE: Three) => {
  const ab = new THREE.Vector3()
  const ap = new THREE.Vector3()
  return (point: THREE_NS.Vector3, a: THREE_NS.Vector3, b: THREE_NS.Vector3, out: THREE_NS.Vector3): THREE_NS.Vector3 => {
    ab.subVectors(b, a)
    const k = Math.max(0, Math.min(1, ap.subVectors(point, a).dot(ab) / (ab.lengthSq() || 1)))
    return out.copy(a).addScaledVector(ab, k)
  }
}

/** The capsules of a finger's drawing (its cylinders, axis and radius) and the balls of its tips, in their own node's frame: read once from the geometry. */
type Capsule = { readonly node: THREE_NS.Object3D; readonly a: THREE_NS.Vector3; readonly b: THREE_NS.Vector3; readonly radius: number; readonly joint: number }

const capsulesOf = (THREE: Three, finger: WrapFinger): Capsule[] => {
  const out: Capsule[] = []
  finger.joints.forEach((joint, j) => {
    for (const child of joint.children) {
      const geometry = (child as THREE_NS.Mesh).geometry
      if (!geometry) continue
      geometry.computeBoundingBox()
      const box = geometry.boundingBox!
      if (geometry.type === 'CylinderGeometry') {
        const { radiusTop, radiusBottom } = (geometry as THREE_NS.CylinderGeometry).parameters
        const x = (box.min.x + box.max.x) / 2
        const z = (box.min.z + box.max.z) / 2
        const radius = Math.min(radiusTop, radiusBottom)
        // the root of a finger is in the palm, and the palm lies on the thing: only what the joint swings counts, from a knuckle's breadth past the root
        const root = j === 0 ? Math.min(FINGER_WRAP.root * radius, (box.max.y - box.min.y) / 2) : 0
        out.push({ node: child, a: new THREE.Vector3(x, box.max.y - root, z), b: new THREE.Vector3(x, box.min.y, z), radius, joint: j })
      } else if (geometry.type === 'SphereGeometry') {
        const centre = box.getCenter(new THREE.Vector3())
        out.push({ node: child, a: centre, b: centre.clone(), radius: (geometry as THREE_NS.SphereGeometry).parameters.radius, joint: j })
      }
    }
  })
  return out
}

type Vec3 = readonly [number, number, number]

/** What is read once from a geometry: its triangles (nine numbers each, in the mesh's own frame), the box round them and grids of the cells they reach: fine cells for small triangles, coarse for large. */
type Level = { readonly cell: number; readonly grid: Map<number, number[]> }
type Store = { readonly triangles: Float32Array; readonly min: Vec3; readonly max: Vec3; readonly levels: readonly Level[]; readonly wide: number[]; readonly all: number[] }

/** One mesh of the thing for one solve: its store, the matrix taking the hand's frame into the mesh's own (with the scale it puts on lengths) and the box round it in the hand's frame. */
type Piece = { readonly store: Store; readonly toLocal: THREE_NS.Matrix4; readonly scale: number; readonly box: THREE_NS.Box3 }

const cellKey = (x: number, y: number, z: number): number => ((x + 256) << 18) | ((y + 256) << 9) | (z + 256)
const cellOf = (value: number, cell: number): number => Math.max(-256, Math.min(255, Math.floor(value / cell)))

const stores = new WeakMap<THREE_NS.BufferGeometry, Store>()

/** The twelve triangles of the box from `min` to `max`. */
const boxTriangles = (min: Vec3, max: Vec3): Float32Array => {
  const corner = (k: number): number[] => [k & 1 ? max[0] : min[0], k & 2 ? max[1] : min[1], k & 4 ? max[2] : min[2]]
  const faces = [[0, 1, 3, 2], [4, 5, 7, 6], [0, 1, 5, 4], [2, 3, 7, 6], [0, 2, 6, 4], [1, 3, 7, 5]]
  return new Float32Array(faces.flatMap(([p, q, r, t]) => [...corner(p!), ...corner(q!), ...corner(r!), ...corner(p!), ...corner(r!), ...corner(t!)]))
}

/**
 * Whether the box round the triangles lies within `FINGER_WRAP.boxed` of them all over: a point of a 3-by-3 grid on each of its faces (its corners, the middles of its edges and of
 * its faces, where a box parts from a rounded or a cut shape: 54 points) has a triangle that near. A small rounded part (a tooth of a rail, 300 triangles in 5 mm) is touched as its box then.
 */
const isBoxLike = (THREE: Three, triangles: Float32Array, min: Vec3, max: Vec3): boolean => {
  if (triangles.length / 9 <= 12 || triangles.length / 9 > FINGER_WRAP.boxedUpTo) return false
  const triangle = new THREE.Triangle()
  const point = new THREE.Vector3()
  const nearest = new THREE.Vector3()
  const within = FINGER_WRAP.boxed * FINGER_WRAP.boxed
  for (let axis = 0; axis < 3; axis++) {
    for (const side of [min[axis]!, max[axis]!]) {
      for (let u = 0; u <= 2; u++) {
        for (let v = 0; v <= 2; v++) {
          const across = [(axis + 1) % 3, (axis + 2) % 3] as const
          const at = [0, 0, 0]
          at[axis] = side
          at[across[0]] = min[across[0]]! + ((max[across[0]]! - min[across[0]]!) * u) / 2
          at[across[1]] = min[across[1]]! + ((max[across[1]]! - min[across[1]]!) * v) / 2
          point.set(at[0]!, at[1]!, at[2]!)
          let near = false
          for (let i = 0; i < triangles.length && !near; i += 9) {
            triangle.a.set(triangles[i]!, triangles[i + 1]!, triangles[i + 2]!)
            triangle.b.set(triangles[i + 3]!, triangles[i + 4]!, triangles[i + 5]!)
            triangle.c.set(triangles[i + 6]!, triangles[i + 7]!, triangles[i + 8]!)
            near = triangle.closestPointToPoint(point, nearest).distanceToSquared(point) <= within
          }
          if (!near) return false
        }
      }
    }
  }
  return true
}

const storeOf = (THREE: Three, geometry: THREE_NS.BufferGeometry): Store | undefined => {
  const known = stores.get(geometry)
  if (known) return known
  const position = geometry.getAttribute('position')
  if (!position) return undefined
  const index = geometry.getIndex()
  const count = index ? index.count : position.count
  let triangles: Float32Array = new Float32Array(Math.floor(count / 3) * 9)
  for (let i = 0; i + 2 < count; i += 3) {
    for (let k = 0; k < 3; k++) {
      const vertex = index ? index.getX(i + k) : i + k
      triangles[(i / 3) * 9 + k * 3] = position.getX(vertex)
      triangles[(i / 3) * 9 + k * 3 + 1] = position.getY(vertex)
      triangles[(i / 3) * 9 + k * 3 + 2] = position.getZ(vertex)
    }
  }
  const min: [number, number, number] = [Infinity, Infinity, Infinity]
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < triangles.length; i++) {
    min[i % 3] = Math.min(min[i % 3]!, triangles[i]!)
    max[i % 3] = Math.max(max[i % 3]!, triangles[i]!)
  }
  if (isBoxLike(THREE, triangles, min, max)) triangles = boxTriangles(min, max)
  const extent = Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2])
  // a mesh of a few triangles (a tooth of a rail, a screw: a long gun is drawn with a hundred of them) is looked at whole: its cells would cost more than its triangles
  const levels: Level[] = triangles.length / 9 <= FINGER_WRAP.few ? [] : FINGER_WRAP.cells.map(([side, count]) => ({ cell: Math.max(side, extent / count), grid: new Map<number, number[]>() }))
  const wide: number[] = []
  for (let i = 0; i < triangles.length; i += 9) {
    const low = [Infinity, Infinity, Infinity]
    const high = [-Infinity, -Infinity, -Infinity]
    for (let k = 0; k < 9; k++) {
      low[k % 3] = Math.min(low[k % 3]!, triangles[i + k]!)
      high[k % 3] = Math.max(high[k % 3]!, triangles[i + k]!)
    }
    // the finest level the triangle fits in a few cells of; one that spans many even of the coarsest (a floor under the whole thing) is looked at by every query
    const level = levels.find(({ cell }) => (cellOf(high[0]!, cell) - cellOf(low[0]!, cell) + 1) * (cellOf(high[1]!, cell) - cellOf(low[1]!, cell) + 1) * (cellOf(high[2]!, cell) - cellOf(low[2]!, cell) + 1) <= FINGER_WRAP.wide)
    if (!level) {
      wide.push(i)
      continue
    }
    for (let x = cellOf(low[0]!, level.cell); x <= cellOf(high[0]!, level.cell); x++) {
      for (let y = cellOf(low[1]!, level.cell); y <= cellOf(high[1]!, level.cell); y++) {
        for (let z = cellOf(low[2]!, level.cell); z <= cellOf(high[2]!, level.cell); z++) {
          const key = cellKey(x, y, z)
          const bucket = level.grid.get(key)
          if (bucket) bucket.push(i)
          else level.grid.set(key, [i])
        }
      }
    }
  }
  const all = Array.from({ length: triangles.length / 9 }, (_, i) => i * 9)
  const made = { triangles, min, max, levels, wide, all }
  stores.set(geometry, made)
  return made
}

/** Every visible mesh under `held`, as the piece it is for the hand `hand` where both lie now. */
const piecesOf = (THREE: Three, held: THREE_NS.Object3D, hand: THREE_NS.Object3D): Piece[] => {
  held.updateWorldMatrix(true, true)
  hand.updateWorldMatrix(true, false)
  const pieces: Piece[] = []
  const toHand = new THREE.Matrix4()
  const corner = new THREE.Vector3()
  held.traverse((node) => {
    const mesh = node as THREE_NS.Mesh
    if (!mesh.isMesh || !mesh.visible || !mesh.geometry) return
    const store = storeOf(THREE, mesh.geometry)
    if (!store) return
    const toLocal = new THREE.Matrix4().copy(mesh.matrixWorld).invert().multiply(hand.matrixWorld)
    toHand.copy(toLocal).invert()
    const box = new THREE.Box3()
    for (let k = 0; k < 8; k++) box.expandByPoint(corner.set(k & 1 ? store.max[0] : store.min[0], k & 2 ? store.max[1] : store.min[1], k & 4 ? store.max[2] : store.min[2]).applyMatrix4(toHand))
    pieces.push({ store, toLocal, scale: Math.cbrt(Math.abs(toLocal.determinant())) || 1, box })
  })
  return pieces
}

/** The three rays an inside is judged along, as the indices of the two coordinates across the ray and the one along it: an odd count of crossings along two of three is inside (an open tube is crossed twice across and never along). */
const INSIDE_RAYS = [[1, 2, 0], [0, 2, 1], [0, 1, 2]] as const

/** Where the ray through (u, v) along the axis `iw` crosses triangle `i`, as that axis's coordinate; undefined when it misses (barycentric coordinates of the ray as seen along it). */
const crossingOf = (t: Float32Array, i: number, iu: number, iv: number, iw: number, u: number, v: number): number | undefined => {
  const au = t[i + iu]!
  const bu = t[i + 3 + iu]!
  const cu = t[i + 6 + iu]!
  if (Math.max(au, bu, cu) < u || Math.min(au, bu, cu) > u) return undefined
  const av = t[i + iv]!
  const bv = t[i + 3 + iv]!
  const cv = t[i + 6 + iv]!
  if (Math.max(av, bv, cv) < v || Math.min(av, bv, cv) > v) return undefined
  const determinant = (bu - au) * (cv - av) - (cu - au) * (bv - av)
  if (Math.abs(determinant) < 1e-12) return undefined
  const second = ((u - au) * (cv - av) - (cu - au) * (v - av)) / determinant
  const third = ((bu - au) * (v - av) - (u - au) * (bv - av)) / determinant
  if (second < 0 || third < 0 || second + third > 1) return undefined
  const aw = t[i + iw]!
  return aw + second * (t[i + 3 + iw]! - aw) + third * (t[i + 6 + iw]! - aw)
}

/** Whether the point `at` lies inside the closed surface of the store's triangles: along each ray, the cells it passes, a triangle counted in the cell its crossing lies in. */
const isInside = (store: Store, at: THREE_NS.Vector3): boolean => {
  const coordinate = [at.x, at.y, at.z] as const
  const cell: [number, number, number] = [0, 0, 0]
  let odd = 0
  for (const [iu, iv, iw] of INSIDE_RAYS) {
    const u = coordinate[iu]
    const v = coordinate[iv]
    const w = coordinate[iw]
    let crossings = 0
    for (const { cell: side, grid } of store.levels) {
      cell[iu] = cellOf(u, side)
      cell[iv] = cellOf(v, side)
      for (let along = cellOf(w, side); along <= cellOf(store.max[iw], side); along++) {
        cell[iw] = along
        const inCell = grid.get(cellKey(cell[0], cell[1], cell[2]))
        if (!inCell) continue
        FINGER_WRAP_WORK.units += inCell.length
        for (const i of inCell) {
          const crossing = crossingOf(store.triangles, i, iu, iv, iw, u, v)
          if (crossing !== undefined && crossing > w && cellOf(crossing, side) === along) crossings++
        }
      }
    }
    FINGER_WRAP_WORK.units += store.wide.length
    for (const i of store.wide) {
      const crossing = crossingOf(store.triangles, i, iu, iv, iw, u, v)
      if (crossing !== undefined && crossing > w) crossings++
    }
    if (crossings % 2 === 1) odd++
  }
  return odd >= 2
}

export type FingerWrap = {
  /**
   * Closes the fingers of `hand` on `held` (the thing as drawn, world space, already seated in the hand), each until it touches or to its full closure; `closure` is how
   * closed the hand is asked to be this frame (`HandTargets.grip`, 0 open to 1), a hand under `FINGER_WRAP.holding` closing only its share of the way. Null leaves the fingers
   * as they are. Call after the thing was put in the hand. `slide`: the way (world, any length) of the shaft or forend the hand slides along (`HandTargets.slideL`): a move of the
   * hand along it carries the last wrap over to where the hand is, as on a haft one shifts the grip without opening the fist; a turn or a move off it is solved again.
   */
  wrap(hand: WrapHand, held: THREE_NS.Object3D | null, closure: number, slide?: readonly [number, number, number] | null): void
}

/** The most units of a step of a search, a bucket of triangles more or less: a whole bone against a pistol drawn as one mesh is up to 2,600, more than a frame's budget. */
const STEP = 400

export function createFingerWrap(THREE: Three): FingerWrap {
  const nearest = nearestOnSegment(THREE)
  const triangle = new THREE.Triangle()
  const onTriangle = new THREE.Vector3()
  const onAxis = new THREE.Vector3()
  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  const localA = new THREE.Vector3()
  const localB = new THREE.Vector3()
  const fromHand = new THREE.Matrix4()
  const relative = new THREE.Matrix4()
  const handInverse = new THREE.Matrix4()
  /** The way the hand slides along the thing, in the hand's frame (unit), while `sliding`. */
  const slideAxis = new THREE.Vector3()
  const offAxis = new THREE.Vector3()
  let sliding = false
  /** `other` and where the thing lies now are within `within` of each other, element by element, a move along the slide left out. */
  const sameAs = (other: THREE_NS.Matrix4, within: number): boolean => {
    const o = other.elements
    const r = relative.elements
    for (let i = 0; i < 12; i++) if (Math.abs(o[i]! - r[i]!) >= within) return false
    offAxis.set(o[12]! - r[12]!, o[13]! - r[13]!, o[14]! - r[14]!)
    if (sliding) offAxis.addScaledVector(slideAxis, -offAxis.dot(slideAxis))
    return Math.abs(offAxis.x) < within && Math.abs(offAxis.y) < within && Math.abs(offAxis.z) < within
  }
  /** From where the hand lies now to where it lay at a search's pose (the thing's frame held still), for `touches` while `shifted`. */
  const shift = new THREE.Matrix4()
  let shifted = false
  let handNode: THREE_NS.Object3D | null = null
  /** Where `node` lies in the hand's frame, in `fromHand`, from the local matrices between them (the finger's joints turn on every trial: not the whole chain up to the scene). */
  const inHandFrame = (node: THREE_NS.Object3D): void => {
    fromHand.identity()
    for (let up: THREE_NS.Object3D | null = node; up && up !== handNode; up = up.parent) {
      if (up.matrixAutoUpdate) up.updateMatrix()
      fromHand.premultiply(up.matrix)
    }
  }
  const root = new THREE.Vector3()
  /** The pieces a finger can reach at any turn: those whose box comes within the finger's length of its root joint. */
  const piecesWithin = (finger: WrapFinger, capsules: Capsule[], pieces: Piece[]): Piece[] => {
    inHandFrame(finger.joints[0]!)
    root.setFromMatrixPosition(fromHand)
    let range = 0
    for (const capsule of capsules) range += capsule.a.distanceTo(capsule.b) + capsule.radius
    range *= 1.3 * (Math.cbrt(Math.abs(fromHand.determinant())) || 1)
    return pieces.filter((piece) => piece.box.distanceToPoint(root) <= range + FINGER_WRAP.skin)
  }
  /** Where the thing lay in the hand when a search began, and its meshes as they lay then. */
  type Pose = { readonly pieces: Piece[] | undefined; readonly relative: THREE_NS.Matrix4 }
  /** The fingers searched where the thing lay, kept: each one's closures, whether its tip was clear of the thing there, and that place (its meshes are not kept: a hundred matrices a search). */
  type Found = { readonly closures: (number[] | undefined)[]; readonly clear: boolean[]; readonly relative: THREE_NS.Matrix4 }
  /** A search under way: the pose it began at (and its key among the kept searches), what it found so far, the finger being searched and its search, paused between calls. */
  type Work = { readonly pose: Pose & { readonly pieces: Piece[] }; readonly key: string; cursor: number; search: Search | undefined; readonly paused: number[] }
  /** What a hand holds and the closures shown, each finger's with the pose it was searched at and whether its tip was clear there. */
  type Kept = { held: THREE_NS.Object3D; relative: THREE_NS.Matrix4; closures: (number[] | undefined)[]; clear: boolean[]; solvedAt: (Pose | undefined)[]; age: number; work: Work | undefined; /** Where the thing lay at the last call, and for how many calls in a row it has gone a `jump` from one to the next. */ readonly last: THREE_NS.Matrix4; passing: number; /** The same of one finger held off it (`holdOff`). */ off: number }
  /** Per hand: the capsules of its fingers (and the ball of each tip), what it holds now, and the searches done for each thing it held, by where the thing lay in it. */
  type HandKept = { readonly capsules: Capsule[][]; readonly tips: Capsule[][]; state: Kept | undefined; readonly searches: WeakMap<THREE_NS.Object3D, Map<string, Found>>; readonly shown: number[] }
  const kept = new WeakMap<WrapHand, HandKept>()
  /** The work this body's wraps did this frame, and the hands wrapped in it: a hand wrapped again begins the next frame (each hand is wrapped once a frame). */
  let spentThisFrame = 0
  const wrappedThisFrame = new Set<WrapHand>()
  /** A search of a finger's closures: it pauses after each look at the thing (`yield`), and its value is the closure of each joint and whether the tip is clear of the thing there. */
  type Search = Generator<void, { readonly closures: number[]; readonly isClear: boolean }, void>
  /** Where the thing lies in the hand, to `FINGER_WRAP.moved`: two poses with one key wrap the same. */
  const keyOf = (matrix: THREE_NS.Matrix4): string => {
    if (!sliding) return matrix.elements.map((value) => Math.round(value / FINGER_WRAP.moved)).join(',')
    // a hand sliding keys its searches by where the thing lies in it off the slide (its point along it left out)
    const e = matrix.elements
    offAxis.set(e[12]!, e[13]!, e[14]!)
    offAxis.addScaledVector(slideAxis, -offAxis.dot(slideAxis))
    let key = 's'
    for (let i = 0; i < 12; i++) key += `,${Math.round(e[i]! / FINGER_WRAP.moved)}`
    return `${key},${Math.round(offAxis.x / FINGER_WRAP.moved)},${Math.round(offAxis.y / FINGER_WRAP.moved)},${Math.round(offAxis.z / FINGER_WRAP.moved)}`
  }

  /** Turns the finger's joints from `first` on to the closure `k`, the ones before it left as they are. */
  const set = (finger: WrapFinger, k: number, first = 0): void => {
    finger.joints.forEach((joint, i) => {
      if (i >= first) joint.rotation.z = (finger.rest[i] ?? 0) + ((finger.full[i] ?? 0) - (finger.rest[i] ?? 0)) * k
    })
  }
  const touchesAny = (cell: readonly number[], triangles: Float32Array, radius: number, midX: number, midY: number, midZ: number, spanX: number, spanY: number, spanZ: number): boolean => {
    FINGER_WRAP_WORK.units += cell.length
    for (const i of cell) {
      // a triangle whose corners all lie beyond the capsule's bounds on one side cannot meet it
      const t = triangles
      if (Math.max(t[i]!, t[i + 3]!, t[i + 6]!) < midX - spanX || Math.min(t[i]!, t[i + 3]!, t[i + 6]!) > midX + spanX) continue
      if (Math.max(t[i + 1]!, t[i + 4]!, t[i + 7]!) < midY - spanY || Math.min(t[i + 1]!, t[i + 4]!, t[i + 7]!) > midY + spanY) continue
      if (Math.max(t[i + 2]!, t[i + 5]!, t[i + 8]!) < midZ - spanZ || Math.min(t[i + 2]!, t[i + 5]!, t[i + 8]!) > midZ + spanZ) continue
      triangle.a.set(t[i]!, t[i + 1]!, t[i + 2]!)
      triangle.b.set(t[i + 3]!, t[i + 4]!, t[i + 5]!)
      triangle.c.set(t[i + 6]!, t[i + 7]!, t[i + 8]!)
      // two passes: the nearest point of the triangle to the axis's nearest point to it
      nearest(triangle.getMidpoint(onTriangle), localA, localB, onAxis)
      triangle.closestPointToPoint(onAxis, onTriangle)
      nearest(onTriangle, localA, localB, onAxis)
      triangle.closestPointToPoint(onAxis, onTriangle)
      if (onTriangle.distanceToSquared(onAxis) < radius * radius) return true
    }
    return false
  }
  /** Whether the finger, as turned now, comes within its skin of a triangle of the thing: its bones from the joint `first` on. */
  const touches = (capsules: Capsule[], pieces: Piece[], first = 0): boolean => {
    for (const capsule of capsules) if (capsule.joint >= first && touchesBone(capsule, pieces)) return true
    return false
  }
  /**
   * `touches` a bone at a time, pausing after each (`yield`): one look of a whole finger at a gun is up to 4,500 units, more than a frame's budget, and a step of a search was that
   * look (a Remington's reload had a frame of 4,038 units in one step).
   */
  function* touchesByBone(capsules: Capsule[], pieces: Piece[], first = 0): Generator<void, boolean, void> {
    let touching = false
    for (const capsule of capsules) {
      if (capsule.joint < first) continue
      for (let look: boolean | number = 0; typeof look === 'number'; ) {
        look = lookAtBone(capsule, pieces, look, STEP)
        touching = look === true
        yield
      }
      if (touching) break
    }
    return touching
  }
  /** Whether one bone of the finger, as turned now, comes within its skin of a triangle of the thing. */
  function touchesBone(capsule: Capsule, pieces: Piece[]): boolean {
    return lookAtBone(capsule, pieces, 0, Infinity) === true
  }
  /**
   * `touchesBone` from the bucket of triangles `from` on, for some `most` units: a number when there are more left, the bucket to go on from. It looks at one at the least: counting the cells
   * round a bone on a big thing alone is past `most`, and a step that looked at nothing went on from the same bucket for ever.
   */
  function lookAtBone(capsule: Capsule, pieces: Piece[], from: number, most: number): boolean | number {
    const stopAt = FINGER_WRAP_WORK.units + most
    let bucketAt = 0, looked = 0
    inHandFrame(capsule.node)
    const scale = Math.cbrt(Math.abs(fromHand.determinant())) || 1
    a.copy(capsule.a).applyMatrix4(fromHand)
    b.copy(capsule.b).applyMatrix4(fromHand)
    if (shifted) {
      a.applyMatrix4(shift)
      b.applyMatrix4(shift)
    }
    const handRadius = capsule.radius * scale + FINGER_WRAP.skin
    for (const piece of pieces) {
      // the bone's box against the mesh's, in the hand's frame: a part shrunk to nothing to hide it (a shell in a tube) is a speck there, however large its own frame is
      const { min: low, max: high } = piece.box
      if (Math.min(a.x, b.x) - handRadius > high.x || Math.max(a.x, b.x) + handRadius < low.x) continue
      if (Math.min(a.y, b.y) - handRadius > high.y || Math.max(a.y, b.y) + handRadius < low.y) continue
      if (Math.min(a.z, b.z) - handRadius > high.z || Math.max(a.z, b.z) + handRadius < low.z) continue
      localA.copy(a).applyMatrix4(piece.toLocal)
      localB.copy(b).applyMatrix4(piece.toLocal)
      const radius = handRadius * piece.scale
      // the box of the bone, not the cube of its length: a finger's bone is three times as long as it is thick
      const spanX = Math.abs(localA.x - localB.x) / 2 + radius
      const spanY = Math.abs(localA.y - localB.y) / 2 + radius
      const spanZ = Math.abs(localA.z - localB.z) / 2 + radius
      const midX = (localA.x + localB.x) / 2
      const midY = (localA.y + localB.y) / 2
      const midZ = (localA.z + localB.z) / 2
      const { min, max } = piece.store
      if (midX + spanX < min[0] || midX - spanX > max[0] || midY + spanY < min[1] || midY - spanY > max[1] || midZ + spanZ < min[2] || midZ - spanZ > max[2]) continue
      if (piece.store.wide.length > 0 && bucketAt++ >= from) {
        if (looked++ > 0 && FINGER_WRAP_WORK.units >= stopAt) return bucketAt - 1
        if (touchesAny(piece.store.wide, piece.store.triangles, radius, midX, midY, midZ, spanX, spanY, spanZ)) return true
      }
      for (const { cell: side, grid } of piece.store.levels) {
        const lowX = Math.max(cellOf(midX - spanX, side), cellOf(min[0], side))
        const highX = Math.min(cellOf(midX + spanX, side), cellOf(max[0], side))
        const lowY = Math.max(cellOf(midY - spanY, side), cellOf(min[1], side))
        const highY = Math.min(cellOf(midY + spanY, side), cellOf(max[1], side))
        const lowZ = Math.max(cellOf(midZ - spanZ, side), cellOf(min[2], side))
        const highZ = Math.min(cellOf(midZ + spanZ, side), cellOf(max[2], side))
        const cells = (highX - lowX + 1) * (highY - lowY + 1) * (highZ - lowZ + 1)
        // a bone that spans more cells than the mesh has triangles (a part shrunk to nothing to hide it is a speck under the bone) looks at each triangle once instead
        if (cells > piece.store.all.length) {
          if (bucketAt++ >= from) {
            if (looked++ > 0 && FINGER_WRAP_WORK.units >= stopAt) return bucketAt - 1
            if (touchesAny(piece.store.all, piece.store.triangles, radius, midX, midY, midZ, spanX, spanY, spanZ)) return true
          }
          break
        }
        if (bucketAt >= from) FINGER_WRAP_WORK.units += cells
        for (let x = lowX; x <= highX; x++) {
          for (let y = lowY; y <= highY; y++) {
            for (let z = lowZ; z <= highZ; z++) {
              const bucket = grid.get(cellKey(x, y, z))
              if (!bucket || bucketAt++ < from) continue
              if (looked++ > 0 && FINGER_WRAP_WORK.units >= stopAt) return bucketAt - 1
              if (touchesAny(bucket, piece.store.triangles, radius, midX, midY, midZ, spanX, spanY, spanZ)) return true
            }
          }
        }
      }
    }
    return false
  }
  /** How many sample points along the finger's bones, as turned now, lie inside the thing, the tip's ball counting for a whole bone. */
  const insideCount = (capsules: Capsule[], pieces: Piece[], first: number): number => {
    let count = 0
    for (const capsule of capsules) if (capsule.joint >= first) for (let i = 0; i < samplesOf(capsule); i++) count += insideAt(capsule, pieces, i)
    return count
  }
  /** `insideCount` a point at a time, pausing after each (`yield`): all the points of a bone in a gun are more than a frame's budget. */
  function* insideByPoint(capsules: Capsule[], pieces: Piece[], first: number): Generator<void, number, void> {
    let count = 0
    for (const capsule of capsules) {
      if (capsule.joint < first) continue
      for (let i = 0; i < samplesOf(capsule); i++) {
        count += insideAt(capsule, pieces, i)
        yield
      }
    }
    return count
  }
  /** The ball at the tip is one point, and the one that shows: it weighs as much as all the samples of a bone. */
  const isBall = (capsule: Capsule): boolean => capsule.a.equals(capsule.b)
  const samplesOf = (capsule: Capsule): number => (isBall(capsule) ? 1 : FINGER_WRAP.samples + 1)
  /** What the sample point `i` of a bone, as turned now, counts for: 0 out of the thing. */
  function insideAt(capsule: Capsule, pieces: Piece[], i: number): number {
    inHandFrame(capsule.node)
    a.copy(capsule.a).applyMatrix4(fromHand)
    b.copy(capsule.b).applyMatrix4(fromHand)
    onAxis.lerpVectors(a, b, i / FINGER_WRAP.samples)
    if (shifted) onAxis.applyMatrix4(shift)
    const isIn = pieces.some((piece) => {
      localA.copy(onAxis).applyMatrix4(piece.toLocal)
      const { min, max } = piece.store
      const within = localA.x >= min[0] && localA.x <= max[0] && localA.y >= min[1] && localA.y <= max[1] && localA.z >= min[2] && localA.z <= max[2]
      return within && isInside(piece.store, localA)
    })
    return isIn ? (isBall(capsule) ? FINGER_WRAP.samples + 1 : 1) : 0
  }
  /**
   * The turn of a finger that touches the thing at every turn (its root lies in the thing: a thumb against a handguard the palm sits under): the one that leaves least of it inside,
   * the most closed of those. A thin thing across the hand leaves nothing inside at any turn, so that finger still closes all the way.
   */
  function* leastInside(finger: WrapFinger, capsules: Capsule[], pieces: Piece[], from: number): Generator<void, number, void> {
    let best = 1
    let least = Infinity
    for (let i = FINGER_WRAP.trials; i >= 0; i--) {
      const k = from + ((1 - from) * i) / FINGER_WRAP.trials
      set(finger, k)
      const inside = yield* insideByPoint(capsules, pieces, 0)
      if (inside < least) {
        least = inside
        best = k
      }
    }
    return best
  }
  /** Halves between the last free turn and the first touch of the finger's joints from `first` on: the last free turn. */
  function* settle(finger: WrapFinger, capsules: Capsule[], pieces: Piece[], first: number, free: number, hit: number): Generator<void, number, void> {
    for (let i = 0; i < FINGER_WRAP.refine; i++) {
      const middle = (free + hit) / 2
      set(finger, middle, first)
      const touching = yield* touchesByBone(capsules, pieces, first)
      if (touching) hit = middle
      else free = middle
    }
    return free
  }
  /**
   * How far (0 to 1) the finger's joints from `first` on close, from `from`, before those bones touch: stepped, then halved between the last free turn and the first touch. A finger
   * that meets nothing, or is in the thing even at its most open (a thin thing across the hand: no turn of it frees it), closes all the way.
   */
  function* closureOf(finger: WrapFinger, capsules: Capsule[], pieces: Piece[], first = 0, from = finger.opens ?? 0, hint?: number): Generator<void, number, void> {
    set(finger, from, first)
    const touchingOpen = yield* touchesByBone(capsules, pieces, first)
    // a finger that starts wholly inside the thing touches no face and still must come out: it is treated as touching
    let startsIn = touchingOpen
    if (!startsIn && first === 0) {
      startsIn = (yield* insideByPoint(capsules, pieces, 0)) > 0
    }
    if (startsIn) {
      if (first !== 0) return from
      // clear of the thing at some turn (touching nothing and not wholly inside it): it closes on from there; touching or inside at every turn: the one with least of it inside
      for (let k = from + FINGER_WRAP.step; k <= 1; k += FINGER_WRAP.step) {
        set(finger, k)
        const touching = yield* touchesByBone(capsules, pieces)
        if (touching) continue
        const inside = yield* insideByPoint(capsules, pieces, 0)
        if (inside === 0) return yield* closureOf(finger, capsules, pieces, 0, k)
      }
      return yield* leastInside(finger, capsules, pieces, from)
    }
    let free: number = from
    let next: number = from + FINGER_WRAP.step
    // the last search's closure says where to look: free a step before it and touching a step past it is the bracket, with no scan from open
    if (hint !== undefined && hint > from + 2 * FINGER_WRAP.step) {
      const low = hint - FINGER_WRAP.step
      const high = Math.min(1, hint + FINGER_WRAP.step)
      set(finger, low, first)
      const touchingLow = yield* touchesByBone(capsules, pieces, first)
      if (!touchingLow) {
        set(finger, high, first)
        const touchingHigh = yield* touchesByBone(capsules, pieces, first)
        if (touchingHigh) return yield* settle(finger, capsules, pieces, first, low, high)
        if (high >= 1) return 1
        free = high
        next = Math.min(1, high + FINGER_WRAP.step)
      }
    }
    for (let k: number = next; free < 1; k = Math.min(1, k + FINGER_WRAP.step)) {
      set(finger, k, first)
      const touching = yield* touchesByBone(capsules, pieces, first)
      if (touching) return yield* settle(finger, capsules, pieces, first, free, k)
      free = k
    }
    return 1
  }
  /**
   * Each joint's closure: the whole finger closes until it touches; when what touched is only its first bone (lying on a broad face whose edge it passes), that bone stays and the
   * bones past it go on closing round the edge until they touch too (checklist §10.8: on the cheese the fingers lay straight on the face and stuck out past its edge).
   */
  function* closuresOf(finger: WrapFinger, capsules: Capsule[], pieces: Piece[], before: number | undefined): Generator<void, number[], void> {
    const whole = yield* closureOf(finger, capsules, pieces, 0, finger.opens ?? 0, before)
    const all = finger.joints.map(() => whole)
    if (whole >= 1 || finger.joints.length < 2) return all
    set(finger, Math.min(1, whole + FINGER_WRAP.past))
    const pastTouches = yield* touchesByBone(capsules, pieces, 1)
    if (pastTouches) return all
    set(finger, whole)
    const rest = yield* closureOf(finger, capsules, pieces, 1, whole)
    return all.map((k, i) => (i === 0 ? k : rest))
  }
  /** Turns each joint of the finger to its closure, scaled by `share`. */
  const setEach = (finger: WrapFinger, closures: readonly number[], share: number): void => closures.forEach((k, i) => set(finger, share * k, i))
  /** `closuresOf`, and whether the tip is clear of the thing so closed: one that touches it even where it was searched (a thumb left where least of it is inside) is not held off it as the hand moves. */
  function* searchOf(finger: WrapFinger, capsules: Capsule[], tip: Capsule[], pieces: Piece[], before: number | undefined): Search {
    const closures = yield* closuresOf(finger, capsules, pieces, before)
    setEach(finger, closures, 1)
    const isTouching = (yield* touchesByBone(tip, pieces)) || (yield* insideByPoint(tip, pieces, 0)) > 0
    return { closures, isClear: !isTouching }
  }
  /** Reads the turns of the fingers' joints into `into`, in order (and `put` turns them back): a search paused between calls leaves the fingers as they were. */
  const read = (fingers: readonly WrapFinger[], into: number[]): void => {
    let at = 0
    for (const finger of fingers) for (const joint of finger.joints) into[at++] = joint.rotation.z
  }
  const put = (fingers: readonly WrapFinger[], from: readonly number[]): void => {
    let at = 0
    for (const finger of fingers) for (const joint of finger.joints) joint.rotation.z = from[at++] ?? joint.rotation.z
  }

  const show = (state: Kept, i: number, closures: readonly number[], clear: boolean, pose: Pose): void => {
    state.closures[i] = [...closures]
    state.clear[i] = clear
    state.solvedAt[i] = pose
  }
  /** Whether the ball of the finger's tip, as turned now, touches the thing or lies in it. */
  const tipIn = (tip: Capsule[], pieces: Piece[]): boolean => touches(tip, pieces) || insideCount(tip, pieces, 0) > 0
  /**
   * Holds each tip off the thing where the hand lies now: a finger searched where the thing lay a few calls ago (the hand sways at the hip while the search goes on) turns a step at a
   * time, open and closed by turns, to the nearest turn its tip is clear at, the thing's meshes taken as they lay at that search. A tip in the thing at every turn tried is left.
   */
  const holdOff = (hand: WrapHand, handKept: HandKept, state: Kept, held: THREE_NS.Object3D, share: number, stopAt: number): void => {
    // the meshes where the thing lies now, for a finger whose closures were kept from an earlier search (its meshes were not)
    let now: Piece[] | undefined
    hand.fingers.forEach((finger, i) => {
      const pose = state.solvedAt[i]
      const closures = state.closures[i]
      const tip = handKept.tips[i]!
      if (!pose || !closures || !state.clear[i] || sameAs(pose.relative, FINGER_WRAP.moved) || FINGER_WRAP_WORK.units + state.off > stopAt) return
      const start = FINGER_WRAP_WORK.units
      const pieces = pose.pieces ?? (now ??= piecesOf(THREE, held, hand.hand))
      shift.copy(relative).invert().premultiply(pose.relative)
      shifted = pose.pieces !== undefined
      for (let n = 0; n <= 2 * FINGER_WRAP.backs; n++) {
        // 0, -1, +1, -2, +2... steps from the closure searched
        const by = ((n % 2 === 0 ? 1 : -1) * Math.ceil(n / 2) * FINGER_WRAP.step) / 3
        const tried = closures.map((k) => Math.min(1, Math.max(finger.opens ?? 0, k + by)))
        if (n > 0 && tried.every((k, j) => k === closures[j])) continue
        setEach(finger, tried, share)
        if (tipIn(tip, pieces)) continue
        state.closures[i] = tried
        break
      }
      shifted = false
      state.off = Math.min(FINGER_WRAP.budget, Math.max(state.off, FINGER_WRAP_WORK.units - start))
    })
  }

  /** The fingers kept so far where the thing lay as `work` began; an empty one for a place not searched yet. */
  const foundAt = (handKept: HandKept, held: THREE_NS.Object3D, work: Work): Found => {
    const searches = handKept.searches.get(held) ?? new Map<string, Found>()
    handKept.searches.set(held, searches)
    const known = searches.get(work.key)
    if (known) return known
    const made: Found = { closures: [], clear: [], relative: work.pose.relative }
    searches.set(work.key, made)
    // the oldest kept search goes first (a map keeps the order things were put in)
    if (searches.size > FINGER_WRAP.remembered) searches.delete(searches.keys().next().value!)
    return made
  }
  /** Goes on to the next finger; true when this call is over: there is none left, or the thing has moved since the search began. */
  const finished = (hand: WrapHand, state: Kept, work: Work): boolean => {
    work.search = undefined
    work.cursor++
    // each finger is searched where the thing lies as its turn comes: a thumb takes some 30 frames, and one searched where the thing lay as the first finger began was in it where it came to rest
    if (work.cursor < hand.fingers.length) return !sameAs(work.pose.relative, FINGER_WRAP.moved)
    // where the first finger was searched: if the thing moved on since then, the fingers searched before it did are searched again
    state.relative = state.solvedAt[0]?.relative ?? work.pose.relative
    state.age = 0
    state.work = undefined
    return true
  }

  /**
   * Goes on with the hand's search for at most `budget` units of work, finishing the fingers it can; each finger is kept by where the thing lay. A step goes on only if one more
   * (`STEP`) still fits: running one past a nearly spent budget gave frames of 4,400 units against 2,500. The first step of a frame always goes (`opensFrame`), so a search never waits.
   */
  const search = (hand: WrapHand, handKept: HandKept, state: Kept, work: Work, budget: number, opensFrame: boolean): void => {
    const start = FINGER_WRAP_WORK.units
    for (;;) {
      const used = FINGER_WRAP_WORK.units - start
      if (used >= budget || ((used > 0 || !opensFrame) && used + STEP > budget)) return
      const i = work.cursor
      const finger = hand.fingers[i]!
      const found = foundAt(handKept, state.held, work)
      const before = found.closures[i]
      if (before) {
        // searched here before, in a search the hand moved away from before its other fingers were done
        show(state, i, before, found.clear[i]!, work.pose)
        if (finished(hand, state, work)) return
        continue
      }
      if (work.search) put([finger], work.paused)
      else work.search = searchOf(finger, handKept.capsules[i]!, handKept.tips[i]!, piecesWithin(finger, handKept.capsules[i]!, work.pose.pieces), state.closures[i]?.[0])
      const step = work.search.next()
      if (!step.done) {
        read([finger], work.paused)
        continue
      }
      found.closures[i] = step.value.closures
      found.clear[i] = step.value.isClear
      show(state, i, step.value.closures, step.value.isClear, work.pose)
      if (finished(hand, state, work)) return
    }
  }

  return {
    wrap(hand, held, closure, slide) {
      if (!held || hand.fingers.length === 0) return
      hand.hand.updateWorldMatrix(true, false)
      held.updateWorldMatrix(true, false)
      handNode = hand.hand
      handInverse.copy(hand.hand.matrixWorld).invert()
      relative.copy(handInverse).multiply(held.matrixWorld)
      sliding = !!slide && slideAxis.set(slide[0], slide[1], slide[2]).transformDirection(handInverse).lengthSq() > 0
      // a hand still coming to the thing closes only its share of the way; from a hand that holds on, every finger goes to the touch
      const share = Math.max(0, Math.min(1, closure / FINGER_WRAP.holding))
      let handKept = kept.get(hand)
      if (!handKept) {
        const capsules = hand.fingers.map((finger) => capsulesOf(THREE, finger))
        handKept = { capsules, tips: capsules.map((each) => each.filter((capsule) => capsule.a.equals(capsule.b)).slice(-1)), state: undefined, searches: new WeakMap(), shown: [] }
        kept.set(hand, handKept)
      }
      // the fingers as the hand drew them this call: a finger with no closure yet for the thing is left so
      read(hand.fingers, handKept.shown)
      /** Starts a search where the thing lies now from the finger `cursor`, unless one was done there: then its closures are taken at once. */
      const begin = (state: Kept, cursor = 0): void => {
        const key = keyOf(relative)
        const known = handKept.searches.get(held)?.get(key)
        if (known && hand.fingers.every((_, i) => known.closures[i])) {
          const pose = { pieces: undefined, relative: known.relative }
          known.closures.forEach((closures, i) => show(state, i, closures!, known.clear[i]!, pose))
          state.relative = known.relative
          state.age = 0
          state.work = undefined
          return
        }
        state.work = { pose: { pieces: piecesOf(THREE, held, hand.hand), relative: relative.clone() }, key, cursor, search: undefined, paused: [] }
      }
      let state = handKept.state
      const isPassing = state?.held === held && state.passing < FINGER_WRAP.every && !sameAs(state.last, FINGER_WRAP.jump)
      if (!state || state.held !== held) {
        state = { held, relative: relative.clone(), closures: hand.fingers.map(() => undefined), clear: [], solvedAt: [], age: 0, work: undefined, last: relative.clone(), passing: 0, off: 0 }
        handKept.state = state
        begin(state)
      } else if (isPassing) {
        // a hand on its way: what is searched where it is now is of no use in the next call, and begun again in each it never came to an end
        state.passing++
      } else if (!state.work) {
        if (!(sameAs(state.relative, FINGER_WRAP.moved) || (state.age < FINGER_WRAP.every && sameAs(state.relative, FINGER_WRAP.jump)))) begin(state)
        else state.age++
      } else if (!sameAs(state.work.pose.relative, state.work.search && !sameAs(state.last, FINGER_WRAP.still) ? FINGER_WRAP.jump : FINGER_WRAP.moved)) {
        // a search begun where the thing lay before it moved far in the hand is of no use: the fingers left go on from where it lies now
        // so is one begun a little before it came to rest: a thumb round a handguard was searched whole there, 23 frames, and then again where the thing lay
        begin(state, state.work.cursor)
      }
      if (!isPassing) state.passing = 0
      state.last.copy(relative)
      // the first grip of a thing just taken is searched whole: there is no closure of it to show meanwhile (the fingers would stay as the hand came, in the thing)
      if (wrappedThisFrame.has(hand)) {
        wrappedThisFrame.clear()
        spentThisFrame = 0
      }
      wrappedThisFrame.add(hand)
      const before = FINGER_WRAP_WORK.units
      if (state.work && !isPassing) search(hand, handKept, state, state.work, state.solvedAt.length === 0 ? Infinity : FINGER_WRAP.budget - spentThisFrame, spentThisFrame === 0)
      if (!isPassing) holdOff(hand, handKept, state, held, share, before + FINGER_WRAP.budget - spentThisFrame)
      spentThisFrame += FINGER_WRAP_WORK.units - before
      put(hand.fingers, handKept.shown)
      hand.fingers.forEach((finger, i) => {
        const closures = state.closures[i]
        if (closures) setEach(finger, closures, share)
      })
    },
  }
}
