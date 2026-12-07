/**
 * The fingers of a hand closed on the thing it holds, each one until it touches the drawn surface (owner's review of 2026-12-06: on a bottle and a can only three fingers
 * touched, the thumb and the little finger stood off; on the cheese the fingers went through it). One closure for every finger cannot do it: a bottle wants the fingers half
 * closed, a bar a fist, and the little finger, shorter, wants more than the index. Each finger (and the thumb) is turned from open toward its closure at a full grip, and stops
 * at the first turn its capsule meets a triangle of the thing; a finger that meets nothing on its way closes all the way.
 *
 * Engine side only (three.js): the thing is whatever is drawn in the hand, its triangles read in the hand's frame. The answer depends only on where the thing lies in the hand, so
 * it is kept until that changes (a hand that carries a bottle solves once, not every frame).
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
  /** The step of the closure tried from open (of a full closure), then halved this many times at the first touch. */
  step: 0.04,
  refine: 5,
  /** A finger counts as touching within this of the surface (m): its skin on the thing, not into it. */
  skin: 0.0015,
  /** A thing that moves in the hand (the hand reaching away, a part sliding) is solved again at most every this many calls: the fingers keep the shape of the last solve between. */
  every: 8,
  /** A thing that moved past this in the hand (m) is solved at once, not held to `every`. */
  jump: 0.05,
  /** Where the thing lies in the hand changes the wrap only past this (m, and the same for the turn in radians of a metre's lever). */
  moved: 0.002,
  /** The closure of a hand that holds on (`ITEM_GRIP.open` of game-player, the loosest grip of a held thing): from it on, every finger goes to the touch. */
  holding: 0.35,
  /** How much of a finger's first bone, from its root, the touch leaves out (of the finger's radius): the root lies in the palm, which rests on the thing. */
  root: 1.5,
  /** Side of the cells the triangles are sorted into to find those near a bone (m). */
  cell: 0.02,
  /** Triangles farther than this from the hand's middle cannot be reached by a finger (m). */
  reach: 0.16,
  /** A finger that no turn frees from the thing is tried at this many turns (of its range), each judged by how much of its axis lies inside the thing. */
  trials: 24,
  /** Points along each bone's axis tested for being inside the thing. */
  samples: 5,
} as const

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

/** The triangles of everything drawn under `held`, in the frame of `hand`, those within `FINGER_WRAP.reach` of its middle: nine numbers each. */
const trianglesNear = (THREE: Three, held: THREE_NS.Object3D, hand: THREE_NS.Object3D): Float32Array => {
  held.updateWorldMatrix(true, true)
  const toHand = new THREE.Matrix4().copy(hand.matrixWorld).invert()
  const local = new THREE.Matrix4()
  const corner = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] as const
  const kept: number[] = []
  const reach = FINGER_WRAP.reach
  const meshBox = new THREE.Box3()
  const origin = new THREE.Vector3()
  held.traverse((node) => {
    const mesh = node as THREE_NS.Mesh
    if (!mesh.isMesh || !mesh.visible) return
    const position = mesh.geometry?.getAttribute('position')
    if (!position) return
    local.multiplyMatrices(toHand, mesh.matrixWorld)
    if (mesh.geometry.boundingBox === null) mesh.geometry.computeBoundingBox()
    // a mesh whose box lies wholly beyond the reach of the hand has no triangle a finger can touch
    if (meshBox.copy(mesh.geometry.boundingBox!).applyMatrix4(local).distanceToPoint(origin) > reach * 2) return
    const index = mesh.geometry.getIndex()
    const count = index ? index.count : position.count
    for (let i = 0; i + 2 < count; i += 3) {
      for (let k = 0; k < 3; k++) corner[k].fromBufferAttribute(position, index ? index.getX(i + k) : i + k).applyMatrix4(local)
      const [a, b, c] = corner
      if (Math.min(a.x, b.x, c.x) > reach * 2 || Math.max(a.x, b.x, c.x) < -reach * 2) continue
      if (Math.min(a.y, b.y, c.y) > reach * 2 || Math.max(a.y, b.y, c.y) < -reach * 2) continue
      if (Math.min(a.z, b.z, c.z) > reach * 2 || Math.max(a.z, b.z, c.z) < -reach * 2) continue
      if (Math.min(a.length(), b.length(), c.length()) > reach && a.distanceTo(b) + b.distanceTo(c) < reach) continue
      kept.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z)
    }
  })
  return Float32Array.from(kept)
}

/** The three rays an inside is judged along, as the indices of the two coordinates across the ray and the one along it: an odd count of crossings along two of three is inside (an open tube is crossed twice across and never along). */
const INSIDE_RAYS = [[1, 2, 0], [0, 2, 1], [0, 1, 2]] as const

const withinBox = (soup: Soup, at: THREE_NS.Vector3): boolean =>
  at.x >= soup.min[0] && at.x <= soup.max[0] && at.y >= soup.min[1] && at.y <= soup.max[1] && at.z >= soup.min[2] && at.z <= soup.max[2]

/** Whether the point `at` lies inside the closed surface of `triangles` (nine numbers each, one frame). */
const isInside = (triangles: Float32Array, at: THREE_NS.Vector3): boolean => {
  const coordinate = [at.x, at.y, at.z] as const
  let odd = 0
  for (const [iu, iv, iw] of INSIDE_RAYS) {
    const u = coordinate[iu]
    const v = coordinate[iv]
    const w = coordinate[iw]
    let crossings = 0
    for (let i = 0; i < triangles.length; i += 9) {
      const au = triangles[i + iu]!
      const bu = triangles[i + 3 + iu]!
      const cu = triangles[i + 6 + iu]!
      if (Math.max(au, bu, cu) < u || Math.min(au, bu, cu) > u) continue
      const av = triangles[i + iv]!
      const bv = triangles[i + 3 + iv]!
      const cv = triangles[i + 6 + iv]!
      if (Math.max(av, bv, cv) < v || Math.min(av, bv, cv) > v) continue
      // the barycentric coordinates of the ray in the triangle as seen along it
      const determinant = (bu - au) * (cv - av) - (cu - au) * (bv - av)
      if (Math.abs(determinant) < 1e-12) continue
      const second = ((u - au) * (cv - av) - (cu - au) * (v - av)) / determinant
      const third = ((bu - au) * (v - av) - (u - au) * (bv - av)) / determinant
      if (second < 0 || third < 0 || second + third > 1) continue
      const aw = triangles[i + iw]!
      if (aw + second * (triangles[i + 3 + iw]! - aw) + third * (triangles[i + 6 + iw]! - aw) > w) crossings++
    }
    if (crossings % 2 === 1) odd++
  }
  return odd >= 2
}

/** One mesh of the thing: the box round it in the frame of the hand (a point outside it is not inside the mesh) and its triangles (nine numbers each), read only when a point is in the box. */
type Soup = { readonly triangles: () => Float32Array; readonly min: readonly [number, number, number]; readonly max: readonly [number, number, number] }

/** Each visible mesh under `held`, in the frame of `hand`: a point is inside the thing when it is inside any of its meshes (parts that overlap would cancel as one soup). */
const trianglesPerMesh = (THREE: Three, held: THREE_NS.Object3D, hand: THREE_NS.Object3D): Soup[] => {
  held.updateWorldMatrix(true, true)
  const toHand = new THREE.Matrix4().copy(hand.matrixWorld).invert()
  const local = new THREE.Matrix4()
  const corner = new THREE.Vector3()
  const box = new THREE.Box3()
  const meshes: Soup[] = []
  held.traverse((node) => {
    const mesh = node as THREE_NS.Mesh
    if (!mesh.isMesh || !mesh.visible) return
    const position = mesh.geometry?.getAttribute('position')
    if (!position) return
    local.multiplyMatrices(toHand, mesh.matrixWorld)
    if (mesh.geometry.boundingBox === null) mesh.geometry.computeBoundingBox()
    box.copy(mesh.geometry.boundingBox!).applyMatrix4(local)
    const meshToHand = local.clone()
    let triangles: Float32Array | undefined
    const read = (): Float32Array => {
      if (triangles) return triangles
      const index = mesh.geometry.getIndex()
      const count = index ? index.count : position.count
      triangles = new Float32Array(Math.floor(count / 3) * 9)
      for (let i = 0; i + 2 < count; i += 3) {
        for (let k = 0; k < 3; k++) {
          corner.fromBufferAttribute(position, index ? index.getX(i + k) : i + k).applyMatrix4(meshToHand)
          corner.toArray(triangles, (i / 3) * 9 + k * 3)
        }
      }
      return triangles
    }
    meshes.push({ triangles: read, min: [box.min.x, box.min.y, box.min.z], max: [box.max.x, box.max.y, box.max.z] })
  })
  return meshes
}

export type FingerWrap = {
  /**
   * Closes the fingers of `hand` on `held` (the thing as drawn, world space, already seated in the hand), each until it touches or to its full closure; `closure` is how
   * closed the hand is asked to be this frame (`HandTargets.grip`, 0 open to 1), a hand under `FINGER_WRAP.holding` closing only its share of the way. Null leaves the fingers
   * as they are. Call after the thing was put in the hand.
   */
  wrap(hand: WrapHand, held: THREE_NS.Object3D | null, closure: number): void
}

export function createFingerWrap(THREE: Three): FingerWrap {
  const nearest = nearestOnSegment(THREE)
  const triangle = new THREE.Triangle()
  const onTriangle = new THREE.Vector3()
  const onAxis = new THREE.Vector3()
  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  const fromHand = new THREE.Matrix4()
  const relative = new THREE.Matrix4()
  const handInverse = new THREE.Matrix4()
  /** Every triangle of the thing being solved, for judging what is inside it: a ray's crossings far from the hand count too. Read only when a finger touches at every turn. */
  let everything: () => Soup[] = () => []
  type Kept = { held: THREE_NS.Object3D; relative: THREE_NS.Matrix4; closures: number[][]; capsules: Capsule[][]; age: number }
  const kept = new WeakMap<WrapHand, Kept>()

  /** Turns the finger's joints from `first` on to the closure `k`, the ones before it left as they are. */
  const set = (finger: WrapFinger, k: number, first = 0): void => {
    finger.joints.forEach((joint, i) => {
      if (i >= first) joint.rotation.z = (finger.rest[i] ?? 0) + ((finger.full[i] ?? 0) - (finger.rest[i] ?? 0)) * k
    })
  }
  let gridOf: Float32Array | undefined
  let grid = new Map<number, number[]>()
  const cellKey = (x: number, y: number, z: number): number => ((x + 256) << 18) | ((y + 256) << 9) | (z + 256)
  const cellOf = (value: number): number => Math.max(-256, Math.min(255, Math.floor(value / FINGER_WRAP.cell)))
  /** The triangles of the last solve by the cells of the hand's frame they reach: a bone looks only at the cells round it. */
  const gridFor = (triangles: Float32Array): Map<number, number[]> => {
    if (gridOf === triangles) return grid
    gridOf = triangles
    grid = new Map()
    for (let i = 0; i < triangles.length; i += 9) {
      const low = [Infinity, Infinity, Infinity]
      const high = [-Infinity, -Infinity, -Infinity]
      for (let k = 0; k < 9; k++) {
        low[k % 3] = Math.min(low[k % 3]!, triangles[i + k]!)
        high[k % 3] = Math.max(high[k % 3]!, triangles[i + k]!)
      }
      for (let x = cellOf(low[0]!); x <= cellOf(high[0]!); x++) {
        for (let y = cellOf(low[1]!); y <= cellOf(high[1]!); y++) {
          for (let z = cellOf(low[2]!); z <= cellOf(high[2]!); z++) {
            const key = cellKey(x, y, z)
            const cell = grid.get(key)
            if (cell) cell.push(i)
            else grid.set(key, [i])
          }
        }
      }
    }
    return grid
  }
  /** Whether the finger, as turned now, comes within its skin of a triangle (hand frame): its bones from the joint `first` on. */
  const touches = (_hand: THREE_NS.Object3D, capsules: Capsule[], triangles: Float32Array, first = 0): boolean => {
    for (const capsule of capsules) {
      if (capsule.joint < first) continue
      capsule.node.updateWorldMatrix(true, false)
      fromHand.multiplyMatrices(handInverse, capsule.node.matrixWorld)
      const scale = Math.cbrt(Math.abs(fromHand.determinant())) || 1
      a.copy(capsule.a).applyMatrix4(fromHand)
      b.copy(capsule.b).applyMatrix4(fromHand)
      const radius = capsule.radius * scale + FINGER_WRAP.skin
      const span = a.distanceTo(b) / 2 + radius
      const midX = (a.x + b.x) / 2
      const midY = (a.y + b.y) / 2
      const midZ = (a.z + b.z) / 2
      const cells = gridFor(triangles)
      for (let x = cellOf(midX - span); x <= cellOf(midX + span); x++) {
        for (let y = cellOf(midY - span); y <= cellOf(midY + span); y++) {
          for (let z = cellOf(midZ - span); z <= cellOf(midZ + span); z++) {
            const cell = cells.get(cellKey(x, y, z))
            if (cell && touchesAny(cell, triangles, radius, span, midX, midY, midZ)) return true
          }
        }
      }
    }
    return false
  }
  const touchesAny = (cell: number[], t: Float32Array, radius: number, span: number, midX: number, midY: number, midZ: number): boolean => {
    for (const i of cell) {
      {
        // a triangle whose corners all lie beyond the capsule's bounds on one side cannot meet it
        if (Math.max(t[i]!, t[i + 3]!, t[i + 6]!) < midX - span || Math.min(t[i]!, t[i + 3]!, t[i + 6]!) > midX + span) continue
        if (Math.max(t[i + 1]!, t[i + 4]!, t[i + 7]!) < midY - span || Math.min(t[i + 1]!, t[i + 4]!, t[i + 7]!) > midY + span) continue
        if (Math.max(t[i + 2]!, t[i + 5]!, t[i + 8]!) < midZ - span || Math.min(t[i + 2]!, t[i + 5]!, t[i + 8]!) > midZ + span) continue
        triangle.a.set(t[i]!, t[i + 1]!, t[i + 2]!)
        triangle.b.set(t[i + 3]!, t[i + 4]!, t[i + 5]!)
        triangle.c.set(t[i + 6]!, t[i + 7]!, t[i + 8]!)
        // two passes: the nearest point of the triangle to the axis's nearest point to it
        nearest(triangle.getMidpoint(onTriangle), a, b, onAxis)
        triangle.closestPointToPoint(onAxis, onTriangle)
        nearest(onTriangle, a, b, onAxis)
        triangle.closestPointToPoint(onAxis, onTriangle)
        if (onTriangle.distanceToSquared(onAxis) < radius * radius) return true
      }
    }
    return false
  }
  /** How many sample points along the finger's bones, as turned now, lie inside the thing (hand frame), the tip's ball counting for a whole bone. */
  const insideCount = (capsules: Capsule[], meshes: Soup[], first: number): number => {
    let count = 0
    for (const capsule of capsules) {
      if (capsule.joint < first) continue
      capsule.node.updateWorldMatrix(true, false)
      fromHand.multiplyMatrices(handInverse, capsule.node.matrixWorld)
      a.copy(capsule.a).applyMatrix4(fromHand)
      b.copy(capsule.b).applyMatrix4(fromHand)
      // the ball at the tip is one point, and the one that shows: it weighs as much as all the samples of a bone
      const weight = capsule.a.equals(capsule.b) ? FINGER_WRAP.samples + 1 : 1
      const samples = weight > 1 ? 1 : FINGER_WRAP.samples + 1
      for (let i = 0; i < samples; i++) {
        onAxis.lerpVectors(a, b, i / FINGER_WRAP.samples)
        if (meshes.some((soup) => withinBox(soup, onAxis) && isInside(soup.triangles(), onAxis))) count += weight
      }
    }
    return count
  }
  /**
   * The turn of a finger that touches the thing at every turn (its root lies in the thing: a thumb against a handguard the palm sits under): the one that leaves least of it inside,
   * the most closed of those. A thin thing across the hand leaves nothing inside at any turn, so that finger still closes all the way.
   */
  const leastInside = (finger: WrapFinger, capsules: Capsule[], triangles: Float32Array, from: number): number => {
    let best = 1
    let least = Infinity
    for (let i = FINGER_WRAP.trials; i >= 0; i--) {
      const k = from + ((1 - from) * i) / FINGER_WRAP.trials
      set(finger, k)
      const inside = insideCount(capsules, everything(), 0)
      if (inside < least) {
        least = inside
        best = k
      }
    }
    return best
  }
  /**
   * How far (0 to 1) the finger's joints from `first` on close, from `from`, before those bones touch: stepped, then halved between the last free turn and the first touch. A finger
   * that meets nothing, or is in the thing even at its most open (a thin thing across the hand: no turn of it frees it), closes all the way.
   */
  const closureOf = (hand: THREE_NS.Object3D, finger: WrapFinger, capsules: Capsule[], triangles: Float32Array, first = 0, from = finger.opens ?? 0): number => {
    set(finger, from, first)
    // a finger that starts wholly inside the thing touches no face and still must come out: it is treated as touching
    if (touches(hand, capsules, triangles, first) || (first === 0 && insideCount(capsules, everything(), 0) > 0)) {
      if (first !== 0) return from
      // clear of the thing at some turn (touching nothing and not wholly inside it): it closes on from there; touching or inside at every turn: the one with least of it inside
      for (let k = from + FINGER_WRAP.step; k <= 1; k += FINGER_WRAP.step) {
        set(finger, k)
        if (!touches(hand, capsules, triangles) && insideCount(capsules, everything(), 0) === 0) return closureOf(hand, finger, capsules, triangles, 0, k)
      }
      return leastInside(finger, capsules, triangles, from)
    }
    let free: number = from
    for (let k: number = from + FINGER_WRAP.step; free < 1; k = Math.min(1, k + FINGER_WRAP.step)) {
      set(finger, k, first)
      if (touches(hand, capsules, triangles, first)) {
        let hit: number = k
        for (let i = 0; i < FINGER_WRAP.refine; i++) {
          const middle = (free + hit) / 2
          set(finger, middle, first)
          if (touches(hand, capsules, triangles, first)) hit = middle
          else free = middle
        }
        return free
      }
      free = k
    }
    return 1
  }
  /**
   * Each joint's closure: the whole finger closes until it touches; when what touched is only its first bone (lying on a broad face whose edge it passes), that bone stays and the
   * bones past it go on closing round the edge until they touch too (checklist §10.8: on the cheese the fingers lay straight on the face and stuck out past its edge).
   */
  const closuresOf = (hand: THREE_NS.Object3D, finger: WrapFinger, capsules: Capsule[], triangles: Float32Array): number[] => {
    const whole = closureOf(hand, finger, capsules, triangles)
    const all = finger.joints.map(() => whole)
    if (whole >= 1 || finger.joints.length < 2) return all
    set(finger, Math.min(1, whole + FINGER_WRAP.step))
    if (touches(hand, capsules, triangles, 1)) return all
    set(finger, whole)
    const rest = closureOf(hand, finger, capsules, triangles, 1, whole)
    return all.map((k, i) => (i === 0 ? k : rest))
  }
  /** Turns each joint of the finger to its closure, scaled by `share`. */
  const setEach = (finger: WrapFinger, closures: readonly number[], share: number): void => closures.forEach((k, i) => set(finger, share * k, i))

  return {
    wrap(hand, held, closure) {
      if (!held) return
      hand.hand.updateWorldMatrix(true, false)
      held.updateWorldMatrix(true, false)
      handInverse.copy(hand.hand.matrixWorld).invert()
      relative.copy(handInverse).multiply(held.matrixWorld)
      // a hand still coming to the thing closes only its share of the way; from a hand that holds on, every finger goes to the touch
      const share = Math.max(0, Math.min(1, closure / FINGER_WRAP.holding))
      const was = kept.get(hand)
      const sameAs = (other: THREE_NS.Matrix4, within: number): boolean => other.elements.every((value, i) => Math.abs(value - relative.elements[i]!) < within)
      if (was && was.held === held && (sameAs(was.relative, FINGER_WRAP.moved) || (was.age < FINGER_WRAP.every && sameAs(was.relative, FINGER_WRAP.jump)))) {
        was.age++
        hand.fingers.forEach((finger, i) => setEach(finger, was.closures[i]!, share))
        return
      }
      const triangles = trianglesNear(THREE, held, hand.hand)
      let whole: Soup[] | undefined
      everything = () => (whole ??= trianglesPerMesh(THREE, held, hand.hand))
      const capsules = was?.capsules ?? hand.fingers.map((finger) => capsulesOf(THREE, finger))
      // the solve is of where the thing lies only: each finger is tried up to its full closure, and the frame's share scales it after
      const closures = hand.fingers.map((finger, i) => closuresOf(hand.hand, finger, capsules[i]!, triangles))
      kept.set(hand, { held, relative: relative.clone(), closures, capsules, age: 0 })
      hand.fingers.forEach((finger, i) => setEach(finger, closures[i]!, share))
    },
  }
}
