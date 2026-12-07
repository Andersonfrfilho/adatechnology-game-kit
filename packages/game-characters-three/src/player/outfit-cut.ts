/**
 * A surface moved by a rule that jumps at a line (hair pressed under a covering, where the covering ends): the triangles the line crosses are split until the step between
 * reached and unreached points sits in an edge no longer than `step`, so the step is a clean cut and not a sawtooth of triangles as long as the mesh was drawn.
 */
import type * as THREE_NS from 'three'

type Three = typeof THREE_NS

export type CutRule = {
  /**
   * Where a point of the surface goes (the point itself when the rule leaves it), and whether the rule reaches it at all: the step is where reached meets unreached. A point
   * `isOnEdge` lies on the line where the rule jumps (it can fall on either side): every edge from it is a step.
   */
  readonly moveOf: (point: THREE_NS.Vector3) => { readonly moved: THREE_NS.Vector3; readonly isReached: boolean; readonly isOnEdge?: boolean }
  /** The edge length under which a step is left as it is (m). */
  readonly step: number
}

type Corner = { readonly point: THREE_NS.Vector3; readonly moved: THREE_NS.Vector3; readonly isReached: boolean; readonly isOnEdge?: boolean }
type Triangle = readonly [Corner, Corner, Corner]

/** The most times a triangle is halved: an edge of a decimetre down to under 3 mm takes five. */
const MAX_PASSES = 9
/** How fast the two ends of an edge may be moved apart along it (metres per metre) before the edge is a step and not a slope. */
const SLOPE = 0.5

/** The geometry without an index, moved by the rule and split along every edge the rule makes a step of (a seam-free split: both triangles of an edge split it the same way). */
export const movedAtCut = (THREE: Three, source: THREE_NS.BufferGeometry, rule: CutRule): { readonly geometry: THREE_NS.BufferGeometry; readonly isMoved: boolean } => {
  const corners = new Map<string, Corner>()
  const cornerAt = (point: THREE_NS.Vector3): Corner => {
    const key = `${point.x.toFixed(6)},${point.y.toFixed(6)},${point.z.toFixed(6)}`
    const known = corners.get(key)
    if (known) return known
    const made = { point, ...rule.moveOf(point) }
    corners.set(key, made)
    return made
  }
  const pushOf = (corner: Corner): THREE_NS.Vector3 => corner.moved.clone().sub(corner.point)
  const halfOf = (a: Corner, b: Corner): Corner => cornerAt(a.point.clone().lerp(b.point, 0.5))
  // a step is where the surface is reached on one side only or touches the line the rule jumps at, or where the two ends are moved apart faster than an edge of that length could
  // hold as a slope; and an edge the line crosses and crosses back (its middle on the other side, or moved off the line between its ends) holds a step inside it
  const isStep = (a: Corner, b: Corner): boolean => {
    const length = a.point.distanceTo(b.point)
    if (length <= rule.step) return false
    if (a.isReached !== b.isReached || a.isOnEdge === true || b.isOnEdge === true || pushOf(a).distanceTo(pushOf(b)) > SLOPE * length + rule.step) return true
    const middle = halfOf(a, b)
    return middle.isReached !== a.isReached || middle.isOnEdge === true || pushOf(middle).distanceTo(pushOf(a).add(pushOf(b)).multiplyScalar(0.5)) > rule.step
  }

  const positions = source.getAttribute('position')
  let triangles: Triangle[] = []
  for (let index = 0; index + 2 < positions.count; index += 3) {
    triangles.push([0, 1, 2].map((corner) => cornerAt(new THREE.Vector3().fromBufferAttribute(positions, index + corner))) as unknown as Triangle)
  }
  for (let pass = 0; pass < MAX_PASSES; pass++) {
    let isSplit = false
    triangles = triangles.flatMap((triangle) => {
      const [a, b, c] = triangle
      const cut = [isStep(a, b), isStep(b, c), isStep(c, a)]
      if (!cut.includes(true)) return [triangle]
      isSplit = true
      return splitAlong(triangle, cut, halfOf)
    })
    if (!isSplit) break
  }

  const out: number[] = []
  for (const triangle of triangles) for (const corner of triangle) out.push(corner.moved.x, corner.moved.y, corner.moved.z)
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(out, 3))
  return { geometry, isMoved: triangles.some((triangle) => triangle.some((corner) => corner.moved !== corner.point)) }
}

/** The triangle cut at the middle of each flagged edge (ab, bc, ca): one flagged edge makes two triangles, two make three, three make four. */
const splitAlong = (triangle: Triangle, cut: readonly boolean[], halfOf: (a: Corner, b: Corner) => Corner): Triangle[] => {
  const turns = cut[0] ? 0 : cut[1] ? 1 : 2
  const [a, b, c] = [triangle[turns % 3]!, triangle[(turns + 1) % 3]!, triangle[(turns + 2) % 3]!]
  const flags = [cut[turns % 3]!, cut[(turns + 1) % 3]!, cut[(turns + 2) % 3]!]
  const ab = halfOf(a, b)
  if (flags[1] && flags[2]) {
    const bc = halfOf(b, c)
    const ca = halfOf(c, a)
    return [[a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]]
  }
  if (flags[1]) {
    const bc = halfOf(b, c)
    return [[a, ab, c], [ab, b, bc], [ab, bc, c]]
  }
  if (flags[2]) {
    const ca = halfOf(c, a)
    return [[a, ab, ca], [ab, b, c], [ab, c, ca]]
  }
  return [[a, ab, c], [ab, b, c]]
}
