import { skeleton as pure } from '../../src/index'

/**
 * How far a line passes from the body's volume, to check `direct` against something other than the module's own search: the rings and ellipsoids of the floor's volume, lofted here again, and the
 * line walked in small steps.
 */
type V = [number, number, number]
/** A ring (centre and two half axes, the third zero) or an ellipsoid (centre and three). */
type Row = readonly [V, V, V, V]
type Solid = { readonly from: Row; readonly to: Row; readonly centre: V; readonly radius: number }

const plus = (a: V, b: V, u = 1): V => [a[0] + b[0] * u, a[1] + b[1] * u, a[2] + b[2] * u]
const minus = (a: V, b: V): V => plus(a, b, -1)
const dot = (a: V, b: V): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const size = (a: V): number => Math.hypot(a[0], a[1], a[2])

const solidOf = (from: Row, to: Row): Solid => {
  const centre = plus(from[0], minus(to[0], from[0]), 0.5)
  const radius = Math.max(...[from, to].map((row) => size(minus(row[0], centre)) + size(row[1]) + size(row[2]) + size(row[3])))
  return { from, to, centre, radius }
}

/** The solids of the body as it is posed, in its own frame. */
export const solidsOf = (skeleton: pure.Skeleton, posed: pure.PosedSkeleton): readonly Solid[] => {
  const { volume } = pure.ground.groundOf(skeleton)
  const { ELEMENT_STRIDE, partIndex } = pure.ground
  const s = volume.elements
  const rowOf = (j: number, numbers: readonly number[]): Row => {
    const [qx, qy, qz, qw] = [0, 1, 2, 3].map((c) => posed.orientation[j * 4 + c]!) as [number, number, number, number]
    const turned = [0, 1, 2, 3].map((k) => {
      const v: V = [numbers[k * 3]!, numbers[k * 3 + 1]!, numbers[k * 3 + 2]!]
      const t = cross([qx, qy, qz], v).map((c) => 2 * c) as V
      const out = plus(plus(v, t, qw), cross([qx, qy, qz], t))
      return k === 0 ? plus(out, [posed.position[j * 3]!, posed.position[j * 3 + 1]!, posed.position[j * 3 + 2]!]) : out
    })
    return turned as unknown as Row
  }
  const elements = Array.from({ length: volume.count }, (_, e) => ({
    joint: s[e * ELEMENT_STRIDE]!,
    numbers: Array.from(s.subarray(e * ELEMENT_STRIDE + 1, e * ELEMENT_STRIDE + 13)),
    part: s[e * ELEMENT_STRIDE + 13]!,
  }))
  const isRing = (e: (typeof elements)[number]): boolean => e.numbers.slice(9).every((c) => c === 0)
  const posedRow = (e: (typeof elements)[number]): Row => rowOf(e.joint, e.numbers)
  const ringsOf = (joint: string): Row[] => elements.filter((e) => e.joint === skeleton.index.get(joint) && isRing(e)).map(posedRow)
  const ball = (row: Row): Solid => solidOf(row, row)
  const solids: Solid[] = elements.filter((e) => !isRing(e)).map((e) => {
    if (e.part !== partIndex('buttockL') && e.part !== partIndex('buttockR')) return ball(posedRow(e))
    // the buttocks: the back half of the floor's, as the aim takes them
    const half = [...e.numbers]
    half[11] = e.numbers[11]! / 2
    half[2] = -half[11]
    return ball(rowOf(e.joint, half))
  })
  const chain = (rings: readonly Row[]): void => {
    for (let k = 1; k < rings.length; k++) solids.push(solidOf(rings[k - 1]!, rings[k]!))
  }
  const spine = [partIndex('pelvis'), partIndex('trunk'), partIndex('neck')]
  chain(elements.filter((e) => spine.includes(e.part) && isRing(e)).map(posedRow))
  for (const side of ['L', 'R'] as const) {
    const joint = skeleton.index.get(`shoulder${side}`)!
    const { breadth, depth } = skeleton.measures.sections.upperArm.proximal
    const r = Math.min(breadth, depth) / 2
    const cap = rowOf(joint, [0, 0, 0, r, 0, 0, 0, r, 0, 0, 0, r])
    solids.push(solidOf(cap, cap))
    const upper = ringsOf(`shoulder${side}`), fore = ringsOf(`forearm${side}`), thigh = ringsOf(`hip${side}`), shank = ringsOf(`knee${side}`)
    const top = elements.find((e) => e.joint === skeleton.index.get(`hip${side}`) && isRing(e))!
    const groin = rowOf(top.joint, top.numbers.map((c, i) => (i === 1 ? 0 : c)))
    chain(upper)
    chain([upper.at(-1)!, ...fore])
    chain([groin, ...thigh])
    chain([thigh.at(-1)!, ...shank])
    chain(ringsOf(`ankle${side}`))
  }
  return solids
}

/** Whether `p` is in `solid` grown by `margin` metres (shrunk when negative). */
const holds = (solid: Solid, p: V, margin: number): boolean => {
  const { from, to } = solid
  const grown = (axis: V): V => {
    const length = size(axis)
    const k = Math.max(1e-6, length + margin) / length
    return [axis[0] * k, axis[1] * k, axis[2] * k]
  }
  if (from === to) {
    const v = minus(p, from[0])
    let sum = 0
    for (const axis of [from[1], from[2], from[3]]) {
      const g = grown(axis)
      sum += (dot(v, g) / dot(g, g)) ** 2
    }
    return sum <= 1
  }
  const way = minus(to[0], from[0])
  // the height along the piece: the way less what of it is in the ring's plane
  const flat = cross(plus(from[1], to[1]), plus(from[2], to[2]))
  const u = dot(minus(p, from[0]), flat) / (dot(way, flat) || 1e-12)
  const slack = margin / (size(way) || 1e-6)
  if (u < -slack || u > 1 + slack) return false
  const k = Math.max(0, Math.min(1, u))
  const ring = [0, 1, 2].map((i) => plus(from[i]!, minus(to[i]!, from[i]!), k)) as [V, V, V]
  const v = minus(p, plus(from[0], way, u))
  const a = grown(ring[1]), b = grown(ring[2])
  return (dot(v, a) / dot(a, a)) ** 2 + (dot(v, b) / dot(b, b)) ** 2 <= 1
}

/** Whether the line from `eye` along the unit `dir` comes into the body grown by `margin` metres. */
export const lineReaches = (solids: readonly Solid[], eye: V, dir: V, margin: number): boolean => {
  const STEP = 0.0015
  return solids.some((solid) => {
    const to = minus(solid.centre, eye)
    const along = dot(to, dir)
    const off = Math.sqrt(Math.max(0, dot(to, to) - along * along))
    const radius = solid.radius + Math.max(0, margin)
    if (off > radius) return false
    const half = Math.sqrt(radius * radius - off * off)
    for (let t = Math.max(0, along - half); t <= along + half; t += STEP) if (holds(solid, plus(eye, dir, t), margin)) return true
    return false
  })
}
